/** The community around hackathons: posts, replies, likes, best answers, and a room for each hackathon. What anyone writes is cleaned, limited, and can be reported and blocked like a comment. */
import { createHash, randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { block } from "./people.ts";
import { clean } from "./pipeline/normalise.ts";
import type { Hackathon } from "./schema.ts";
import { projectUrl, SCORES, stage, TOPICS, type Answered, type HackBrief, type Post, type RoomCard, type RoomInfo, type Scores } from "./shapes.ts";
import { DAILY_COMMENTS, HIDE_AT } from "./talk.ts";
import { blockedWith, spend, users, type User } from "./teams.ts";

export const MAX_POST = 1000;
export const PAGE = 20;

/** A reply is a post that answers another one. */
type Row = { _id: string; to: string | null; user: string; topic: string; text: string; event: string | null; eventTitle: string | null; tech: string[]; link: string | null; best: string | null; scores?: Scores | null; at: string; likes: string[]; flags: string[] };
export const posts = (db: Db) => db.collection<Row>("posts");
const shown = { [`flags.${HIDE_AT - 1}`]: { $exists: false } };

/** Who said they are going to which hackathon. Only the number is ever shown. */
const going = (db: Db) => db.collection<{ _id: string; event: string; user: string; at: string }>("going");

const brief = (e: HackBrief): HackBrief => ({ id: e.id, title: e.title, poster: e.poster, city: e.city, mode: e.mode, startsAt: e.startsAt, endsAt: e.endsAt, registrationDeadline: e.registrationDeadline });
/** Hackathons by id, from today's list or else as they last stood on it: people talk most once registration has closed. */
async function known(db: Db, ids: string[], events: Hackathon[]): Promise<Map<string, HackBrief>> {
  const found = new Map(events.filter((e) => ids.includes(e.id)).map((e) => [e.id, brief(e)]));
  await Promise.all(ids.filter((id) => !found.has(id)).map(async (id) => {
    const [last] = await db.collection<HackBrief & { day: string }>("history").find({ id }, { sort: { day: -1 }, limit: 1 }).toArray();
    if (last) found.set(id, brief(last));
  }));
  return found;
}
/** Hackathons that have begun or ended, by name, for writing a review of one. */
export async function past(db: Db, name: string, now = new Date()): Promise<HackBrief[]> {
  const typed = name.trim().slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (typed.length < 2) return [];
  // ponytail: reads every day kept of the last year; keep one row per hackathon when this gets slow
  const rows = await db.collection("history").aggregate<{ last: HackBrief }>([
    { $match: { startsAt: { $gt: new Date(now.getTime() - 365 * 86_400_000).toISOString(), $lte: now.toISOString() }, title: { $regex: typed, $options: "i" } } },
    { $sort: { day: -1 } }, { $group: { _id: "$id", last: { $first: "$$ROOT" } } }, { $sort: { "last.startsAt": -1 } }, { $limit: 8 },
  ]).toArray();
  return rows.map((r) => brief(r.last));
}

export type CommunitySaid = "going" | "notgoing" | "noevent" | "noscore" | "tooearly" | "reviewed" | "posted" | "replied" | "liked" | "unposted" | "flagged" | "blocked" | "best" | "notbest" | "badlink" | "emptypost" | "limit" | "gone";

/** Line breaks stay, unless they were hiding a phone number. */
function written(value: unknown): string | null {
  const typed = String(value ?? "").replace(/\r\n/g, "\n").replace(/[^\P{Cc}\n\t]/gu, "");
  if (typed.length > MAX_POST) return null;
  const flat = clean(typed, MAX_POST);
  const lines = typed.split("\n").map((l) => clean(l, MAX_POST) ?? "").join("\n").replace(/\n{3,}/g, "\n\n").trim();
  return lines.replace(/\s+/g, " ") === flat ? lines : flat;
}

/** `form` is what the phone sent; `me` comes from the session, never from the form. */
export async function share(db: Db, me: User, form: Record<string, unknown>, events: Hackathon[], now = new Date()): Promise<CommunitySaid> {
  const id = String(form.id ?? "");
  const there = () => posts(db).findOne({ _id: id, ...shown });
  if (form.do === "unpost") {
    if (!(await posts(db).deleteOne({ _id: id, user: me._id })).deletedCount) return "gone";
    await posts(db).updateMany({ best: id }, { $set: { best: null } });
    await posts(db).deleteMany({ to: id });
    return "unposted";
  }
  if (form.do === "like") {
    if (!(await there())) return "gone";
    await posts(db).updateOne({ _id: id }, form.on === false ? { $pull: { likes: me._id } } : { $addToSet: { likes: me._id } });
    return "liked";
  }
  if (form.do === "going") {
    const event = String(form.event ?? "").slice(0, 200);
    if (form.on === false) return await going(db).deleteOne({ _id: `${event} ${me._id}` }), "notgoing";
    const e = (await known(db, [event], events)).get(event);
    if (!e || stage(e, now) === "over") return "gone";
    await going(db).updateOne({ _id: `${event} ${me._id}` }, { $setOnInsert: { event, user: me._id, at: now.toISOString() } }, { upsert: true });
    return "going";
  }
  if (form.do === "best") {
    // the one who asked says which reply helped; the same tap again takes it back
    const answer = await there();
    const asked = answer?.to ? await posts(db).findOne({ _id: answer.to, user: me._id, topic: "Question" }) : null;
    if (!asked) return "gone";
    const off = asked.best === id;
    await posts(db).updateOne({ _id: asked._id }, { $set: { best: off ? null : id } });
    return off ? "notbest" : "best";
  }
  if (form.do === "flagpost" || form.do === "blockauthor") {
    const p = await there();
    if (!p || p.user === me._id) return "gone";
    if (form.do === "blockauthor") {
      await block(db, me, p.user, now);
      return "blocked";
    }
    await posts(db).updateOne({ _id: id }, { $addToSet: { flags: me._id } });
    const them = await users(db).findOne({ _id: p.user }, { projection: { name: 1 } });
    // into the same queue as every other report: `npm run reports`
    await db.collection<{ _id: string }>("reports").updateOne(
      { _id: `post ${id} ${me._id}` },
      { $setOnInsert: { by: me._id, user: p.user, name: them?.name ?? "", reason: "A community post", messages: [{ from: p.user, text: p.text, at: p.at }], at: now.toISOString(), done: false } },
      { upsert: true },
    );
    return "flagged";
  }
  if (form.do !== "post" && form.do !== "reply") return "gone";
  const to = form.do === "reply" ? await there() : null;
  // one level deep: a reply answers the post, not another reply. Somebody blocked cannot answer
  if (form.do === "reply" && (!to || to.to || (await blockedWith(db, me._id)).has(to.user))) return "gone";
  const text = written(form.text);
  if (!text) return "emptypost";
  const topic = TOPICS.find((t) => t === form.topic) ?? TOPICS[0];
  const shows = !to && (topic === "Project" || topic === "Win");
  const typed = shows ? String(form.link ?? "").trim() : "";
  const link = typed ? projectUrl(typed) : null;
  if (typed && !link) return "badlink";
  const tech = shows || (!to && topic === "Idea") ? [...new Set(String(form.tech ?? "").slice(0, 200).split(",").flatMap((t) => clean(t, 24) ?? []))].slice(0, 6) : [];
  const about = String(form.event ?? "").slice(0, 200);
  const event = to || !about ? undefined : (await known(db, [about], events)).get(about);
  let scores: Scores | null = null;
  if (!to && topic === "Review") {
    if (!event) return "noevent";
    // nobody can say how it was before it began
    if (!event.startsAt || Date.parse(event.startsAt) > now.getTime()) return "tooearly";
    const typed = (typeof form.scores === "object" && form.scores ? form.scores : {}) as Record<string, unknown>;
    scores = Object.fromEntries(Object.keys(SCORES).flatMap((k) => (Number.isInteger(typed[k]) && Number(typed[k]) >= 1 && Number(typed[k]) <= 5 ? [[k, Number(typed[k])]] : [])));
    if (!Object.keys(scores).length) return "noscore";
    if (await posts(db).findOne({ user: me._id, topic: "Review", event: event.id, to: null })) return "reviewed";
  }
  if (!(await spend(db, me._id, now, "said", DAILY_COMMENTS))) return "limit";
  // one review each: the same id twice is refused by the database, however fast it is pressed
  const _id = scores ? createHash("sha256").update(`review|${event!.id}|${me._id}`).digest("hex").slice(0, 36) : randomUUID();
  try {
    await posts(db).insertOne({ _id, to: to?._id ?? null, user: me._id, topic: to?.topic ?? topic, text, event: event?.id ?? null, eventTitle: event?.title ?? null, tech, link, best: null, scores, at: now.toISOString(), likes: [], flags: [] });
  } catch (e) {
    if (scores && (e as { code?: number }).code === 11000) return "reviewed";
    throw e;
  }
  return to ? "replied" : "posted";
}

/** Rows as one viewer may see them. A name is shown only between people who both have a profile, as under a hackathon. */
async function dress(db: Db, me: User, rows: Row[]): Promise<Post[]> {
  const [people, answers] = await Promise.all([
    users(db).find({ _id: { $in: [...new Set(rows.map((r) => r.user))] }, banned: { $ne: true } }).toArray(),
    // ponytail: counted for the page being read; keep a running number on the post when threads get long
    posts(db).aggregate<{ _id: string; n: number }>([{ $match: { to: { $in: rows.map((r) => r._id) }, ...shown } }, { $group: { _id: "$to", n: { $sum: 1 } } }]).toArray(),
  ]);
  const who = new Map(people.map((u) => [u._id, u]));
  const count = new Map(answers.map((a) => [a._id, a.n]));
  return rows.flatMap((r) => {
    const u = who.get(r.user);
    if (!u || r.flags.includes(me._id)) return [];
    const known = u._id === me._id || (!!me.adultAt && !!u.adultAt);
    return [{
      id: r._id, topic: r.topic, text: r.text, at: r.at, mine: u._id === me._id, name: known ? u.name : "A student", picture: known ? (u.picture ?? u.github?.avatar ?? null) : null,
      from: known ? (u.headline ?? u.college ?? null) : null,
      // a profile that is not on any list stays closed
      user: known && u._id !== me._id && (u.open || u.lookingFor?.length) ? u._id : null,
      event: r.event ? { id: r.event, title: r.eventTitle! } : null, tech: r.tech, link: r.link, best: r.best, scores: r.scores ?? null, likes: r.likes.length, liked: r.likes.includes(me._id), replies: count.get(r._id) ?? 0,
    }];
  });
}

/** One page of posts: the newest first, or the best liked of the last 30 days. `next` asks for the page after. */
export async function wall(db: Db, me: User, ask: { topic?: string; event?: string; before?: string; top?: boolean } = {}, now = new Date()): Promise<{ posts: Post[]; next: string | null }> {
  const blocked = [...(await blockedWith(db, me._id))];
  const where = { to: null, ...shown, user: { $nin: blocked }, ...(TOPICS.some((t) => t === ask.topic) && { topic: ask.topic! }), ...(ask.event && { event: ask.event }) };
  if (ask.top) {
    const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
    const rows = await posts(db).aggregate<Row>([{ $match: { ...where, at: { $gt: since } } }, { $addFields: { n: { $size: "$likes" } } }, { $sort: { n: -1, at: -1 } }, { $limit: PAGE * 2 }]).toArray();
    return { posts: await dress(db, me, rows), next: null };
  }
  const rows = await posts(db).find({ ...where, ...(ask.before && { at: { $lt: ask.before } }) }, { sort: { at: -1 }, limit: PAGE }).toArray();
  return { posts: await dress(db, me, rows), next: rows.length === PAGE ? rows.at(-1)!.at : null };
}

/** Rooms to walk into: the hackathons this person is going to, then those with most people and posts. */
export async function rooms(db: Db, me: User, events: Hackathon[], now = new Date()): Promise<RoomCard[]> {
  const blocked = [...(await blockedWith(db, me._id))];
  const since = new Date(now.getTime() - 60 * 86_400_000).toISOString();
  const count = (match: object) => [{ $match: match }, { $group: { _id: "$event", n: { $sum: 1 } } }];
  const [mine, wrote, go] = await Promise.all([
    going(db).find({ user: me._id }, { sort: { at: -1 }, limit: 30 }).toArray(),
    posts(db).aggregate<{ _id: string; n: number }>(count({ to: null, event: { $ne: null }, at: { $gt: since }, user: { $nin: blocked }, ...shown })).toArray(),
    going(db).aggregate<{ _id: string; n: number }>(count({ at: { $gt: since } })).toArray(),
  ]);
  const own = new Set(mine.map((g) => g.event));
  const [said, coming] = [new Map(wrote.map((r) => [r._id, r.n])), new Map(go.map((r) => [r._id, r.n]))];
  const busy = [...new Set([...said.keys(), ...coming.keys()])].filter((id) => !own.has(id)).sort((a, b) => (said.get(b) ?? 0) + (coming.get(b) ?? 0) - (said.get(a) ?? 0) - (coming.get(a) ?? 0) || a.localeCompare(b)).slice(0, 20);
  const found = await known(db, [...own, ...busy], events);
  return [...own, ...busy].flatMap((id) => {
    const event = found.get(id);
    // a hackathon that ended a month ago makes room for the next
    const old = event && stage(event, now) === "over" && Date.parse(event.endsAt ?? event.startsAt!) < now.getTime() - 30 * 86_400_000;
    return event && !old ? [{ event, posts: said.get(id) ?? 0, going: coming.get(id) ?? 0, you: own.has(id) }] : [];
  });
}

/** One hackathon's room: who is going, and how it was for those who went. */
export async function room(db: Db, me: User, id: string, events: Hackathon[]): Promise<RoomInfo | null> {
  const event = (await known(db, [id], events)).get(id);
  if (!event) return null;
  const blocked = [...(await blockedWith(db, me._id))];
  const [wrote, n, you, rated] = await Promise.all([
    posts(db).countDocuments({ to: null, event: id, user: { $nin: blocked }, ...shown }),
    going(db).countDocuments({ event: id }),
    going(db).findOne({ _id: `${id} ${me._id}` }),
    posts(db).find({ to: null, event: id, topic: "Review", ...shown }, { projection: { scores: 1 }, limit: 1000 }).toArray(),
  ]);
  const scores = Object.fromEntries(Object.keys(SCORES).flatMap((k) => {
    const given = rated.flatMap((r) => r.scores?.[k as keyof Scores] ?? []);
    return given.length ? [[k, Math.round((given.reduce((a, b) => a + b, 0) / given.length) * 10) / 10]] : [];
  }));
  return { event, posts: wrote, going: n, you: !!you, reviews: rated.length, scores };
}

/** One post and everything said under it: the best answer, then the oldest first. */
export async function thread(db: Db, me: User, id: string): Promise<{ post: Post; replies: Post[] } | null> {
  const blocked = await blockedWith(db, me._id);
  const row = await posts(db).findOne({ _id: id, to: null, ...shown });
  if (!row || blocked.has(row.user)) return null;
  const under = await posts(db).find({ to: id, ...shown, user: { $nin: [...blocked] } }, { sort: { at: 1 }, limit: 300 }).toArray();
  const [post, ...replies] = await dress(db, me, [row, ...under]);
  return post?.id === id ? { post, replies: replies.sort((a, b) => Number(b.id === post.best) - Number(a.id === post.best)) } : null;
}

/** This person's posts of the last 30 days that others replied to, with the time of the latest reply. The phone knows which it has shown. */
export async function answers(db: Db, me: User, now = new Date()): Promise<Answered[]> {
  const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const own = await posts(db).find({ user: me._id, to: null, at: { $gt: since } }, { projection: { text: 1 }, sort: { at: -1 }, limit: 50 }).toArray();
  if (!own.length) return [];
  const others = { $nin: [me._id, ...(await blockedWith(db, me._id))] };
  const found = await posts(db).aggregate<{ _id: string; at: string }>([{ $match: { to: { $in: own.map((p) => p._id) }, user: others, ...shown, flags: { $ne: me._id } } }, { $group: { _id: "$to", at: { $max: "$at" } } }, { $sort: { at: -1 } }]).toArray();
  const text = new Map(own.map((p) => [p._id, p.text]));
  return found.map((r) => ({ post: r._id, text: text.get(r._id)!.replace(/\s+/g, " ").slice(0, 80), at: r.at }));
}

/** Everything somebody wrote and liked, for an account that ends. */
export async function forgetPosts(db: Db, user: string) {
  const own = (await posts(db).find({ user }, { projection: { _id: 1 } }).toArray()).map((p) => p._id);
  await posts(db).deleteMany({ $or: [{ user }, { to: { $in: own } }] });
  await posts(db).updateMany({ best: { $in: own } }, { $set: { best: null } });
  await going(db).deleteMany({ user });
  await posts(db).updateMany({ likes: user }, { $pull: { likes: user } });
}
