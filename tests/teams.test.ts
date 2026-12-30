/** The rules that keep people safe, against a real (throwaway) MongoDB: needs `mongod` or lets the test download it. */
import { existsSync } from "node:fs";
import type { Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { authConfig, checkIdToken, safePath, sessions, sessionUser, signIn, signOut, startSignIn } from "../src/auth.ts";
import { merge } from "../src/pipeline/merge.ts";
import { closeCache, database } from "../src/store.ts";
import { act, cards, DAILY_LIMIT, deleteAccount, looking, saveProfile, teams, theirs, users, type User } from "../src/teams.ts";
import { listing, NOW } from "./helpers.ts";

let mongo: MongoMemoryReplSet;
let db: Db;
const events = merge(
  [
    listing({ url: "https://a.org/1", title: "Trio Fest", teamMax: 3 }),
    listing({ url: "https://a.org/2", title: "Open Fest" }),
    listing({ url: "https://a.org/3", title: "Solo Fest", teamMax: 1 }),
    listing({ url: "https://a.org/4", title: "Gone Fest", registrationDeadline: "2026-12-01T00:00:00.000Z" }),
  ],
  [],
  NOW,
).events;
const id = (title: string) => events.find((e) => e.title === title)!.id;

beforeAll(async () => {
  if (existsSync("/usr/bin/mongod")) process.env.MONGOMS_SYSTEM_BINARY = "/usr/bin/mongod";
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  process.env.MONGODB_URI = mongo.getUri("hackfreak_teams");
  db = await database();
});
beforeEach(async () => {
  for (const name of ["users", "teams", "sessions"]) await db.collection(name).deleteMany({});
});
afterAll(async () => {
  await closeCache();
  await mongo?.stop();
});

/** Signed in, and unless told otherwise with a saved profile. */
async function person(sub: string, ready = true): Promise<User> {
  await signIn(db, { sub, name: sub, picture: null }, NOW);
  if (ready) expect(await saveProfile(db, sub, { college: "PICT", city: "Pune", skills: "React", contact: `https://github.com/${sub}`, adult: "on" }, NOW)).toEqual([]);
  return (await users(db).findOne({ _id: sub }))!;
}
const press = (me: User, form: Record<string, string>, at = NOW) => act(db, me, form, events, at);
const start = (me: User, event = "Trio Fest", spots = "2") => press(me, { do: "create", event: id(event), building: "A campus map for freshers", wanted: "Design", spots });
const teamOf = async (owner: User) => (await teams(db).findOne({ owner: owner._id }))!;

describe("Google sign-in", () => {
  const claims = { iss: "https://accounts.google.com", aud: "me", exp: NOW.getTime() / 1000 + 60, sub: "1", name: "Asha", picture: "https://x.example/a.png" };
  const token = (over: object) => `h.${Buffer.from(JSON.stringify({ ...claims, ...over })).toString("base64url")}.s`;

  it("accepts a token meant for us and refuses any other", () => {
    // Google's own number for a person never gets further than this
    const { sub } = checkIdToken(token({}), "me", NOW);
    expect(sub).toMatch(/^[\w-]{43}$/);
    expect(checkIdToken(token({ sub: "2" }), "me", NOW).sub).not.toBe(sub);
    expect(checkIdToken(token({}), "me", NOW)).toEqual({ sub, name: "Asha", picture: "https://x.example/a.png" });
    expect(checkIdToken(token({ iss: "accounts.google.com", name: "a@b.com", picture: "javascript:alert(1)" }), "me", NOW)).toEqual({ sub, name: "Student", picture: null });
    for (const bad of [{ aud: "someone-else" }, { iss: "https://evil.example" }, { exp: NOW.getTime() / 1000 - 1 }, { sub: "" }])
      expect(() => checkIdToken(token(bad), "me", NOW)).toThrow();
    expect(() => checkIdToken(undefined, "me", NOW)).toThrow();
  });

  it("is off without the site address and one provider, and asks with state and PKCE", () => {
    const set = { GOOGLE_CLIENT_ID: "me", GOOGLE_CLIENT_SECRET: "s", SITE_URL: "https://hack.example/" };
    const before = { ...process.env };
    for (const name of ["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET", "GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"]) delete process.env[name];
    for (const missing of Object.keys(set)) {
      Object.assign(process.env, set);
      delete process.env[missing];
      expect(authConfig()).toBeNull();
    }
    Object.assign(process.env, set, { GITHUB_CLIENT_ID: "gh", GITHUB_CLIENT_SECRET: "t" });
    const config = authConfig()!;
    process.env = before;
    expect(config).toMatchObject({ site: "https://hack.example", secure: true, google: { id: "me" }, github: { id: "gh" } });

    const google = startSignIn(config)!;
    const ask = new URL(google.url).searchParams;
    expect(google.url.startsWith("https://accounts.google.com/")).toBe(true);
    expect(ask.get("state")).toBe(google.state);
    expect(ask.get("code_challenge_method")).toBe("S256");
    expect(ask.get("code_challenge")).not.toBe(google.verifier);
    expect(ask.get("scope")).toBe("openid profile");
    expect(ask.get("redirect_uri")).toBe("https://hack.example/auth/callback");

    const github = startSignIn(config, "github")!;
    const hub = new URL(github.url).searchParams;
    expect(github.url.startsWith("https://github.com/login/oauth/authorize?")).toBe(true);
    expect(hub.has("scope")).toBe(false); // public data only
    expect(hub.get("redirect_uri")).toBe("https://hack.example/auth/github/callback");
    expect(hub.get("code_challenge_method")).toBe("S256");
    expect(startSignIn({ ...config, github: null }, "github")).toBeNull();
  });

  it("only returns people to this site", () => {
    expect(safePath("/event/a?x=1")).toBe("/event/a?x=1");
    for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example", "/.//evil.example", "/\t/evil.example", undefined, "evil"])
      expect(safePath(bad), String(bad)).toBe("/");
  });
});

describe("sessions", () => {
  it("stores only a hash, expires, and ends on sign-out", async () => {
    const { token } = await signIn(db, { sub: "asha", name: "Asha", picture: null }, NOW);
    const stored = (await sessions(db).findOne())!;
    expect(stored._id).not.toBe(token);
    expect((await sessionUser(db, token, NOW))?._id).toBe("asha");
    expect(await sessionUser(db, "made-up", NOW)).toBeNull();
    expect(await sessionUser(db, stored._id, NOW)).toBeNull(); // the database copy opens nothing
    expect(await sessionUser(db, token, new Date(NOW.getTime() + 31 * 86_400_000))).toBeNull();
    await signOut(db, token);
    expect(await sessionUser(db, token, NOW)).toBeNull();
  });
});

describe("profile", () => {
  it("wants an adult and an https link, and takes contacts out of the other fields", async () => {
    const me = await person("asha", false);
    const form = { college: "PICT, call 98765 43210", city: "Pune", skills: "a@b.com, React", contact: "https://github.com/asha", adult: "on" };
    for (const contact of ["http://github.com/asha", "javascript:alert(1)", "https://github.com@evil.example/", "asha"])
      expect(await saveProfile(db, me._id, { ...form, contact }), contact).toHaveLength(1);
    expect(await saveProfile(db, me._id, { ...form, adult: "" })).toHaveLength(1);
    expect(await saveProfile(db, me._id, { ...form, college: "x".repeat(81) })).toHaveLength(1);
    expect(await saveProfile(db, me._id, form)).toEqual([]);
    expect(await users(db).findOne({ _id: me._id })).toMatchObject({ college: "PICT, call", skills: ["React"] });
    expect(await saveProfile(db, me._id, { ...form, college: "$name" })).toEqual([]);
    expect((await users(db).findOne({ _id: me._id }))!.college).toBe("$name");
  });

  it("keeps teams closed to anyone who has not confirmed their age", async () => {
    const owner = await person("asha");
    await start(owner);
    const young = await person("kid", false);
    expect(await start(young)).toBe("profile");
    expect(await press(young, { do: "request", team: (await teamOf(owner))._id })).toBe("profile");
    const [card] = await cards(db, await looking(db, events, {}, NOW), young, events, NOW);
    expect(card).toMatchObject({ owner: null, members: [] });
  });
});

describe("who can see a contact link", () => {
  it("is only the people on the same team", async () => {
    const [owner, member, asker, other] = [await person("asha"), await person("ravi"), await person("meera"), await person("zed")];
    await start(owner);
    const team = (await teamOf(owner))._id;
    await press(member, { do: "request", team });
    await press(asker, { do: "request", team });
    const seenBy = async (viewer: User | null) => JSON.stringify(await cards(db, [await teamOf(owner)], viewer, events, NOW));
    const links = (text: string) => [...text.matchAll(/github\.com\/(\w+)/g)].map((m) => m[1]).sort();

    // asked, not yet accepted: nothing either way
    for (const viewer of [null, owner, member, asker, other]) expect(links(await seenBy(viewer))).toEqual([]);
    expect(await press(owner, { do: "accept", team, user: member._id })).toBe("accepted");
    expect(links(await seenBy(owner))).toEqual(["ravi"]);
    expect(links(await seenBy(member))).toEqual(["asha"]);
    for (const viewer of [null, asker, other]) expect(links(await seenBy(viewer))).toEqual([]);
    expect(await seenBy(other)).not.toContain("ravi"); // nor who is on it
    expect(await seenBy(member)).not.toContain("meera"); // nor who is asking

    expect(await press(member, { do: "leave", team })).toBe("left");
    expect(links(await seenBy(member))).toEqual([]);
    expect(links(await seenBy(owner))).toEqual([]);
  });
});

describe("joining limits", () => {
  it("allows one team per person per event, even pressed twice at once", async () => {
    const asha = await person("asha");
    expect((await Promise.all([start(asha), start(asha)])).sort()).toEqual(["already", "created"]);
    expect(await start(asha, "Open Fest")).toBe("created");

    const ravi = await person("ravi");
    await start(ravi);
    expect(await press(ravi, { do: "request", team: (await teamOf(asha))._id })).toBe("already");
  });

  it("does not let two owners accept the same person", async () => {
    const [asha, ravi, meera] = [await person("asha"), await person("ravi"), await person("meera")];
    await start(asha);
    await start(ravi);
    const [a, r] = [(await teamOf(asha))._id, (await teamOf(ravi))._id];
    await press(meera, { do: "request", team: a });
    await press(meera, { do: "request", team: r });
    const answers = await Promise.all([press(asha, { do: "accept", team: a, user: "meera" }), press(ravi, { do: "accept", team: r, user: "meera" })]);
    expect(answers.filter((x) => x === "accepted")).toHaveLength(1);
    expect(await teams(db).countDocuments({ members: "meera" })).toBe(1);
  });

  it("respects the event's team size, and only the owner decides", async () => {
    const [asha, b, c, d] = [await person("asha"), await person("b"), await person("c"), await person("d")];
    expect(await start(asha, "Trio Fest", "3")).toBe("invalid");
    expect(await start(asha, "Solo Fest", "1")).toBe("solo");
    expect(await start(asha, "Gone Fest")).toBe("closed");
    await start(asha, "Trio Fest", "2");
    const team = (await teamOf(asha))._id;
    for (const u of [b, c, d]) expect(await press(u, { do: "request", team, note: "hi" })).toBe("asked");
    expect(await press(b, { do: "request", team })).toBe("asked");
    expect((await teamOf(asha)).requests).toHaveLength(3);
    for (const what of ["accept", "decline", "remove", "close", "delete"]) expect(await press(b, { do: what, team, user: "c" })).toBe("gone");
    expect(await press(asha, { do: "accept", team, user: "b" })).toBe("accepted");
    expect(await press(asha, { do: "accept", team, user: "c" })).toBe("accepted");
    expect(await press(asha, { do: "accept", team, user: "d" })).toBe("full");
    expect((await teamOf(asha)).members).toEqual(["asha", "b", "c"]);
    expect(await looking(db, events, {}, NOW)).toEqual([]);

    // removed or declined: they cannot ask again
    expect(await press(asha, { do: "remove", team, user: "c" })).toBe("removed");
    expect(await press(c, { do: "request", team })).toBe("full");
    await press(asha, { do: "decline", team, user: "d" });
    expect(await press(d, { do: "request", team })).toBe("full");
    expect(await theirs(db, "d")).toHaveLength(1);
  });

  it("stops one person flooding, then starts again the next day", async () => {
    const asha = await person("asha");
    for (let i = 0; i < DAILY_LIMIT; i++) {
      expect(await start(asha)).toBe("created");
      await press(asha, { do: "delete", team: (await teamOf(asha))._id });
    }
    expect(await start(asha)).toBe("limit");
    expect(await press(asha, { do: "create", event: id("Trio Fest"), building: "A campus map for freshers", spots: "1" }, new Date(NOW.getTime() + 86_400_000))).toBe("created");
  });

  it("drops teams of closed or vanished events from the list", async () => {
    const asha = await person("asha");
    await start(asha);
    expect(await looking(db, events, { skill: "design" }, NOW)).toHaveLength(1);
    expect(await looking(db, events, { skill: "cobol" }, NOW)).toHaveLength(0);
    expect(await looking(db, events, { event: id("Open Fest") }, NOW)).toHaveLength(0);
    expect(await looking(db, events, {}, new Date("2027-03-01T00:00:00Z"))).toEqual([]);
    expect(await looking(db, [], {}, NOW)).toEqual([]);
  });

  it("removes everything about someone who deletes their account", async () => {
    const [asha, ravi] = [await person("asha"), await person("ravi")];
    await start(asha);
    await start(ravi, "Open Fest");
    await press(ravi, { do: "request", team: (await teamOf(asha))._id });
    await press(asha, { do: "accept", team: (await teamOf(asha))._id, user: "ravi" });
    await press(asha, { do: "request", team: (await teamOf(ravi))._id });
    await deleteAccount(db, "ravi");
    expect(await teamOf(asha)).toMatchObject({ members: ["asha"], spots: 2 });
    expect(await teams(db).countDocuments()).toBe(1);
    expect(await sessions(db).countDocuments({ user: "ravi" })).toBe(0);
    for (const name of ["users", "teams", "sessions"]) expect(JSON.stringify(await db.collection(name).find().toArray())).not.toContain("ravi");
  });
});
