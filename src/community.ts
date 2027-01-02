/** The community: posts, replies and likes. Anybody signed in may write, with a profile or without. What they write is cleaned, limited, and can be reported and blocked like a comment. */
import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { block } from "./people.ts";
import { bare, projectUrl } from "./markup.ts";
import { clean } from "./pipeline/normalise.ts";
import type { Hackathon } from "./schema.ts";
import type { Answered, Post } from "./shapes.ts";
import { DAILY_COMMENTS, HIDE_AT } from "./talk.ts";
import { blockedWith, spend, users, type User } from "./teams.ts";

export const MAX_POST = 2000;
export const PAGE = 20;

/** A reply is a post that answers another one. */
type Row = { _id: string; to: string | null; user: string; text: string; event: string | null; eventTitle: string | null; at: string; likes: string[]; flags: string[] };
export const posts = (db: Db) => db.collection<Row>("posts");
const shown = { [`flags.${HIDE_AT - 1}`]: { $exists: false } };

export type CommunitySaid = "posted" | "replied" | "liked" | "unposted" | "flagged" | "blocked" | "emptypost" | "limit" | "gone";

/** Lines, points and marks stay, and links to projects; unless together they hide a phone number. */
function written(value: unknown): string | null {
  // "https://" goes and the address stays, which the app makes a link again
  const typed = String(value ?? "").replace(/\r\n/g, "\n").replace(/[^\P{Cc}\n\t]/gu, "").replace(/https?:\/\/\S+/gi, (url) => (projectUrl(url) ? url.replace(/^https?:\/\//i, "") : ""));
  if (typed.length > MAX_POST) return null;
  const lines = typed.split("\n").map((l) => { const words = clean(l, MAX_POST); return words && /^\s*[-•] /.test(l) ? `- ${words}` : (words ?? ""); }).join("\n").replace(/\n{3,}/g, "\n\n").trim();
  const flat = clean(typed.replace(/[*_]/g, ""), MAX_POST);
  const letters = (text: string | null) => (text ?? "").replace(/[^\p{L}\p{N}]+/gu, "");
  return letters(lines) === letters(flat) ? lines || null : flat;
}

/** `form` is what the phone sent; `me` comes from the session, never from the form. */
export async function share(db: Db, me: User, form: Record<string, unknown>, events: Hackathon[], now = new Date()): Promise<CommunitySaid> {
  const id = String(form.id ?? "");
  const there = () => posts(db).findOne({ _id: id, ...shown });
  if (form.do === "unpost") {
    if (!(await posts(db).deleteOne({ _id: id, user: me._id })).deletedCount) return "gone";
    await posts(db).deleteMany({ to: id });
    return "unposted";
  }
  if (form.do === "like") {
    if (!(await there())) return "gone";
    await posts(db).updateOne({ _id: id }, form.on === false ? { $pull: { likes: me._id } } : { $addToSet: { likes: me._id } });
    return "liked";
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
  // about one of today's hackathons, or about none
  const event = to ? undefined : events.find((e) => e.id === form.event);
  if (!(await spend(db, me._id, now, "said", DAILY_COMMENTS))) return "limit";
  await posts(db).insertOne({ _id: randomUUID(), to: to?._id ?? null, user: me._id, text, event: event?.id ?? null, eventTitle: event?.title ?? null, at: now.toISOString(), likes: [], flags: [] });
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
      id: r._id, text: r.text, at: r.at, mine: u._id === me._id, name: known ? u.name : "A student", picture: known ? (u.picture ?? u.github?.avatar ?? null) : null,
      // a profile that is not on any list stays closed
      user: known && u._id !== me._id && (u.open || u.lookingFor?.length) ? u._id : null,
      event: r.event ? { id: r.event, title: r.eventTitle! } : null, likes: r.likes.length, liked: r.likes.includes(me._id), replies: count.get(r._id) ?? 0,
    }];
  });
}

/** One page of posts, the newest first. `next` asks for the page after. */
export async function wall(db: Db, me: User, before = ""): Promise<{ posts: Post[]; next: string | null }> {
  const blocked = [...(await blockedWith(db, me._id))];
  const rows = await posts(db).find({ to: null, ...shown, user: { $nin: blocked }, ...(before && { at: { $lt: before } }) }, { sort: { at: -1 }, limit: PAGE }).toArray();
  return { posts: await dress(db, me, rows), next: rows.length === PAGE ? rows.at(-1)!.at : null };
}

/** One post and everything said under it, the oldest first. */
export async function thread(db: Db, me: User, id: string): Promise<{ post: Post; replies: Post[] } | null> {
  const blocked = await blockedWith(db, me._id);
  const row = await posts(db).findOne({ _id: id, to: null, ...shown });
  if (!row || blocked.has(row.user)) return null;
  const under = await posts(db).find({ to: id, ...shown, user: { $nin: [...blocked] } }, { sort: { at: 1 }, limit: 300 }).toArray();
  const [post, ...replies] = await dress(db, me, [row, ...under]);
  return post?.id === id ? { post, replies } : null;
}

/** This person's posts of the last 30 days that others replied to, with the time of the latest reply. The phone knows which it has shown. */
export async function answers(db: Db, me: User, now = new Date()): Promise<Answered[]> {
  const since = new Date(now.getTime() - 30 * 86_400_000).toISOString();
  const own = await posts(db).find({ user: me._id, to: null, at: { $gt: since } }, { projection: { text: 1 }, sort: { at: -1 }, limit: 50 }).toArray();
  if (!own.length) return [];
  const others = { $nin: [me._id, ...(await blockedWith(db, me._id))] };
  const found = await posts(db).aggregate<{ _id: string; at: string }>([{ $match: { to: { $in: own.map((p) => p._id) }, user: others, ...shown, flags: { $ne: me._id } } }, { $group: { _id: "$to", at: { $max: "$at" } } }, { $sort: { at: -1 } }]).toArray();
  const text = new Map(own.map((p) => [p._id, p.text]));
  return found.map((r) => ({ post: r._id, text: bare(text.get(r._id)!).replace(/\s+/g, " ").slice(0, 80), at: r.at }));
}

/** Everything somebody wrote and liked, for an account that ends. */
export async function forgetPosts(db: Db, user: string) {
  const own = (await posts(db).find({ user }, { projection: { _id: 1 } }).toArray()).map((p) => p._id);
  await posts(db).deleteMany({ $or: [{ user }, { to: { $in: own } }] });
  await posts(db).updateMany({ likes: user }, { $pull: { likes: user } });
}
