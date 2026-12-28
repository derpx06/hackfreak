/** People and teams: who may join whom, and who gets to see what. */
import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { z } from "zod";
import { clean, isLive } from "./pipeline/normalise.ts";
import type { Hackathon } from "./schema.ts";

export const DAILY_LIMIT = 20; // teams started plus requests sent, per person per India day
export const MAX_SPOTS = 9; // when the event does not say its team size
export const MAX_WAITING = 30; // unanswered requests one team can hold

export type User = {
  _id: string; // Google's id for the account
  name: string;
  picture: string | null;
  college: string | null;
  city: string | null;
  skills: string[];
  contact: string | null;
  adultAt: string | null; // when they confirmed being 18 or older
  used?: { day: string; n: number };
};
export type Team = {
  _id: string;
  event: string;
  eventTitle: string; // kept so a team can still be named after its event has gone
  owner: string;
  building: string;
  wanted: string[];
  spots: number;
  open: boolean;
  members: string[]; // the owner first
  requests: { user: string; note: string; at: string }[];
  declined: string[]; // turned down or removed: they cannot ask this team again
  createdAt: string;
};

export const users = (db: Db) => db.collection<User>("users");
export const teams = (db: Db) => db.collection<Team>("teams");

// ---- forms ----

/** Typed text: length checked, then links, emails and phone numbers taken out; contacts have their own field. */
const text = (max: number) =>
  z.string().default("").transform((v) => v.replace(/\r\n/g, "\n")).pipe(z.string().max(max)).transform((v) => clean(v, max));
// room above the form's 200: saved skills are shown again joined with ", "
const skills = z.string().max(400).default("").transform((v) => [...new Set(v.split(",").flatMap((s) => clean(s, 30) ?? []))].slice(0, 10));

const ProfileForm = z.object({
  college: text(80),
  city: text(60),
  skills,
  contact: z
    .url({ protocol: /^https$/, hostname: z.regexes.domain })
    .max(200)
    .refine((v) => URL.canParse(v) && !new URL(v).username && !new URL(v).password)
    .transform((v) => new URL(v).href),
  adult: z.literal("on"),
});
const PROFILE_ERRORS: Record<string, string> = {
  college: "College: 80 characters at most.",
  city: "City: 60 characters at most.",
  skills: "Skills: a shorter list, please.",
  contact: "Contact link: a full web address starting with https://",
  adult: "Teams are only for people who are 18 or older. Tick the box to confirm.",
};

/** Returns what is wrong, or nothing after saving. */
export async function saveProfile(db: Db, id: string, form: Record<string, unknown>, now = new Date()): Promise<string[]> {
  const input = ProfileForm.safeParse(form);
  if (!input.success) return [...new Set(input.error.issues.map((i) => PROFILE_ERRORS[String(i.path[0])]!))];
  const { adult, ...profile } = input.data;
  // one write: a confirmed age is never saved without the contact link beside it. $literal keeps "$..." as text
  const typed = Object.fromEntries(Object.entries(profile).map(([name, value]) => [name, { $literal: value }]));
  await users(db).updateOne({ _id: id }, [{ $set: { ...typed, adultAt: { $ifNull: ["$adultAt", now.toISOString()] } } }]);
  return [];
}

const CreateForm = z.object({
  building: text(300).refine((v) => v !== null && v.length >= 10),
  wanted: skills,
  spots: z.coerce.number().int().min(1),
});

export const SAID = {
  created: "Your team is up.",
  asked: "Request sent. You will see the answer under My teams.",
  cancelled: "Request withdrawn.",
  accepted: "They are on your team. You can now see each other's contact links.",
  declined: "Request declined.",
  removed: "Removed from the team.",
  left: "You left the team.",
  shut: "The team is closed to new requests.",
  reopened: "The team is taking requests again.",
  deleted: "Team deleted.",
  profile: "Finish your profile first.",
  signin: "Please sign in and try again.",
  signinfailed: "Sign in did not finish. Please try again.",
  closed: "This event has closed.",
  solo: "This event is for solo participants.",
  invalid: "Check the form: say what you are building in 10 to 300 characters, and keep notes under 300.",
  already: "You are already on a team for this event.",
  full: "That team is not taking requests.",
  taken: "They have already joined another team for this event.",
  limit: "That is enough for one day. Try again tomorrow.",
  gone: "That team is no longer there.",
  saved: "Profile saved.",
  bye: "Your account and everything in it is deleted.",
} as const;
export type Said = keyof typeof SAID;

/** How many more people a team for this event may look for. */
export const room = (event: Pick<Hackathon, "teamMax">) => (event.teamMax ? event.teamMax - 1 : MAX_SPOTS);

/** One atomic count per person, so that parallel requests cannot slip past the limit. */
// ponytail: deleting the account resets the count; signing in with Google again is friction enough for now
async function spend(db: Db, id: string, now: Date): Promise<boolean> {
  const day = new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const after = await users(db).findOneAndUpdate(
    { _id: id },
    [{ $set: { used: { $cond: [{ $eq: ["$used.day", day] }, { day, n: { $add: ["$used.n", 1] } }, { day, n: 1 }] } } }],
    { returnDocument: "after" },
  );
  return !!after?.used && after.used.n <= DAILY_LIMIT;
}

const duplicate = (e: unknown) => (e as { code?: number }).code === 11000;

/** Every button on a team. `form` is what the browser sent; `me` comes from the session, never from the form. */
export async function act(db: Db, me: User, form: Record<string, unknown>, events: Hackathon[], now = new Date()): Promise<Said> {
  const all = teams(db);
  const field = (name: string) => String(form[name] ?? "");
  const live = (id: string) => events.find((e) => e.id === id && isLive(e, now));
  const onTeam = (event: string) => all.findOne({ event, members: me._id }, { projection: { _id: 1 } });
  const withdraw = (event: string, user: string) => all.updateMany({ event, "requests.user": user }, { $pull: { requests: { user } } });
  const what = field("do");

  if (what === "create") {
    if (!me.adultAt) return "profile";
    const event = live(field("event"));
    if (!event) return "closed";
    if (room(event) < 1) return "solo";
    const input = CreateForm.safeParse(form);
    if (!input.success || input.data.spots > room(event)) return "invalid";
    if (await onTeam(event.id)) return "already";
    if (!(await spend(db, me._id, now))) return "limit";
    try {
      await all.insertOne({
        _id: randomUUID(), event: event.id, eventTitle: event.title, owner: me._id, building: input.data.building!, wanted: input.data.wanted,
        spots: input.data.spots, open: true, members: [me._id], requests: [], declined: [], createdAt: now.toISOString(),
      });
    } catch (e) {
      if (duplicate(e)) return "already";
      throw e;
    }
    await withdraw(event.id, me._id);
    return "created";
  }

  const id = field("team");
  const team = await all.findOne({ _id: id });
  if (!team) return "gone";

  if (what === "request") {
    if (!me.adultAt) return "profile";
    if (!live(team.event)) return "closed";
    const note = text(300).safeParse(form.note ?? "");
    if (!note.success) return "invalid";
    if (await onTeam(team.event)) return "already";
    if (team.requests.some((r) => r.user === me._id)) return "asked";
    if (!(await spend(db, me._id, now))) return "limit";
    const done = await all.updateOne(
      { _id: id, open: true, spots: { $gt: 0 }, declined: { $ne: me._id }, "requests.user": { $ne: me._id }, [`requests.${MAX_WAITING - 1}`]: { $exists: false } },
      { $push: { requests: { user: me._id, note: note.data ?? "", at: now.toISOString() } } },
    );
    return done.modifiedCount ? "asked" : "full";
  }
  if (what === "cancel") {
    await all.updateOne({ _id: id }, { $pull: { requests: { user: me._id } } });
    return "cancelled";
  }
  if (what === "leave") {
    const done = await all.updateOne({ _id: id, owner: { $ne: me._id }, members: me._id }, { $pull: { members: me._id }, $inc: { spots: 1 } });
    return done.modifiedCount ? "left" : "gone";
  }

  // everything below is the owner's alone
  if (team.owner !== me._id) return "gone";
  const them = field("user");
  if (what === "accept") {
    const event = live(team.event);
    if (!event) return "closed";
    try {
      const done = await all.updateOne(
        { _id: id, spots: { $gt: 0 }, "requests.user": them, ...(event.teamMax && { [`members.${event.teamMax - 1}`]: { $exists: false } }) },
        { $push: { members: them }, $pull: { requests: { user: them } }, $inc: { spots: -1 } },
      );
      if (!done.modifiedCount) return "full";
    } catch (e) {
      if (!duplicate(e)) throw e;
      await all.updateOne({ _id: id }, { $pull: { requests: { user: them } } });
      return "taken";
    }
    await withdraw(team.event, them);
    return "accepted";
  }
  if (what === "decline") {
    await all.updateOne({ _id: id, "requests.user": them }, { $pull: { requests: { user: them } }, $addToSet: { declined: them } });
    return "declined";
  }
  if (what === "remove") {
    if (them !== team.owner) await all.updateOne({ _id: id, members: them }, { $pull: { members: them }, $inc: { spots: 1 }, $addToSet: { declined: them } });
    return "removed";
  }
  if (what === "close" || what === "open") {
    await all.updateOne({ _id: id }, { $set: { open: what === "open" } });
    return what === "open" ? "reopened" : "shut";
  }
  if (what === "delete") {
    await all.deleteOne({ _id: id });
    return "deleted";
  }
  return "gone";
}

/** Everything that is theirs, or about them. The account goes last, so a failure part way can be retried. */
export async function deleteAccount(db: Db, id: string) {
  await teams(db).deleteMany({ owner: id });
  await teams(db).updateMany({ members: id }, { $pull: { members: id }, $inc: { spots: 1 } });
  await teams(db).updateMany({ $or: [{ "requests.user": id }, { declined: id }] }, { $pull: { requests: { user: id }, declined: id } });
  await db.collection("sessions").deleteMany({ user: id });
  await users(db).deleteOne({ _id: id });
}

// ---- reading ----

/** Teams with room, newest first. Those of closed or vanished events drop out. */
export async function looking(db: Db, events: Hackathon[], filter: { event?: string; skill?: string } = {}, now = new Date()): Promise<Team[]> {
  const live = events.filter((e) => isLive(e, now) && (!filter.event || e.id === filter.event)).map((e) => e.id);
  // ponytail: the newest 500 are loaded and filtered here; page in the database when there are more
  const found = await teams(db).find({ open: true, spots: { $gt: 0 }, event: { $in: live } }, { sort: { createdAt: -1 }, limit: 500 }).toArray();
  const skill = filter.skill?.trim().toLowerCase();
  return skill ? found.filter((t) => [...t.wanted, t.building].some((s) => s.toLowerCase().includes(skill))) : found;
}

/** The teams someone is on, has asked to join or was turned down by, for one event or all. */
export const theirs = (db: Db, id: string, event?: string) =>
  teams(db).find({ $or: [{ members: id }, { "requests.user": id }, { declined: id }], ...(event && { event }) }, { sort: { createdAt: -1 } }).toArray();

export type Person = Pick<User, "name" | "picture" | "college" | "city" | "skills" | "contact"> & { id: string };
export type Card = Pick<Team, "event" | "eventTitle" | "building" | "wanted" | "spots" | "open"> & {
  id: string;
  live: boolean;
  you: "owner" | "member" | "asked" | "declined" | null;
  owner: Person | null;
  members: Person[];
  requests: (Person & { note: string })[];
};

/**
 * What one viewer may see; pages render nothing else. Names are for people who confirmed their age,
 * members for their own team, requests for its owner, and contact links pass only between members.
 */
export async function cards(db: Db, found: Team[], viewer: User | null | undefined, events: Hackathon[], now = new Date()): Promise<Card[]> {
  const me = viewer?._id ?? "";
  const adult = !!viewer?.adultAt;
  const needed = found.flatMap((t) => (adult ? [t.owner, ...(t.members.includes(me) ? t.members : []), ...(t.owner === me ? t.requests.map((r) => r.user) : [])] : []));
  const people = new Map((needed.length ? await users(db).find({ _id: { $in: [...new Set(needed)] } }).toArray() : []).map((u) => [u._id, u]));
  const live = new Set(events.filter((e) => isLive(e, now)).map((e) => e.id));

  return found.map((t) => {
    const inside = adult && t.members.includes(me);
    const person = (id: string): Person[] => {
      const u = people.get(id);
      if (!u) return [];
      const contact = inside && id !== me && t.members.includes(id) ? u.contact : null;
      return [{ id, name: u.name, picture: u.picture, college: u.college, city: u.city, skills: u.skills, contact }];
    };
    const you = t.owner === me ? "owner" : t.members.includes(me) ? "member" : t.requests.some((r) => r.user === me) ? "asked" : t.declined.includes(me) ? "declined" : null;
    return {
      id: t._id, event: t.event, eventTitle: t.eventTitle, building: t.building, wanted: t.wanted, spots: t.spots, open: t.open,
      live: live.has(t.event), you,
      // contact links are listed once, among the members
      owner: person(t.owner).map((p) => ({ ...p, contact: null }))[0] ?? null,
      members: inside ? t.members.flatMap(person) : [],
      requests: you === "owner" ? t.requests.flatMap((r) => person(r.user).map((p) => ({ ...p, note: r.note }))) : [],
    };
  });
}
