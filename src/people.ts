/** Finding teammates: who may see whom, saying hi, chat, blocking and reporting. Every rule is checked here. */
import { forgetPosts } from "./community.ts";
import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { clean, isLive } from "./pipeline/normalise.ts";
import type { Hackathon } from "./schema.ts";
import { km, lacks } from "./shapes.ts";
import { blockedWith, blocks, DAILY_LIMIT, MAX_WAITING, room, spend, teams, users, type Said, type Team, type User } from "./teams.ts";

export const MAX_MESSAGE = 1000;
export const DAILY_MESSAGES = 300;
export const MAX_LOOKING = 10;

/** One per pair of people: a hello and its answer. */
export type Link = { _id: string; users: string[]; from: string; to: string; note: string; status: "pending" | "accepted" | "declined"; at: string };
export type Message = { _id: string; chat: string; from: string; to: string; text: string; at: string; read: boolean };
export type Report = { _id: string; by: string; user: string; name: string; reason: string; messages: { from: string; text: string; at: string }[]; at: string; done: boolean };

export const links = (db: Db) => db.collection<Link>("links");
export const messages = (db: Db) => db.collection<Message>("messages");
export const reports = (db: Db) => db.collection<Report>("reports");
export const pair = (a: string, b: string) => [a, b].sort().join("|");

const openIds = (events: Hackathon[], now: Date) => new Set(events.filter((e) => isLive(e, now)).map((e) => e.id));
/** On the public list: they switched it on, and for chosen hackathons at least one is still open. */
export const listed = (u: User, live: Set<string>) => !!u.open || !!u.lookingFor?.some((id) => live.has(id));

/** A live account both ways: adults only, never across a block. */
async function other(db: Db, me: User, id: string): Promise<User | null> {
  if (!me.adultAt || id === me._id) return null;
  const them = await users(db).findOne({ _id: id, banned: { $ne: true }, adultAt: { $ne: null } });
  return them && !(await blockedWith(db, me._id)).has(id) ? them : null;
}

/**
 * Whose profile may be opened: people on the list, people you are already dealing with (a hello, a team,
 * a request or an invite), and owners of a team that is looking. Your own, to see what others see.
 */
export async function visible(db: Db, me: User, id: string, events: Hackathon[], now = new Date()): Promise<User | null> {
  if (id === me._id) return me.adultAt ? me : null;
  const them = await other(db, me, id);
  if (!them) return null;
  const live = openIds(events, now);
  if (listed(them, live)) return them;
  if (await links(db).findOne({ _id: pair(me._id, id), status: { $ne: "declined" } })) return them;
  const dealing = await teams(db).findOne({
    $or: [
      { members: { $all: [me._id, id] } },
      { owner: me._id, $or: [{ "requests.user": id }, { "invites.user": id }] },
      { owner: id, "invites.user": me._id },
      { owner: id, open: true, spots: { $gt: 0 }, event: { $in: [...live] } },
    ],
  });
  return dealing ? them : null;
}

/** A chat is open only after a yes: an accepted hello, or a place on the same team. */
export async function canChat(db: Db, me: User, id: string): Promise<User | null> {
  const them = await other(db, me, id);
  if (!them) return null;
  const yes = (await links(db).findOne({ _id: pair(me._id, id), status: "accepted" })) ?? (await teams(db).findOne({ members: { $all: [me._id, id] } }));
  return yes ? them : null;
}

/** Everyone this person may chat with. */
async function partners(db: Db, me: User): Promise<User[]> {
  if (!me.adultAt) return [];
  const [hellos, mine, blocked] = await Promise.all([
    links(db).find({ users: me._id, status: "accepted" }).toArray(),
    teams(db).find({ members: me._id }, { projection: { members: 1 } }).toArray(),
    blockedWith(db, me._id),
  ]);
  const ids = new Set([...hellos.flatMap((l) => l.users), ...mine.flatMap((t) => t.members)]);
  ids.delete(me._id);
  return users(db).find({ _id: { $in: [...ids].filter((id) => !blocked.has(id)) }, banned: { $ne: true }, adultAt: { $ne: null } }).toArray();
}

export type Chat = { them: User; last: Message | null; unread: number };

/** The chats, newest talk first; people with nothing said yet come after. */
export async function chats(db: Db, me: User): Promise<Chat[]> {
  const found = await partners(db, me);
  // ponytail: the newest 1000 messages give the previews; aggregate per chat when someone has more
  const recent = found.length ? await messages(db).find({ $or: [{ from: me._id }, { to: me._id }] }, { sort: { at: -1 }, limit: 1000 }).toArray() : [];
  return found
    .map((them) => {
      const chat = pair(me._id, them._id);
      return { them, last: recent.find((m) => m.chat === chat) ?? null, unread: recent.filter((m) => m.chat === chat && m.to === me._id && !m.read).length };
    })
    .sort((a, b) => (b.last?.at ?? "").localeCompare(a.last?.at ?? "") || a.them.name.localeCompare(b.them.name));
}

/** Hellos, team invites, and people asking to join their team: all waiting for this person's answer. */
export async function waiting(db: Db, me: User) {
  if (!me.adultAt) return { hellos: [] as (Link & { them: User })[], invites: [] as (Team & { them: User; note: string })[], requests: [] as (Team & { them: User; note: string })[] };
  const [hellos, invited, asked, blocked] = await Promise.all([
    links(db).find({ to: me._id, status: "pending" }, { sort: { at: -1 }, limit: 100 }).toArray(),
    teams(db).find({ "invites.user": me._id }).toArray(),
    teams(db).find({ owner: me._id, "requests.0": { $exists: true } }).toArray(),
    blockedWith(db, me._id),
  ]);
  const ids = [...hellos.map((l) => l.from), ...invited.map((t) => t.owner), ...asked.flatMap((t) => t.requests.map((r) => r.user))].filter((id) => !blocked.has(id));
  const people = new Map((ids.length ? await users(db).find({ _id: { $in: ids }, banned: { $ne: true } }).toArray() : []).map((u) => [u._id, u]));
  return {
    hellos: hellos.flatMap((l) => (people.has(l.from) ? [{ ...l, them: people.get(l.from)! }] : [])),
    invites: invited.flatMap((t) => (people.has(t.owner) ? [{ ...t, them: people.get(t.owner)!, note: t.invites!.find((i) => i.user === me._id)!.note }] : [])),
    requests: asked.flatMap((t) => t.requests.flatMap((r) => (people.has(r.user) ? [{ ...t, them: people.get(r.user)!, note: r.note }] : []))),
  };
}

/** The number beside Messages: unread messages plus things waiting for an answer. */
export async function inboxCount(db: Db, me: User): Promise<number> {
  if (!me.adultAt) return 0;
  const [asked, unread] = await Promise.all([waiting(db, me), messages(db).find({ to: me._id, read: false }, { projection: { from: 1 }, limit: 100 }).toArray()]);
  // a chat that has since closed must not leave a number that can never be cleared
  const open = unread.length ? new Set((await partners(db, me)).map((u) => u._id)) : new Set<string>();
  return asked.hellos.length + asked.invites.length + asked.requests.length + unread.filter((m) => open.has(m.from)).length;
}

/** The thread with one person, oldest first, marked read. Null when there is no chat between them. */
export async function thread(db: Db, me: User, id: string) {
  const them = await canChat(db, me, id);
  if (!them) return null;
  const chat = pair(me._id, id);
  // ponytail: the last 200 messages; "load older" when a chat outgrows that
  const found = (await messages(db).find({ chat }, { sort: { at: -1 }, limit: 200 }).toArray()).reverse();
  if (found.some((m) => m.to === me._id && !m.read)) await messages(db).updateMany({ chat, to: me._id, read: false }, { $set: { read: true } });
  return { them, messages: found };
}

/** `q` is one box for everything: a name, a skill, a role, a college or a city. `by`: "near" puts the closest city first, "gaps" those who do what you do not. */
export type Filter = { event?: string; role?: string; skill?: string; place?: string; q?: string; by?: string };
/** Where the two of you stand. "asked": your hello waits for them; "asks": theirs waits for you; "declined": they said no to yours. */
export type Hello = "chat" | "asked" | "asks" | "declined" | null;
export type Found = { user: User; reasons: string[]; events: string[]; km: number | null; hello: Hello };

const same = (a: string | null | undefined, b: string | null | undefined) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();
const listing = (names: string[]) => new Intl.ListFormat("en-GB").format(names);

/** The people looking for a team, best fit first and the fuller profile between equals, each with the plain reasons for their place in the order. */
export async function people(db: Db, me: User, events: Hackathon[], filter: Filter = {}, now = new Date()): Promise<Found[]> {
  if (!me.adultAt) return [];
  const title = new Map(events.filter((e) => isLive(e, now)).map((e) => [e.id, e.title]));
  const live = new Set(title.keys());
  const blocked = await blockedWith(db, me._id);
  // ponytail: the 500 most recently updated are loaded and ranked here; rank in the database when there are more
  const found = await users(db)
    .find({ adultAt: { $ne: null }, banned: { $ne: true }, $or: [{ open: true }, { lookingFor: { $in: [...live] } }], _id: { $ne: me._id, $nin: [...blocked] } }, { sort: { updatedAt: -1 }, limit: 500 })
    .toArray();
  const skill = filter.skill?.trim().toLowerCase();
  const place = filter.place?.trim().toLowerCase();
  const typed = filter.q?.trim().toLowerCase().split(/[\s,]+/).filter(Boolean) ?? [];
  const [said, both] = await Promise.all([links(db).find({ users: me._id }).toArray(), teams(db).find({ members: me._id }, { projection: { members: 1 } }).toArray()]);
  const mates = new Set(both.flatMap((t) => t.members));
  const hellos = new Map(said.map((l) => [l.users.find((u) => u !== me._id)!, l]));
  const hello = (id: string): Hello => {
    const l = hellos.get(id);
    return mates.has(id) || l?.status === "accepted" ? "chat" : l?.status === "pending" ? (l.from === me._id ? "asked" : "asks") : l?.status === "declined" && l.from === me._id ? "declined" : null;
  };
  // skills your own teams still ask for
  const asked = [...new Set((await teams(db).find({ owner: me._id, spots: { $gt: 0 }, ...(filter.event ? { event: filter.event } : { event: { $in: [...live] } }) }).toArray()).flatMap((t) => t.wanted))];
  const mine = new Set((me.lookingFor ?? []).filter((id) => live.has(id)));
  return found
    .filter((u) => !filter.event || u.open || u.lookingFor?.includes(filter.event))
    .filter((u) => !filter.role || u.roles?.includes(filter.role))
    .filter((u) => !skill || [...u.skills, ...(u.github?.languages ?? [])].some((s) => s.toLowerCase().includes(skill)))
    .filter((u) => !place || [u.college, u.city].some((v) => v?.toLowerCase().includes(place)))
    .filter((u) => {
      const all = typed.length ? [u.name, u.college, u.city, ...u.skills, ...(u.roles ?? []), ...(u.github?.languages ?? [])].join(" ").toLowerCase() : "";
      return typed.every((w) => all.includes(w));
    })
    .map((user) => {
      const far = me.at && user.at ? Math.round(km(me.at, user.at)) : null;
      const have = new Set(me.skills.map((s) => s.toLowerCase()));
      const fresh = user.skills.filter((s) => !have.has(s.toLowerCase()));
      const chosen = (user.lookingFor ?? []).filter((id) => live.has(id));
      const shared = chosen.filter((id) => mine.has(id));
      const brings = me.roles?.length ? (user.roles ?? []).filter((r) => !me.roles!.includes(r)) : [];
      const knows = [...user.skills, ...(user.roles ?? []), ...(user.github?.languages ?? [])].map((s) => s.toLowerCase());
      const fits = asked.filter((s) => knows.includes(s.toLowerCase()));
      const reasons: [number, string][] = [];
      if (fits.length) reasons.push([6, `Has ${listing(fits.slice(0, 3))}, which your team wants`]);
      if (filter.event && chosen.includes(filter.event)) reasons.push([8, "Wants this hackathon"]);
      if (shared.length) reasons.push([4, `Also looking at ${title.get(shared[0]!)}${shared.length > 1 ? ` and ${shared.length - 1} more` : ""}`]);
      const more = brings.filter((r) => !fits.some((s) => same(s, r)));
      if (more.length) reasons.push([2, `Brings ${listing(more)}, which you don't do`]);
      if (same(me.goal, user.goal)) reasons.push([2, `Also here ${user.goal!.toLowerCase()}`]);
      if (same(me.college, user.college)) reasons.push([2, "Same college"]);
      if (same(me.city, user.city)) reasons.push([1, "Same city"]);
      else if (far !== null && far <= 100) reasons.push([0.5, `About ${Math.max(1, far)} km away`]);
      return { user, hello: hello(user._id), reasons: reasons.map((r) => r[1]), events: chosen.map((id) => title.get(id)!), km: far, gap: brings.length * 3 + Math.min(fresh.length, 5) / 2, score: reasons.reduce((n, r) => n + r[0], 0) - lacks(user).length / 20 };
    })
    .filter((p) => (filter.by === "near" ? p.km !== null : filter.by === "gaps" ? p.gap >= 1 : true))
    .sort((a, b) => (filter.by === "near" ? a.km! - b.km! : filter.by === "gaps" ? b.gap - a.gap : 0) || b.score - a.score)
    .map(({ score, gap, ...rest }) => rest);
}

/** Blocking ends everything between two people: the hello, open requests and invites, and a shared team of your own. */
export async function block(db: Db, me: User, id: string, now: Date) {
  await blocks(db).updateOne({ _id: `${me._id}>${id}` }, { $setOnInsert: { by: me._id, user: id, at: now.toISOString() } }, { upsert: true });
  // a hello of yours they turned down stays turned down: blocking and unblocking must not open the door again
  await links(db).deleteOne({ _id: pair(me._id, id), $nor: [{ status: "declined", from: me._id }] });
  await messages(db).updateMany({ chat: pair(me._id, id), read: false }, { $set: { read: true } });
  for (const [owner, them] of [[me._id, id], [id, me._id]] as const)
    await teams(db).updateMany({ owner }, { $pull: { requests: { user: them }, invites: { user: them } } });
  // your team loses them; theirs loses you
  await teams(db).updateMany({ owner: me._id, members: id }, { $pull: { members: id }, $inc: { spots: 1 }, $addToSet: { declined: id } });
  await teams(db).updateMany({ owner: id, members: me._id }, { $pull: { members: me._id }, $inc: { spots: 1 } });
}

/** Every button about another person. `form` is what the browser sent; `me` comes from the session, never from the form. */
export async function reach(db: Db, me: User, form: Record<string, unknown>, events: Hackathon[], now = new Date()): Promise<Said> {
  const field = (name: string) => String(form[name] ?? "");
  const what = field("do");
  const at = now.toISOString();
  if (!me.adultAt) return "profile";

  if (what === "look" || what === "unlook") {
    const event = events.find((e) => e.id === field("event") && isLive(e, now));
    if (!event) return "closed";
    if (what === "unlook") {
      await users(db).updateOne({ _id: me._id }, { $pull: { lookingFor: event.id } });
      return "notlooking";
    }
    if (room(event) < 1) return "solo";
    const live = openIds(events, now);
    const kept = (me.lookingFor ?? []).filter((id) => live.has(id) && id !== event.id);
    if (kept.length >= MAX_LOOKING) return "manyevents";
    await users(db).updateOne({ _id: me._id }, { $set: { lookingFor: [...kept, event.id], updatedAt: at } });
    return "looking";
  }

  const id = field("user");
  if (what === "unblock") {
    await blocks(db).deleteOne({ _id: `${me._id}>${id}` });
    return "unblocked";
  }

  if (what === "block" || what === "report") {
    // no visibility check: a person must always be able to block someone who has dealt with them
    const them = id === me._id ? null : await users(db).findOne({ _id: id }, { projection: { name: 1 } });
    if (!them) return "gone";
    if (what === "report") {
      const reason = field("reason").trim();
      if (reason.length < 5 || reason.length > 500) return "reason";
      // never behind the daily limit; one open report per person, so it cannot be used to flood either
      const recent = await messages(db).find({ chat: pair(me._id, id) }, { sort: { at: -1 }, limit: 30 }).toArray();
      await reports(db).updateOne(
        { by: me._id, user: id, done: false },
        { $set: { name: them.name, reason, messages: recent.reverse().map(({ from, text, at }) => ({ from, text, at })), at }, $setOnInsert: { _id: randomUUID() } },
        { upsert: true },
      );
    }
    await block(db, me, id, now);
    return what === "block" ? "blocked" : "reported";
  }

  if (what === "send") {
    const text = field("text").replace(/\r\n/g, "\n").replace(/[^\P{Cc}\n\t]/gu, "").trim();
    if (!(await canChat(db, me, id))) return "nochat";
    if (!text || text.length > MAX_MESSAGE) return "empty";
    if (!(await spend(db, me._id, now, "sent", DAILY_MESSAGES))) return "limit";
    await messages(db).insertOne({ _id: randomUUID(), chat: pair(me._id, id), from: me._id, to: id, text, at, read: false });
    return "sent";
  }

  if (what === "unhi") {
    await links(db).deleteOne({ _id: pair(me._id, id), from: me._id, status: "pending" });
    return "unhi";
  }
  if (what === "yes" || what === "no") {
    // only the person it was sent to can answer it
    if (!(await other(db, me, id))) return "gone";
    const done = await links(db).updateOne({ _id: pair(me._id, id), to: me._id, status: "pending" }, { $set: { status: what === "yes" ? "accepted" : "declined" } });
    return !done.modifiedCount ? "gone" : what === "yes" ? "connected" : "no";
  }

  if (what !== "hi" && what !== "invite") return "gone";
  if (!(await visible(db, me, id, events, now)) || id === me._id) return "gone";
  // it reaches them before they said yes, so it carries no numbers, addresses or links
  const note = clean(field("note").slice(0, 1000), 300) ?? "";

  if (what === "invite") {
    const team = await teams(db).findOne({ _id: field("team"), owner: me._id });
    const event = team && events.find((e) => e.id === team.event && isLive(e, now));
    if (!team || !event || team.spots < 1) return "noroom";
    if (team.members.includes(id)) return "connected";
    if (team.requests.some((r) => r.user === id)) return "alreadyasked";
    if (team.invites?.some((i) => i.user === id)) return "waiting";
    if (team.refused?.includes(id)) return "nope";
    if (!(await spend(db, me._id, now))) return "limit";
    const done = await teams(db).updateOne(
      { _id: team._id, "invites.user": { $ne: id }, [`invites.${MAX_WAITING - 1}`]: { $exists: false } },
      { $push: { invites: { user: id, note, at } } },
    );
    return done.modifiedCount ? "invited" : "limit";
  }

  const _id = pair(me._id, id);
  const link = await links(db).findOne({ _id });
  if (link?.status === "accepted") return "connected";
  if (link?.status === "pending") {
    // both have now asked: that is a yes
    if (link.to !== me._id) return "waiting";
    await links(db).updateOne({ _id }, { $set: { status: "accepted" } });
    return "connected";
  }
  // declined: only the one who said no may start again
  if (link && link.from === me._id) return "nope";
  if (!(await spend(db, me._id, now, "used", DAILY_LIMIT))) return "limit";
  await links(db).replaceOne({ _id }, { users: [me._id, id], from: me._id, to: id, note, status: "pending", at }, { upsert: true });
  return "hi";
}

/** For the person who runs the site: end their sessions and take them off every list. The record stays so they cannot return. */
export async function ban(db: Db, id: string): Promise<boolean> {
  const done = await users(db).updateOne({ _id: id }, { $set: { banned: true, open: false, lookingFor: [] } });
  if (!done.matchedCount) return false;
  await db.collection("sessions").deleteMany({ user: id });
  await teams(db).deleteMany({ owner: id });
  await teams(db).updateMany({ members: id }, { $pull: { members: id }, $inc: { spots: 1 } });
  await teams(db).updateMany({}, { $pull: { requests: { user: id }, invites: { user: id } } });
  await links(db).deleteMany({ users: id });
  await db.collection("votes").deleteMany({ user: id });
  await db.collection("comments").deleteMany({ user: id });
  await forgetPosts(db, id);
  await reports(db).updateMany({ user: id }, { $set: { done: true } });
  return true;
}
