/** Community posts, against a real (throwaway) MongoDB. */
import { existsSync } from "node:fs";
import type { Db } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { afterAll, beforeAll, beforeEach, expect, it } from "vitest";
import { signIn } from "../src/auth.ts";
import { answers, PAGE, past, posts, room, rooms, share, thread, wall } from "../src/community.ts";
import { ban, reports } from "../src/people.ts";
import { merge } from "../src/pipeline/merge.ts";
import { closeCache, database } from "../src/store.ts";
import { DAILY_COMMENTS, HIDE_AT } from "../src/talk.ts";
import { projectUrl, stage } from "../src/shapes.ts";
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
  for (const name of ["users", "sessions", "posts", "reports", "blocks", "going", "history"]) await db.collection(name).deleteMany({});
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
const first = async (me: User) => (await wall(db, me, {}, NOW)).posts[0]!;

it("takes a post without a profile, and names only people who have one, to people who have one", async () => {
  const [asha, ravi, meera] = [await person("asha"), await person("ravi", false), await person("meera")];
  expect(await press(ravi, { do: "post", text: "First hackathon. What do I bring?", topic: "Nonsense" })).toBe("posted");
  expect(await first(asha)).toMatchObject({ topic: "Question", name: "A student", user: null, picture: null, from: null, mine: false });
  expect(await first(ravi)).toMatchObject({ mine: true });
  await press(asha, { do: "post", topic: "Win", text: "We won!\n\nCall me", event: events[0]!.id });
  expect(await first(meera)).toMatchObject({ topic: "Win", name: "asha", user: "asha", from: "COEP", text: "We won!\n\nCall me", event: { id: events[0]!.id, title: "Open Fest" } });
  expect(await first(ravi)).toMatchObject({ name: "A student", user: null });
});

it("takes out links, emails and phone numbers, also one split over two lines", async () => {
  const asha = await person("asha");
  await press(asha, { do: "post", text: "Write to a@b.org\nor https://evil.example/x\nor 98765\n43210 now" });
  const { text } = await first(asha);
  for (const bad of ["a@b.org", "evil", "43210"]) expect(text).not.toContain(bad);
  expect(await press(asha, { do: "post", text: "  \n " })).toBe("emptypost");
  expect(await press(asha, { do: "post", text: "x".repeat(1001) })).toBe("emptypost");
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
  expect((await wall(db, asha, { top: true }, NOW)).posts.map((p) => p.text)).toEqual(["Older", "Newer"]);
  expect((await wall(db, asha, {}, NOW)).posts.map((p) => p.text)).toEqual(["Newer", "Older"]);
  await press(ravi, { do: "like", id: older.id, on: false });
  expect((await thread(db, ravi, older.id))!.post.likes).toBe(0);
  expect(await press(ravi, { do: "unpost", id: older.id })).toBe("gone"); // not theirs
  expect(await press(asha, { do: "unpost", id: older.id })).toBe("unposted");
  expect(await posts(db).countDocuments()).toBe(1);
});

it("gives each hackathon a room, and shows a project with a link that is safe to follow", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi")];
  const event = events[0]!.id;
  await press(ravi, { do: "post", text: "Anyone going?", event });
  await press(ravi, { do: "post", text: "Elsewhere", event: "made-up" });
  expect(await press(asha, { do: "post", topic: "Project", text: "Bus app", event, tech: "Flutter, Flutter, Firebase", link: "github.com/asha/bus?tab=x" })).toBe("posted");
  const found = (await wall(db, ravi, { event }, NOW)).posts;
  expect(found.map((p) => p.text)).toEqual(["Bus app", "Anyone going?"]);
  expect(found[0]).toMatchObject({ tech: ["Flutter", "Firebase"], link: "https://github.com/asha/bus" });
  expect(await rooms(db, asha, events, NOW)).toMatchObject([{ event: { id: event, title: "Open Fest" }, posts: 2, going: 0, you: false }]);
  expect(await press(asha, { do: "post", topic: "Project", text: "x", link: "https://evil.example/a" })).toBe("badlink");
  for (const bad of ["https://github.com.evil.example/a", "https://a:b@github.com/a", "javascript:alert(1)", "https://github.com", "https://evilgithub.com/a", "http://"]) expect(projectUrl(bad), bad).toBeNull();
  expect(projectUrl("https://bus-app.vercel.app")).toBe("https://bus-app.vercel.app/");
  expect(projectUrl("youtube.com/watch?v=abc")).toBe("https://youtube.com/watch?v=abc");
});

it("lets only the one who asked pick the best answer, which then comes first", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi")];
  await press(asha, { do: "post", text: "What do I bring?" });
  const q = await first(asha);
  for (const text of ["No idea", "A charger and a jumper"]) await press(ravi, { do: "reply", id: q.id, text });
  const good = (await thread(db, asha, q.id))!.replies[1]!;
  expect(await press(ravi, { do: "best", id: good.id })).toBe("gone");
  expect(await press(asha, { do: "best", id: good.id })).toBe("best");
  const seen = (await thread(db, ravi, q.id))!;
  expect([seen.post.best, seen.replies[0]!.text]).toEqual([good.id, "A charger and a jumper"]);
  await press(ravi, { do: "unpost", id: good.id });
  expect((await thread(db, asha, q.id))!.post.best).toBeNull();
});

it("keeps a room open after registration closes, counts who is going, and takes reviews once it has begun", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi")];
  const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
  const kept = (id: string, startsAt: string, endsAt: string | null) => db.collection("history").insertOne({ id, day: "2026-12-20", title: `Fest (${id})`, poster: null, city: "Pune", mode: "in-person", startsAt, endsAt, registrationDeadline: day(-9) });
  await kept("ended", day(-3), day(-1));
  await kept("running", day(-1), day(1));
  await kept("open-ended", day(-6), null);
  await kept("later", day(4), day(5));
  expect([await press(asha, { do: "going", event: "running" }), await press(asha, { do: "going", event: "running" }), await press(ravi, { do: "going", event: "running" })]).toEqual(["going", "going", "going"]);
  expect([await press(asha, { do: "going", event: "ended" }), await press(asha, { do: "going", event: "made-up" })]).toEqual(["gone", "gone"]);
  expect(await room(db, asha, "running", [])).toMatchObject({ event: { city: "Pune" }, going: 2, you: true, posts: 0, reviews: 0, scores: {} });
  expect(await room(db, asha, "made-up", [])).toBeNull();
  await press(ravi, { do: "going", event: "running", on: false });
  expect((await rooms(db, ravi, [], NOW)).map((r) => [r.event.id, r.going, r.you])).toEqual([["running", 1, false]]);

  const review = (event: string | undefined, scores: unknown) => ({ do: "post", topic: "Review", text: "Good mentors", event, scores });
  expect([await press(asha, review(undefined, { run: 5 })), await press(asha, review("later", { run: 5 })), await press(asha, review("ended", { run: 9, food: "x" }))]).toEqual(["noevent", "tooearly", "noscore"]);
  expect([await press(asha, review("ended", { run: 5, food: 2, hack: 1 })), await press(asha, review("ended", { run: 1 })), await press(ravi, review("ended", { run: 4 }))]).toEqual(["posted", "reviewed", "posted"]);
  expect(await room(db, ravi, "ended", [])).toMatchObject({ reviews: 2, scores: { run: 4.5, food: 2 } });
  // pressed many times at once it is still one review
  expect((await Promise.all([1, 2, 3, 4].map(() => press(ravi, review("running", { run: 4 }))))).sort()).toEqual(["posted", "reviewed", "reviewed", "reviewed"]);
  expect((await wall(db, ravi, { event: "ended" }, NOW)).posts[1]).toMatchObject({ scores: { run: 5, food: 2 } });
  expect((await past(db, "fest (e", NOW)).map((e) => e.id)).toEqual(["ended"]);
  expect((await past(db, "fest", NOW)).map((e) => e.id)).toEqual(["running", "ended", "open-ended"]);
  await deleteAccount(db, "asha");
  expect((await room(db, ravi, "running", []))!.going).toBe(0);
});

it("knows where a hackathon stands", () => {
  const at = (n: number) => new Date(NOW.getTime() + n * 3_600_000).toISOString();
  const e = (registrationDeadline: string | null, startsAt: string | null, endsAt: string | null) => stage({ registrationDeadline, startsAt, endsAt }, NOW);
  expect([e(at(5), at(9), at(20)), e(at(-1), at(9), at(20)), e(at(-9), at(-1), at(20)), e(at(-9), at(-8), at(-1)), e(null, null, null), e(at(-9), at(-60), null)]).toEqual(["open", "soon", "on", "over", "open", "over"]);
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

it("pages through everything once, by topic too", async () => {
  const asha = await person("asha");
  await posts(db).insertMany(Array.from({ length: PAGE + 5 }, (_, i) => ({ _id: `p${i}`, to: null, user: "asha", topic: i % 2 ? "Tip" : "Win", text: `${i}`, event: null, eventTitle: null, tech: [], link: null, best: null, at: new Date(NOW.getTime() - i * 1000).toISOString(), likes: [], flags: [] })));
  const one = await wall(db, asha, {}, NOW);
  const two = await wall(db, asha, { before: one.next! }, NOW);
  expect([one.posts.length, two.posts.length, two.next]).toEqual([PAGE, 5, null]);
  expect(new Set([...one.posts, ...two.posts].map((p) => p.id)).size).toBe(PAGE + 5);
  expect((await wall(db, asha, { topic: "Tip" }, NOW)).posts.every((p) => p.topic === "Tip")).toBe(true);
});

it("hides what is reported or blocked, limits a day, and forgets an account that ends", async () => {
  const [asha, ravi] = [await person("asha"), await person("ravi")];
  await press(ravi, { do: "post", text: "Rude" });
  const rude = await first(asha);
  expect(await press(asha, { do: "flagpost", id: rude.id })).toBe("flagged");
  expect((await wall(db, asha, {}, NOW)).posts).toEqual([]); // gone at once for who reported it
  expect(await reports(db).countDocuments()).toBe(1);
  for (let i = 1; i < HIDE_AT; i++) await press(await person(`p${i}`), { do: "flagpost", id: rude.id });
  expect(await thread(db, await person("other"), rude.id)).toBeNull();

  await press(ravi, { do: "post", text: "Second" });
  const second = await first(asha);
  expect(await press(asha, { do: "blockauthor", id: second.id })).toBe("blocked");
  expect((await wall(db, asha, {}, NOW)).posts).toEqual([]);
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
