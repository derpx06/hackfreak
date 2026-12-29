/** What people say about a hackathon: a vote up or down, and comments. */
import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { clean, isLive } from "./pipeline/normalise.ts";
import type { Hackathon } from "./schema.ts";
import type { Talk } from "./shapes.ts";
import { blockedWith, spend, users, type User } from "./teams.ts";

export const MAX_COMMENT = 500;
export const DAILY_COMMENTS = 40;
/** Reported by this many different people, a comment is hidden from everyone. */
export const HIDE_AT = 3;

type Vote = { _id: string; event: string; user: string; v: 1 | -1 };
type Comment = { _id: string; event: string; user: string; text: string; at: string; flags: string[] };
export const votes = (db: Db) => db.collection<Vote>("votes");
export const comments = (db: Db) => db.collection<Comment>("comments");

export type TalkSaid = "voted" | "commented" | "removed" | "flagged" | "closed" | "profile" | "empty" | "limit" | "gone";
const shown = { [`flags.${HIDE_AT - 1}`]: { $exists: false } };

/** `form` is what the phone sent; `me` comes from the session, never from the form. */
export async function speak(db: Db, me: User, form: Record<string, unknown>, events: Hackathon[], now = new Date()): Promise<TalkSaid> {
  const id = String(form.id ?? "");
  if (form.do === "uncomment") return (await comments(db).deleteOne({ _id: id, user: me._id })).deletedCount ? "removed" : "gone";
  if (form.do === "flag") {
    const c = await comments(db).findOne({ _id: id, user: { $ne: me._id } });
    if (!c) return "gone";
    await comments(db).updateOne({ _id: id }, { $addToSet: { flags: me._id } });
    const them = await users(db).findOne({ _id: c.user }, { projection: { name: 1 } });
    // into the same queue as every other report: `npm run reports`
    await db.collection<{ _id: string }>("reports").updateOne(
      { _id: `comment ${id} ${me._id}` },
      { $setOnInsert: { by: me._id, user: c.user, name: them?.name ?? "", reason: `A comment on ${c.event}`, messages: [{ from: c.user, text: c.text, at: c.at }], at: now.toISOString(), done: false } },
      { upsert: true },
    );
    return "flagged";
  }

  const event = String(form.event ?? "");
  if (!events.some((e) => e.id === event && isLive(e, now))) return "closed";
  if (form.do === "vote") {
    const _id = `${me._id}>${event}`;
    if (form.v === 1 || form.v === -1) await votes(db).updateOne({ _id }, { $set: { event, user: me._id, v: form.v } }, { upsert: true });
    else await votes(db).deleteOne({ _id });
    return "voted";
  }
  if (form.do !== "comment") return "gone";
  // a comment carries a name, and names are for people who have a profile
  if (!me.adultAt) return "profile";
  const typed = String(form.text ?? "");
  // links, phone numbers and emails are taken out, as everywhere else
  const text = typed.length <= MAX_COMMENT ? clean(typed.replace(/[^\P{Cc}\n\t]/gu, ""), MAX_COMMENT) : null;
  if (!text) return "empty";
  if (!(await spend(db, me._id, now, "said", DAILY_COMMENTS))) return "limit";
  await comments(db).insertOne({ _id: randomUUID(), event, user: me._id, text, at: now.toISOString(), flags: [] });
  return "commented";
}

/** One event's votes and comments. Who wrote a comment is told only to people with a profile of their own. */
export async function talk(db: Db, me: User | undefined, event: string): Promise<Talk> {
  const [cast, found, blocked] = await Promise.all([
    votes(db).find({ event }).toArray(),
    // ponytail: the newest 200; "load older" when a hackathon outgrows that
    comments(db).find({ event, ...shown }, { sort: { at: -1 }, limit: 200 }).toArray(),
    blockedWith(db, me?._id ?? ""),
  ]);
  const people = new Map((await users(db).find({ _id: { $in: [...new Set(found.map((c) => c.user))] }, banned: { $ne: true } }).toArray()).map((u) => [u._id, u]));
  return {
    up: cast.filter((v) => v.v === 1).length,
    down: cast.filter((v) => v.v === -1).length,
    mine: cast.find((v) => v.user === me?._id)?.v ?? 0,
    comments: found.flatMap((c) => {
      const u = people.get(c.user);
      if (!u || blocked.has(c.user) || (me && c.flags.includes(me._id))) return [];
      const known = !!me?.adultAt;
      return [{ id: c._id, text: c.text, at: c.at, mine: c.user === me?._id, user: known ? c.user : null, name: known ? u.name : "A student", picture: known ? (u.picture ?? u.github?.avatar ?? null) : null }];
    }),
  };
}

/** For the cards: votes up less votes down, and how many comments, for every event that has any. */
export async function tally(db: Db): Promise<Record<string, { score: number; comments: number }>> {
  const [cast, said] = await Promise.all([
    votes(db).aggregate<{ _id: string; n: number }>([{ $group: { _id: "$event", n: { $sum: "$v" } } }]).toArray(),
    comments(db).aggregate<{ _id: string; n: number }>([{ $match: shown }, { $group: { _id: "$event", n: { $sum: 1 } } }]).toArray(),
  ]);
  const out: Record<string, { score: number; comments: number }> = {};
  for (const { _id, n } of cast) out[_id] = { score: n, comments: 0 };
  for (const { _id, n } of said) out[_id] = { score: out[_id]?.score ?? 0, comments: n };
  return out;
}
