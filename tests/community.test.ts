/** Community posts, against a real (throwaway) MongoDB. */
import { existsSync } from "node:fs";
import type { Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { signIn } from "../src/auth.ts";
import { answers, PAGE, posts, share, thread, wall } from "../src/community.ts";
import { ban, reports } from "../src/people.ts";
import { merge } from "../src/pipeline/merge.ts";
import { closeCache, database } from "../src/store.ts";
import { DAILY_COMMENTS, HIDE_AT } from "../src/talk.ts";
import { deleteAccount, saveProfile, users, type User } from "../src/teams.ts";
import { listing, NOW } from "./helpers.ts";

let mongo: MongoMemoryReplSet;
let db: Db;
const events = merge([listing({ url: "https://a.org/1", title: "Open Fest" })], [], NOW).events;

beforeAll(async () => {
  if (existsSync("/usr/bin/mongod")) process.env.MONGOMS_SYSTEM_BINARY = "/usr/bin/mongod";
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = mongo.getUri("hackzy_community");
  db = await database();
});
beforeEach(async () => {
  for (const name of ["users", "sessions", "posts", "reports", "blocks"]) await db.collection(name).deleteMany({});
});
afterAll(async () => {
  await closeCache();
  await mongo?.stop();
});

async function person(name: string, profile = true): Promise<User> {
  const { user } = await signIn(db, { sub: name, name, picture: null }, NOW);
  if (profile) await saveProfile(db, user._id, { adult: "on", open: "on", college: "COEP" }, NOW);
  return (await users(db).findOne({ _id: user._id }))!;
}
let tick = 0;
const press = (me: User, form: Record<string, unknown>) => share(db, me, form, events, new Date(NOW.getTime() + tick++ * 1000));
const first = async (me: User) => (await wall(db, me)).posts[0]!;

it("takes a post without a profile, and names only people who have one, to people who have one", async () => {
  const [asha, ravi, meera] = [await person("asha"), await person("ravi", false), await person("meera")];
  expect(await press(ravi, { do: "post", text: "First hackathon. What do I bring?" })).toBe("posted");
  expect(await first(asha)).toMatchObject({ name: "A student", user: null, picture: null, mine: false });
  expect(await first(ravi)).toMatchObject({ mine: true });
  await press(asha, { do: "post", text: "We won!\n\nCall me", event: events[0]!.id });
  expect(await first(meera)).toMatchObject({ name: "asha", user: "asha", text: "We won!\n\nCall me", event: { id: events[0]!.id, title: "Open Fest" } });
  expect(await first(ravi)).toMatchObject({ name: "A student", user: null });
});

it("takes out links, emails and phone numbers, also one split over two lines", async () => {
  const asha = await person("asha");
  await press(asha, { do: "post", text: "Write to a@b.org\nor https://evil.example/x\nor 98765\n43210 now" });
  const { text } = await first(asha);
  for (const bad of ["a@b.org", "evil", "43210"]) expect(text).not.toContain(bad);
  // marks and points cannot hide one either
  await press(asha, { do: "post", text: "Call 98765 *43210*\n- or _98765_ 43210" });
  expect((await first(asha)).text).not.toMatch(/43210/);
  expect(await press(asha, { do: "post", text: "  \n " })).toBe("emptypost");
  expect(await press(asha, { do: "post", text: "x".repeat(2001) })).toBe("emptypost");
});

it("counts likes once, threads replies one level deep, and deletes a thread with its post", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi")];
  await press(asha, { do: "post", text: "Older" });
  const older = await first(asha);
  await press(ravi, { do: "post", text: "Newer" });
  for (const on of [true, true]) await press(ravi, { do: "like", id: older.id, on });
  expect(await press(ravi, { do: "reply", id: older.id, text: "Me too" })).toBe("replied");
  const seen = (await thread(db, asha, older.id))!;
  expect(seen.post).toMatchObject({ likes: 1, liked: false, replies: 1 });
  expect(seen.replies.map((r) => r.text)).toEqual(["Me too"]);
  expect(await press(asha, { do: "reply", id: seen.replies[0]!.id, text: "deeper" })).toBe("gone");
  expect((await wall(db, asha)).posts.map((p) => p.text)).toEqual(["Newer", "Older"]);
  await press(ravi, { do: "like", id: older.id, on: false });
  expect((await thread(db, ravi, older.id))!.post.likes).toBe(0);
  expect(await press(ravi, { do: "unpost", id: older.id })).toBe("gone"); // not theirs
  expect(await press(asha, { do: "unpost", id: older.id })).toBe("unposted");
  expect(await posts(db).countDocuments()).toBe(1);
});

it("keeps how a post was written: lines, points, marks, and a link to a project", async () => {
  const asha = await person("asha");
  const text = "*Bus app* for campus\n\n- Needs _nothing_ from the driver\n- Code: github.com/asha/bus_app";
  await press(asha, { do: "post", text: text.replace("github.com", "https://github.com") });
  expect((await first(asha)).text).toBe(text);
  await press(asha, { do: "post", text: "- one\n- two" });
  expect((await first(asha)).text).toBe("- one\n- two");
});

it("names the hackathon only when it is on today's list", async () => {
  const asha = await person("asha");
  await press(asha, { do: "post", text: "Elsewhere", event: "made-up" });
  expect((await first(asha)).event).toBeNull();
  // what an older app may still send changes nothing
  expect(await press(asha, { do: "going", event: events[0]!.id })).toBe("gone");
});

it("tells who wrote a post about replies from others, and about nothing else", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi")];
  await press(asha, { do: "post", text: "Which track?" });
  const q = await first(asha);
  await press(asha, { do: "reply", id: q.id, text: "Anyone?" });
  expect(await answers(db, asha, NOW)).toEqual([]); // her own reply is no news
  await press(ravi, { do: "reply", id: q.id, text: "Open innovation" });
  expect(await answers(db, asha, NOW)).toMatchObject([{ post: q.id, text: "Which track?" }]);
  expect(await answers(db, ravi, NOW)).toEqual([]);
  await press(asha, { do: "blockauthor", id: (await thread(db, asha, q.id))!.replies.at(-1)!.id });
  expect(await answers(db, asha, NOW)).toEqual([]);
});

it("pages through everything once, twenty at a time", async () => {
  const asha = await person("asha");
  await posts(db).insertMany(Array.from({ length: PAGE + 5 }, (_, i) => ({ _id: `p${i}`, to: null, user: "asha", text: `${i}`, event: null, eventTitle: null, at: new Date(NOW.getTime() - i * 1000).toISOString(), likes: [], flags: [] })));
  const one = await wall(db, asha);
  const two = await wall(db, asha, one.next!);
  expect([one.posts.length, two.posts.length, two.next]).toEqual([PAGE, 5, null]);
  expect(new Set([...one.posts, ...two.posts].map((p) => p.id)).size).toBe(PAGE + 5);
});

it("hides what is reported or blocked, limits a day, and forgets an account that ends", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi")];
  await press(ravi, { do: "post", text: "Rude" });
  const rude = await first(asha);
  expect(await press(asha, { do: "flagpost", id: rude.id })).toBe("flagged");
  expect((await wall(db, asha)).posts).toEqual([]); // gone at once for who reported it
  expect(await reports(db).countDocuments()).toBe(1);
  for (let i = 1; i < HIDE_AT; i++) await press(await person(`p${i}`), { do: "flagpost", id: rude.id });
  expect(await thread(db, await person("other"), rude.id)).toBeNull();

  await press(ravi, { do: "post", text: "Second" });
  const second = await first(asha);
  expect(await press(asha, { do: "blockauthor", id: second.id })).toBe("blocked");
  expect((await wall(db, asha)).posts).toEqual([]);
  await press(asha, { do: "post", text: "Mine" });
  const mine = await first(asha);
  expect(await press(ravi, { do: "reply", id: mine.id, text: "hey" })).toBe("gone");

  const meera = await person("meera");
  await press(meera, { do: "reply", id: mine.id, text: "Nice" });
  await press(meera, { do: "like", id: mine.id });
  await users(db).updateOne({ _id: "meera" }, { $set: { said: { day: "2026-12-28", n: DAILY_COMMENTS } } });
  expect(await share(db, meera, { do: "post", text: "one more" }, events, NOW)).toBe("limit");
  await deleteAccount(db, "meera");
  expect((await thread(db, asha, mine.id))!).toMatchObject({ post: { likes: 0, replies: 0 }, replies: [] });
  await ban(db, "ravi");
  expect(await posts(db).countDocuments({ user: "ravi" })).toBe(0);
});
