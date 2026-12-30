/** Votes, comments and the app's sign-in, against a real (throwaway) MongoDB. */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import type { Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { handOff, sessionUser, signIn, takeOver } from "../src/auth.ts";
import { ban, reports } from "../src/people.ts";
import { merge } from "../src/pipeline/merge.ts";
import { closeCache, database } from "../src/store.ts";
import { DAILY_COMMENTS, HIDE_AT, speak, talk, tally } from "../src/talk.ts";
import { blocks, deleteAccount, saveProfile, users, type User } from "../src/teams.ts";
import { listing, NOW } from "./helpers.ts";

let mongo: MongoMemoryReplSet;
let db: Db;
const events = merge([listing({ url: "https://a.org/1", title: "Open Fest" }), listing({ url: "https://a.org/2", title: "Gone Fest", registrationDeadline: "2026-12-01T00:00:00.000Z" })], [], NOW).events;
const id = (title: string) => events.find((e) => e.title === title)?.id ?? "none";
const open = id("Open Fest");

beforeAll(async () => {
  if (existsSync("/usr/bin/mongod")) process.env.MONGOMS_SYSTEM_BINARY = "/usr/bin/mongod";
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = mongo.getUri("hackzy_talk");
  db = await database();
});
beforeEach(async () => {
  for (const name of ["users", "sessions", "votes", "comments", "reports", "blocks", "handoffs"]) await db.collection(name).deleteMany({});
});
afterAll(async () => {
  await closeCache();
  await mongo?.stop();
});

async function person(name: string, profile = true): Promise<User> {
  const { user } = await signIn(db, { sub: name, name, picture: null }, NOW);
  if (profile) await saveProfile(db, user._id, { adult: "on" }, NOW);
  return (await users(db).findOne({ _id: user._id }))!;
}
const say = (me: User, form: Record<string, unknown>) => speak(db, me, { event: open, ...form }, events, NOW);

it("counts one vote per person, which can be changed and taken back", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi", false)];
  await say(asha, { do: "vote", v: 1 });
  await say(asha, { do: "vote", v: 1 });
  await say(ravi, { do: "vote", v: 1 });
  expect(await talk(db, asha, open)).toMatchObject({ up: 2, down: 0, mine: 1 });
  await say(ravi, { do: "vote", v: -1 });
  expect(await tally(db)).toEqual({ [open]: { score: 0, comments: 0 } });
  await say(ravi, { do: "vote", v: 0 });
  expect(await talk(db, ravi, open)).toMatchObject({ up: 1, down: 0, mine: 0 });
  await say(ravi, { do: "vote", v: 500 }); // not a vote
  expect((await talk(db, ravi, open)).up).toBe(1);
  expect(await say(asha, { do: "vote", v: 1, event: id("Gone Fest") })).toBe("closed");
  expect(await say(asha, { do: "vote", v: 1, event: "made-up" })).toBe("closed");
});

it("takes contact details out of comments, and shows names only to people with a profile", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi", false)];
  expect(await say(ravi, { do: "comment", text: "hello" })).toBe("commented"); // no profile needed
  expect(await say(asha, { do: "comment", text: "Went last year, great mentors. Call 98765 43210 or https://spam.example/x me@mail.com" })).toBe("commented");
  expect(await say(asha, { do: "comment", text: "  https://only.a.link/ " })).toBe("empty");
  expect(await say(asha, { do: "comment", text: "x".repeat(501) })).toBe("empty");
  const seen = (await talk(db, asha, open)).comments.sort((a, b) => Number(b.mine) - Number(a.mine));
  expect(seen).toHaveLength(2);
  expect(seen.find((c) => c.text === "hello")).toMatchObject({ name: "A student", user: null }); // ravi has no profile
  expect(seen[0]).toMatchObject({ name: "asha", mine: true });
  expect(seen[0]!.text).toMatch(/^Went last year, great mentors/);
  expect(seen[0]!.text).not.toMatch(/98765|spam|@/);
  for (const viewer of [undefined, ravi]) expect((await talk(db, viewer, open)).comments[0]).toMatchObject({ name: "A student", user: null, picture: null });
});

it("lets only the writer delete a comment, and hides one that enough people report", async () => {
  const asha = await person("asha");
  await say(asha, { do: "comment", text: "Something nasty" });
  const comment = (await talk(db, asha, open)).comments[0]!.id;
  const others = await Promise.all(["b", "c", "d", "e"].map((n) => person(n)));
  expect(await say(others[0]!, { do: "uncomment", id: comment })).toBe("gone");
  expect(await say(asha, { do: "flag", id: comment })).toBe("gone");
  for (const [i, other] of others.slice(0, HIDE_AT).entries()) {
    expect((await talk(db, others[3], open)).comments, `after ${i} reports`).toHaveLength(1);
    await say(other, { do: "flag", id: comment });
    await say(other, { do: "flag", id: comment }); // twice counts once
    expect((await talk(db, other, open)).comments).toHaveLength(0);
  }
  expect((await talk(db, others[3], open)).comments).toHaveLength(0);
  expect(await tally(db)).toEqual({});
  expect(await reports(db).countDocuments({ user: asha._id, done: false })).toBe(HIDE_AT);
  expect(await say(asha, { do: "uncomment", id: comment })).toBe("removed");
});

it("keeps blocked people apart, limits a day, and forgets a deleted or banned account", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi")];
  await say(ravi, { do: "comment", text: "Who is going?" });
  await say(ravi, { do: "vote", v: 1 });
  await blocks(db).insertOne({ _id: "asha>ravi", by: asha._id, user: ravi._id, at: "" });
  expect((await talk(db, asha, open)).comments).toHaveLength(0);
  for (let i = 1; i < DAILY_COMMENTS; i++) await say(ravi, { do: "comment", text: `again ${i}` });
  expect(await say(ravi, { do: "comment", text: "one too many" })).toBe("limit");
  await deleteAccount(db, ravi._id);
  expect(await tally(db)).toEqual({});
  await say(asha, { do: "comment", text: "hello" });
  await ban(db, asha._id);
  expect(await tally(db)).toEqual({});
});

it("hands a sign-in to the app once, only with its secret, and not after two minutes", async () => {
  const who = { sub: "asha", name: "asha", picture: null };
  const secret = "s".repeat(43);
  const challenge = createHash("sha256").update(secret).digest("base64url");
  const code = await handOff(db, who, challenge, NOW);
  const token = await takeOver(db, code, secret, NOW);
  expect((await sessionUser(db, token!, NOW))?.name).toBe("asha");
  expect(await takeOver(db, code, secret, NOW)).toBeNull();
  const second = await handOff(db, who, challenge, NOW);
  expect(await takeOver(db, second, "wrong", NOW)).toBeNull();
  expect(await takeOver(db, second, secret, NOW)).toBeNull(); // no second guess
  const late = await handOff(db, who, challenge, NOW);
  expect(await takeOver(db, late, secret, new Date(NOW.getTime() + 121_000))).toBeNull();
  expect(await takeOver(db, { $ne: "" }, secret, NOW)).toBeNull();
});
