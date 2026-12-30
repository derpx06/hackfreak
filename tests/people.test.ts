/** Who can see whom, who can message whom, and linking accounts, against a real (throwaway) MongoDB. */
import { existsSync } from "node:fs";
import type { Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { githubProfile, link, sessionUser, signIn, unlinkGitHub } from "../src/auth.ts";
import { merge } from "../src/pipeline/merge.ts";
import { ban, canChat, chats, DAILY_MESSAGES, inboxCount, messages, people, reach, reports, thread, visible, waiting } from "../src/people.ts";
import { lacks } from "../src/shapes.ts";
import { closeCache, database } from "../src/store.ts";
import { act, cards, deleteAccount, linkedinUrl, looking, saveProfile, teams, theirs, users, type User } from "../src/teams.ts";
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
  process.env.MONGODB_URI = mongo.getUri("hackfreak_people");
  db = await database();
});
beforeEach(async () => {
  for (const name of ["users", "teams", "sessions", "links", "messages", "blocks", "reports"]) await db.collection(name).deleteMany({});
});
afterAll(async () => {
  await closeCache();
  await mongo?.stop();
});

const fresh = (sub: string) => users(db).findOne({ _id: sub }).then((u) => u!);
/** Signed in with a saved profile, on the list unless told otherwise. */
async function person(sub: string, over: Record<string, unknown> = {}): Promise<User> {
  await signIn(db, { sub, name: sub, picture: null }, NOW);
  expect(await saveProfile(db, sub, { college: "PICT", city: "Pune", skills: "React", open: "on", adult: "on", ...over }, NOW)).toEqual([]);
  return fresh(sub);
}
async function child(sub: string) {
  await signIn(db, { sub, name: sub, picture: null }, NOW);
  return fresh(sub);
}
const press = async (me: User, form: Record<string, string>, at = NOW) => reach(db, await fresh(me._id), form, events, at);
const team = async (owner: User, event = "Trio Fest") => {
  expect(await act(db, owner, { do: "create", event: id(event), building: "A campus map for freshers", spots: "2" }, events, NOW)).toBe("created");
  return (await teams(db).findOne({ owner: owner._id }))!._id;
};
const sees = async (me: User, them: User) => !!(await visible(db, await fresh(me._id), them._id, events, NOW));
const talks = async (me: User, them: User) => !!(await canChat(db, await fresh(me._id), them._id));

describe("who is on the list and whose profile opens", () => {
  it("lists only adults who switched it on, and shows nothing to anyone else", async () => {
    const [asha, ravi, quiet] = [await person("asha"), await person("ravi"), await person("quiet", { open: undefined })];
    const kid = await child("kid");
    expect((await people(db, asha, events, {}, NOW)).map((p) => p.user._id)).toEqual(["ravi"]);
    expect(await people(db, kid, events, {}, NOW)).toEqual([]);
    expect(await sees(asha, ravi)).toBe(true);
    expect(await sees(asha, quiet)).toBe(false);
    expect(await sees(asha, kid)).toBe(false);
    expect(await sees(kid, ravi)).toBe(false);
    expect(await visible(db, asha, "made-up", events, NOW)).toBeNull();
    // your own, to see what others see; switching it off takes you off at once
    expect(await sees(asha, asha)).toBe(true);
    await person("ravi", { open: undefined });
    expect(await people(db, asha, events, {}, NOW)).toEqual([]);
    expect(await sees(asha, ravi)).toBe(false);
  });

  it("lists people for one hackathon while it is open, and for no longer", async () => {
    const [asha, ravi] = [await person("asha"), await person("ravi", { open: undefined })];
    expect(await press(ravi, { do: "look", event: id("Gone Fest") })).toBe("closed");
    expect(await press(ravi, { do: "look", event: id("Solo Fest") })).toBe("solo");
    expect(await press(ravi, { do: "look", event: id("Trio Fest") })).toBe("looking");
    expect((await people(db, asha, events, { event: id("Trio Fest") }, NOW))[0]?.events).toEqual(["Trio Fest"]);
    expect(await people(db, asha, events, { event: id("Open Fest") }, NOW)).toEqual([]);
    expect(await people(db, asha, events, {}, new Date("2027-03-01T00:00:00Z"))).toEqual([]);
    expect(await press(ravi, { do: "unlook", event: id("Trio Fest") })).toBe("notlooking");
    expect(await sees(asha, ravi)).toBe(false);
  });

  it("orders by what fits, and says why", async () => {
    const me = await person("me", { roles: ["Frontend"] });
    await press(me, { do: "look", event: id("Trio Fest") });
    await person("far", { college: "COEP", city: "Delhi", roles: ["Frontend"] });
    await person("near", { college: "PICT", city: "Pune", roles: ["Design"] });
    const same = await person("same", { college: "COEP", city: "Delhi", roles: ["Frontend"] });
    await press(same, { do: "look", event: id("Trio Fest") });
    const found = await people(db, await fresh("me"), events, {}, NOW);
    expect(found.map((p) => p.user._id)).toEqual(["near", "same", "far"]);
    expect(found[0]!.reasons).toEqual(["Brings Design, which you don't do", "Same college", "Same city"]);
    expect(found[1]!.reasons).toEqual(["Also looking at Trio Fest"]);
    expect((await people(db, me, events, { role: "Design" }, NOW)).map((p) => p.user._id)).toEqual(["near"]);
    expect((await people(db, me, events, { place: "coep", skill: "rea" }, NOW)).map((p) => p.user._id).sort()).toEqual(["far", "same"]);
    expect(await people(db, me, events, { skill: "cobol" }, NOW)).toEqual([]);
  });

  it("keeps LinkedIn links to personal profiles", () => {
    for (const good of ["linkedin.com/in/asha-k", "https://in.linkedin.com/in/asha-k/", "http://www.linkedin.com/in/asha-k?utm=1"])
      expect(linkedinUrl(good)).toBe("https://www.linkedin.com/in/asha-k");
    for (const bad of ["https://evil.example/in/asha", "https://linkedin.com.evil.example/in/asha", "https://linkedin.com/company/x", "javascript:alert(1)", "https://a@linkedin.com/in/asha", "linkedin.com/in/", "asha"])
      expect(linkedinUrl(bad), bad).toBeNull();
  });
});

describe("chat opens only after a yes", () => {
  it("needs the other person to accept", async () => {
    const [asha, ravi, meera] = [await person("asha"), await person("ravi"), await person("meera")];
    expect(await press(asha, { do: "send", user: "ravi", text: "hi" })).toBe("nochat");
    expect(await press(asha, { do: "hi", user: "ravi", note: "Let us build" })).toBe("hi");
    expect(await press(asha, { do: "hi", user: "ravi" })).toBe("waiting");
    expect(await talks(asha, ravi)).toBe(false);
    expect((await waiting(db, ravi)).hellos.map((h) => [h.them._id, h.note])).toEqual([["asha", "Let us build"]]);
    expect(await inboxCount(db, ravi)).toBe(1);
    // nobody can answer for them, not the sender and not a third person
    for (const who of [asha, meera]) expect(await press(who, { do: "yes", user: who === asha ? "ravi" : "asha" })).toBe("gone");
    expect(await press(ravi, { do: "yes", user: "asha" })).toBe("connected");
    expect(await talks(asha, ravi)).toBe(true);
    expect(await talks(meera, ravi)).toBe(false);

    expect(await press(asha, { do: "send", user: "ravi", text: "  Hello\r\nthere\u0007 <b>  " })).toBe("sent");
    expect(await inboxCount(db, await fresh("ravi"))).toBe(1);
    expect(await thread(db, meera, "ravi")).toBeNull();
    expect((await thread(db, ravi, "asha"))!.messages.map((m) => m.text)).toEqual(["Hello\nthere <b>"]);
    expect(await inboxCount(db, ravi)).toBe(0);
    expect((await chats(db, ravi))[0]).toMatchObject({ unread: 0, last: { text: "Hello\nthere <b>" } });
    for (const text of ["", "   ", "x".repeat(1001)]) expect(await press(asha, { do: "send", user: "ravi", text })).toBe("empty");
    expect(await press(meera, { do: "send", user: "ravi", text: "let me in" })).toBe("nochat");
  });

  it("treats two hellos as a yes, and a no as final for the one refused", async () => {
    const [asha, ravi] = [await person("asha"), await person("ravi")];
    await press(asha, { do: "hi", user: "ravi" });
    expect(await press(ravi, { do: "hi", user: "asha" })).toBe("connected");

    const [a, b] = [await person("a"), await person("b")];
    await press(a, { do: "hi", user: "b" });
    expect(await press(b, { do: "no", user: "a" })).toBe("no");
    expect(await press(a, { do: "hi", user: "b" })).toBe("nope");
    expect(await press(a, { do: "unhi", user: "b" })).toBe("unhi"); // cannot wipe the no
    expect(await press(a, { do: "hi", user: "b" })).toBe("nope");
    await press(a, { do: "block", user: "b" });
    await press(a, { do: "unblock", user: "b" });
    expect(await press(a, { do: "hi", user: "b" })).toBe("nope"); // nor by blocking and unblocking
    expect(await press(b, { do: "hi", user: "a" })).toBe("hi"); // the one who said no may change their mind
  });

  it("takes numbers, addresses and links out of a hello", async () => {
    const [asha, ravi] = [await person("asha"), await person("ravi")];
    await press(asha, { do: "hi", user: "ravi", note: "Team up? +91 98765 43210 or x@y.com https://bad.example/win" });
    expect((await waiting(db, ravi)).hellos[0]!.note).toBe("Team up? or");
  });

  it("is closed to anyone under 18 and to hidden people", async () => {
    const [asha, quiet] = [await person("asha"), await person("quiet", { open: undefined })];
    const kid = await child("kid");
    expect(await press(kid, { do: "hi", user: "asha" })).toBe("profile");
    expect(await press(asha, { do: "hi", user: "kid" })).toBe("gone");
    expect(await press(asha, { do: "hi", user: quiet._id })).toBe("gone");
    expect(await press(asha, { do: "hi", user: "asha" })).toBe("gone");
  });

  it("opens for teammates and closes when they part", async () => {
    const [asha, ravi] = [await person("asha"), await person("ravi")];
    const t = await team(asha);
    await act(db, ravi, { do: "request", team: t }, events, NOW);
    expect(await talks(asha, ravi)).toBe(false);
    await act(db, asha, { do: "accept", team: t, user: "ravi" }, events, NOW);
    expect(await talks(asha, ravi)).toBe(true);
    await press(ravi, { do: "send", user: "asha", text: "hi" });
    await act(db, ravi, { do: "leave", team: t }, events, NOW);
    expect(await talks(asha, ravi)).toBe(false);
    expect(await inboxCount(db, asha)).toBe(0); // no number that can never be cleared
  });

  it("limits messages in a day", async () => {
    const [asha, ravi] = [await person("asha"), await person("ravi")];
    await press(asha, { do: "hi", user: "ravi" });
    await press(ravi, { do: "yes", user: "asha" });
    await users(db).updateOne({ _id: "asha" }, { $set: { sent: { day: "2026-12-28", n: DAILY_MESSAGES - 1 } } });
    expect(await press(asha, { do: "send", user: "ravi", text: "one" })).toBe("sent");
    expect(await press(asha, { do: "send", user: "ravi", text: "two" })).toBe("limit");
    expect(await press(asha, { do: "send", user: "ravi", text: "next day" }, new Date(NOW.getTime() + 86_400_000))).toBe("sent");
  });
});

describe("a profile to judge a teammate by", () => {
  it("keeps the optional details, tidied, and refuses what is not on the lists", async () => {
    const asha = await person("asha", { year: "3rd year", hacks: "1 to 3", goal: "To win", time: "Weekends", site: "github.com/asha", headline: "Backend, and a bit of pitching", course: "B.Tech, Computer", languages: "Marathi, Hindi, English", interests: ["Health"], projects: "Bus app: live crowding", pages: { github: "@asha", x: "https://twitter.com/asha_k?s=20", leetcode: "leetcode.com/asha", youtube: "" }, achievements: "Won SIH 2026\n\nCall me on 98765 43210\r\nBuilt a bus app" });
    expect(asha).toMatchObject({ year: "3rd year", hacks: "1 to 3", goal: "To win", time: "Weekends", site: "https://github.com/asha" });
    expect(asha).toMatchObject({ headline: "Backend, and a bit of pitching", course: "B.Tech, Computer", languages: ["Marathi", "Hindi", "English"], interests: ["Health"], projects: ["Bus app: live crowding"], pages: { github: "https://github.com/asha", x: "https://x.com/asha_k", leetcode: "https://leetcode.com/u/asha" } });
    expect(Object.keys(asha.pages!)).toHaveLength(3);
    expect(asha.achievements!.length).toBe(3);
    expect(asha.achievements!.join()).not.toContain("98765");
    for (const wrong of [{ year: "9th year" }, { site: "javascript:alert(1)" }, { site: "https://user:pass@a.org" }, { achievements: "abcdefghijk".split("").join("\n") }, { interests: ["Money"] }, { pages: { x: "https://evil.example/asha" } }, { pages: { github: "javascript:alert(1)" } }, { pages: { github: "github.com" } }, { pages: { github: "github.com/asha/../x" } }]) expect(await saveProfile(db, "asha", { adult: "on", ...wrong }, NOW), JSON.stringify(wrong)).toHaveLength(1);
    expect(lacks(asha)).toEqual(["what you do on a team", "a few words about you", "your LinkedIn"]);
  });
  it("puts who your team asks for first, then the fuller profile", async () => {
    const asha = await person("asha", { goal: "To win" });
    await person("bare", { college: "X", city: "Y", skills: "" });
    await person("full", { college: "X", city: "Y", skills: "Go", about: "I build things", hacks: "10 or more" });
    await person("fits", { college: "X", city: "Y", skills: "Figma" });
    expect(await act(db, asha, { do: "create", event: id("Trio Fest"), building: "A campus map for freshers", wanted: "figma", spots: "2" }, events, NOW)).toBe("created");
    const found = await people(db, asha, events, {}, NOW);
    expect(found.map((p) => p.user._id)).toEqual(["fits", "full", "bare"]);
    expect(found[0]!.reasons).toEqual(["Has figma, which your team wants"]);
  });
  it("finds who is near by city, and who does what you do not", async () => {
    const asha = await person("asha", { city: "pune", roles: ["Design"], skills: "Figma" });
    await person("far", { city: "Delhi", roles: ["Backend", "ML/AI"], skills: "Go, SQL" });
    await person("near", { city: "Mumbai", roles: ["Design"], skills: "Figma" });
    await person("nowhere", { city: "Xyzzyville", roles: ["Mobile"], skills: "Kotlin" });
    expect(asha.city).toBe("Pune");
    expect((await fresh("nowhere")).at).toBeNull();
    const by = async (what: string) => (await people(db, asha, events, { by: what }, NOW)).map((p) => p.user._id);
    expect(await by("near")).toEqual(["near", "far"]);
    expect(await by("gaps")).toEqual(["far", "nowhere"]);
    expect((await people(db, asha, events, { by: "near" }, NOW))[0]!.km).toBeGreaterThan(80);
  });
  it("finds people by anything typed, and says where the two of you stand", async () => {
    const asha = await person("asha");
    const ravi = await person("ravi", { college: "COEP", city: "Pune", roles: ["Backend"], skills: "Go, SQL" });
    const meera = await person("meera", { college: "VJTI", city: "Mumbai", roles: ["Design"], skills: "Figma" });
    const by = async (q: string) => (await people(db, asha, events, { q }, NOW)).map((p) => p.user._id).sort();
    expect([await by("coep"), await by("figma mumbai"), await by("Backend, go"), await by("figma pune"), await by("  ")]).toEqual([["ravi"], ["meera"], ["ravi"], [], ["meera", "ravi"]]);
    const stand = async (me: typeof asha, id: string) => (await people(db, me, events, {}, NOW)).find((p) => p.user._id === id)!.hello;
    expect(await stand(asha, "ravi")).toBeNull();
    await reach(db, asha, { do: "hi", user: "ravi" }, events, NOW);
    expect([await stand(asha, "ravi"), await stand(ravi, "asha")]).toEqual(["asked", "asks"]);
    await reach(db, ravi, { do: "yes", user: "asha" }, events, NOW);
    expect([await stand(asha, "ravi"), await stand(ravi, "asha")]).toEqual(["chat", "chat"]);
    await reach(db, asha, { do: "hi", user: "meera" }, events, NOW);
    await reach(db, meera, { do: "no", user: "asha" }, events, NOW);
    expect([await stand(asha, "meera"), await stand(meera, "asha")]).toEqual(["declined", null]);
  });
  it("tells an owner who is waiting to join", async () => {
    const [asha, ravi] = [await person("asha"), await person("ravi")];
    const t = await team(asha);
    expect(await act(db, ravi, { do: "request", team: t, note: "I do React" }, events, NOW)).toBe("asked");
    expect((await waiting(db, asha)).requests.map((r) => [r.them._id, r.note])).toEqual([["ravi", "I do React"]]);
    expect(await inboxCount(db, asha)).toBe(1);
    expect(await act(db, asha, { do: "decline", team: t, user: "ravi" }, events, NOW)).toBe("declined");
    expect(await inboxCount(db, asha)).toBe(0);
  });
});

describe("team invites", () => {
  it("lets only the owner invite, and only the person invited say yes", async () => {
    const [asha, ravi, meera] = [await person("asha"), await person("ravi"), await person("meera")];
    const t = await team(asha);
    expect(await press(meera, { do: "invite", user: "ravi", team: t })).toBe("noroom");
    expect(await press(asha, { do: "invite", user: "ravi", team: t, note: "design for us" })).toBe("invited");
    expect(await press(asha, { do: "invite", user: "ravi", team: t })).toBe("waiting");
    expect((await waiting(db, ravi)).invites.map((i) => [i.them._id, i.note])).toEqual([["asha", "design for us"]]);
    const card = async (viewer: User) => (await cards(db, [(await teams(db).findOne({ _id: t }))!], viewer, events, NOW))[0]!;
    expect(await card(ravi)).toMatchObject({ you: "invited", invite: "design for us", members: [], invited: [] });
    expect((await card(asha)).invited.map((p) => p.id)).toEqual(["ravi"]);
    expect(await act(db, meera, { do: "join", team: t }, events, NOW)).toBe("full");
    expect(await talks(asha, ravi)).toBe(false);
    expect(await act(db, ravi, { do: "join", team: t }, events, NOW)).toBe("joined");
    expect((await teams(db).findOne({ _id: t }))!).toMatchObject({ members: ["asha", "ravi"], spots: 1, invites: [] });
    expect(await talks(asha, ravi)).toBe(true);
  });

  it("keeps one team per person per event, and does not ask again after a no", async () => {
    const [asha, ravi, meera] = [await person("asha"), await person("ravi"), await person("meera")];
    const t = await team(asha);
    await press(asha, { do: "invite", user: "ravi", team: t });
    await team(ravi);
    expect(await act(db, ravi, { do: "join", team: t }, events, NOW)).toBe("already");
    await press(asha, { do: "invite", user: "meera", team: t });
    expect(await act(db, meera, { do: "refuse", team: t }, events, NOW)).toBe("refused");
    expect(await press(asha, { do: "invite", user: "meera", team: t })).toBe("nope");
    expect(await act(db, meera, { do: "join", team: t }, events, NOW)).toBe("full");
  });
});

describe("block and report", () => {
  const friends = async () => {
    const [asha, ravi] = [await person("asha"), await person("ravi")];
    await press(asha, { do: "hi", user: "ravi" });
    await press(ravi, { do: "yes", user: "asha" });
    await press(ravi, { do: "send", user: "asha", text: "something vile" });
    return [asha, ravi] as const;
  };

  it("hides two people from each other everywhere, and ends what was between them", async () => {
    const [asha, ravi] = await friends();
    const t = await team(asha);
    await act(db, ravi, { do: "request", team: t }, events, NOW);
    await act(db, asha, { do: "accept", team: t, user: "ravi" }, events, NOW);
    const other = await team(ravi, "Open Fest");

    expect(await press(asha, { do: "block", user: "ravi" })).toBe("blocked");
    expect(await cards(db, await theirs(db, "ravi"), ravi, events, NOW)).not.toContainEqual(expect.objectContaining({ id: t }));
    for (const [me, them] of [[asha, ravi], [ravi, asha]] as const) {
      expect(await sees(me, them)).toBe(false);
      expect(await talks(me, them)).toBe(false);
      expect(await thread(db, me, them._id)).toBeNull();
      expect((await people(db, me, events, {}, NOW)).map((p) => p.user._id)).not.toContain(them._id);
      expect(await inboxCount(db, me)).toBe(0);
      expect(await press(me, { do: "hi", user: them._id })).toBe("gone");
      expect(await press(me, { do: "send", user: them._id, text: "x" })).toBe("nochat");
    }
    expect((await teams(db).findOne({ _id: t }))!).toMatchObject({ members: ["asha"], spots: 2 });
    // neither sees the other's team, and asking goes nowhere
    expect((await looking(db, events, {}, NOW, "asha")).map((x) => x.owner)).toEqual(["asha"]);
    expect(await act(db, asha, { do: "request", team: other }, events, NOW)).toBe("full");
    expect(await act(db, ravi, { do: "request", team: t }, events, NOW)).toBe("full");

    expect(await press(ravi, { do: "unblock", user: "asha" })).toBe("unblocked"); // cannot lift someone else's
    expect(await sees(ravi, asha)).toBe(false);
    await press(asha, { do: "unblock", user: "ravi" });
    expect(await sees(ravi, asha)).toBe(true);
    expect(await talks(ravi, asha)).toBe(false); // the old yes does not come back
  });

  it("keeps a copy of what was said with a report, and a ban shuts the account", async () => {
    const [asha, ravi] = await friends();
    expect(await press(asha, { do: "report", user: "ravi", reason: "no" })).toBe("reason");
    expect(await press(asha, { do: "report", user: "made-up", reason: "rude messages" })).toBe("gone");
    // the daily limit never stands between someone and a report, and reporting twice keeps one
    await users(db).updateOne({ _id: "asha" }, { $set: { used: { day: "2026-12-28", n: 99 } } });
    expect(await press(asha, { do: "report", user: "ravi", reason: "rude" })).toBe("reason");
    expect(await press(asha, { do: "report", user: "ravi", reason: "first try" })).toBe("reported");
    expect(await press(asha, { do: "report", user: "ravi", reason: "rude messages" })).toBe("reported");
    expect(await reports(db).countDocuments()).toBe(1);
    const [report] = await reports(db).find().toArray();
    expect(report).toMatchObject({ by: "asha", user: "ravi", reason: "rude messages", done: false, messages: [{ from: "ravi", text: "something vile" }] });
    expect(await talks(ravi, asha)).toBe(false);

    const { token } = await signIn(db, { sub: "ravi", name: "ravi", picture: null }, NOW);
    await team(ravi);
    expect(await ban(db, "ravi")).toBe(true);
    expect(await sessionUser(db, token, NOW)).toBeNull();
    await expect(signIn(db, { sub: "ravi", name: "ravi", picture: null }, NOW)).rejects.toThrow("banned");
    expect(await teams(db).countDocuments()).toBe(0);
    expect((await people(db, await person("new"), events, {}, NOW)).map((p) => p.user._id)).not.toContain("ravi");
    expect((await reports(db).findOne({}))!.done).toBe(true);
  });

  it("removes connections, messages and their own blocks with the account, and keeps the report", async () => {
    const [asha, ravi] = await friends();
    await press(asha, { do: "report", user: "ravi", reason: "rude messages" });
    const meera = await person("meera");
    await press(meera, { do: "block", user: "ravi" });
    await deleteAccount(db, "ravi");
    expect(await messages(db).countDocuments()).toBe(0);
    expect(await db.collection("links").countDocuments()).toBe(0);
    expect(await db.collection("blocks").find({}, { projection: { _id: 1 } }).toArray()).toHaveLength(2); // asha's and meera's still stand
    expect(await reports(db).countDocuments({ user: "ravi" })).toBe(1);
    expect(asha._id).not.toBe(ravi._id);
  });
});

describe("GitHub", () => {
  const account = { id: 7, login: "asha-k", name: null, avatar_url: "https://avatars.example/7", bio: "mail me a@b.com, I like maps", public_repos: 3, email: "a@b.com" };
  const repo = (name: string, over: object = {}) => ({ name, description: "call 98765 43210", language: "Python", stargazers_count: 0, html_url: `https://github.com/asha-k/${name}`, fork: false, pushed_at: "2026-12-01T00:00:00Z", ...over });
  const who = githubProfile(account, [repo("maps", { stargazers_count: 5 }), repo("web", { language: "TypeScript" }), repo("api"), repo("copy", { fork: true }), repo("odd", { html_url: "https://evil.example/x" }), 42], NOW);

  it("keeps public facts and drops contacts, forks and strange links", () => {
    expect(who.name).toBe("asha-k");
    expect(who.github).toMatchObject({ login: "asha-k", languages: ["Python", "TypeScript"], repoCount: 3 });
    expect(who.github.repos.map((r) => r.name)).toEqual(["maps", "web", "api"]);
    expect(JSON.stringify(who)).not.toMatch(/a@b\.com|98765/);
    expect(() => githubProfile({ id: "7", login: "../x" }, [])).toThrow();
  });

  it("is one account per person, whichever way they sign in", async () => {
    const first = (await signIn(db, who, NOW)).user;
    expect(first._id).toBe("gh-7");
    expect((await signIn(db, who, NOW)).user._id).toBe("gh-7");

    const google = await person("asha");
    expect(await link(db, google, who)).toBe("taken_account");
    await deleteAccount(db, "gh-7");
    expect(await link(db, google, who)).toBe("linked");
    expect((await signIn(db, who, NOW)).user._id).toBe("asha");
    expect(await link(db, await fresh("asha"), githubProfile({ ...account, id: 8, login: "other" }, [], NOW))).toBe("otheraccount");
    expect(await link(db, await fresh("asha"), { sub: "another-google", name: "x", picture: null })).toBe("otheraccount");

    expect(await unlinkGitHub(db, await fresh("asha"))).toBe("unlinked");
    expect((await fresh("asha")).github).toBeUndefined();
    const again = (await signIn(db, who, NOW)).user;
    expect(again._id).toBe("gh-7");
    expect(await unlinkGitHub(db, again)).toBe("onlyway");
    // and the other way round: Google added to an account that started on GitHub
    expect(await link(db, again, { sub: "asha", name: "x", picture: null })).toBe("taken_account");
    expect(await link(db, again, { sub: "g-2", name: "x", picture: null })).toBe("linked");
    expect((await signIn(db, { sub: "g-2", name: "Google Name", picture: null }, NOW)).user).toMatchObject({ _id: "gh-7", name: "asha-k" });
  });
});
