/** People and teams: who may join whom, and who gets to see what. */
import { randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { z } from "zod";
import { cityName, clean, isLive } from "./pipeline/normalise.ts";
import type { Hackathon } from "./schema.ts";
import { readCities } from "./store.ts";
import { GOALS, HACKS, INTERESTS, LINES, PAGES, pageUrl, ROLES, TIMES, YEARS, type Card, type LineKey, type Pages, type Person, type User } from "./shapes.ts";

export const DAILY_LIMIT = 20; // teams started, requests, invites and hellos sent, per person per India day
export const MAX_SPOTS = 9; // when the event does not say its team size
export const MAX_WAITING = 30; // unanswered requests one team can hold

export { ROLES };

export type { Card, GitHub, Person, User } from "./shapes.ts";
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
  invites?: { user: string; note: string; at: string }[]; // asked by the owner, waiting for their yes
  refused?: string[]; // said no to an invite: they are not asked again
  createdAt: string;
};

export const users = (db: Db) => db.collection<User>("users");
export const teams = (db: Db) => db.collection<Team>("teams");
export const blocks = (db: Db) => db.collection<{ _id: string; by: string; user: string; at: string }>("blocks");

/** Everyone this person has blocked or been blocked by: they do not see each other anywhere. */
export async function blockedWith(db: Db, id: string): Promise<Set<string>> {
  if (!id) return new Set();
  const found = await blocks(db).find({ $or: [{ by: id }, { user: id }] }).toArray();
  return new Set(found.map((b) => (b.by === id ? b.user : b.by)));
}

// ---- forms ----

/** Typed text: length checked, then links, emails and phone numbers taken out; contacts have their own field. */
const text = (max: number) =>
  z.string().default("").transform((v) => v.replace(/\r\n/g, "\n")).pipe(z.string().max(max)).transform((v) => clean(v, max));
// room above the form's 200: saved skills are shown again joined with ", "
const words = (max: number) => z.string().max(400).default("").transform((v) => [...new Set(v.split(",").flatMap((s) => clean(s, 30) ?? []))].slice(0, max));
const skills = words(10);

/** A personal LinkedIn page and nothing else, tidied to one shape. */
export function linkedinUrl(value: string): string | null {
  const address = /^https?:/i.test(value) ? value : `https://${value}`;
  if (!URL.canParse(address)) return null;
  const url = new URL(address);
  const name = /^\/in\/([\p{L}\p{N}_%-]{2,100})\/?$/u.exec(url.pathname)?.[1];
  return /^([a-z]{2,3}\.)?linkedin\.com$/.test(url.hostname) && !url.username && !url.password && name ? `https://www.linkedin.com/in/${name}` : null;
}

const contactUrl = z
  .url({ protocol: /^https$/, hostname: z.regexes.domain })
  .max(200)
  .refine((v) => URL.canParse(v) && !new URL(v).username && !new URL(v).password)
  .transform((v) => new URL(v).href);

/** One thing to a line. */
const lines = (max: number) => z.string().max(max * 200).default("").transform((v) => v.split(/\r?\n/).flatMap((line) => clean(line, 160) ?? [])).pipe(z.array(z.string()).max(max));

/** One of a list, or nothing. */
const pick = (from: readonly string[]) => z.string().default("").refine((v) => !v || from.includes(v)).transform((v) => v || null);

const ProfileForm = z.object({
  college: text(80),
  city: text(60),
  about: text(300),
  skills,
  roles: z.array(z.enum(ROLES)).default([]),
  linkedin: z
    .string()
    .trim()
    .max(200)
    .default("")
    .refine((v) => !v || linkedinUrl(v) !== null)
    .transform((v) => (v ? linkedinUrl(v) : null)),
  contact: z.union([z.literal("").transform(() => null), contactUrl]).default(null),
  site: z.union([z.literal("").transform(() => null), z.string().trim().transform((v) => (/^https?:/i.test(v) ? v.replace(/^http:/i, "https:") : `https://${v}`)).pipe(contactUrl)]).default(null),
  year: pick(YEARS),
  hacks: pick(HACKS),
  goal: pick(GOALS),
  time: pick(TIMES),
  headline: text(100),
  course: text(80),
  languages: words(6),
  interests: z.array(z.enum(INTERESTS)).default([]),
  ...(Object.fromEntries(LINES.map((l) => [l.key, lines(l.max)])) as Record<LineKey, ReturnType<typeof lines>>),
  // a name or an address for each site; a wrong one is named in the answer
  pages: z.partialRecord(z.enum(PAGES.map((p) => p.key)), z.string().max(200)).default({}).transform((sent, ctx) => {
    const kept: Pages = {};
    for (const { key, name } of PAGES) {
      if (!sent[key]?.trim()) continue;
      const url = pageUrl(key, sent[key]);
      if (url) kept[key] = url;
      else ctx.addIssue({ code: "custom", message: name, path: [key] });
    }
    return kept;
  }),
  open: z.literal("on").optional().transform((v) => !!v),
  lookingFor: z.array(z.string().max(100)).max(20).default([]),
  adult: z.literal("on"),
});
const PROFILE_ERRORS: Record<string, string> = {
  college: "College: 80 characters at most.",
  city: "City: 60 characters at most.",
  about: "About you: 300 characters at most.",
  skills: "Skills: a shorter list, please.",
  roles: "Roles: pick from the list.",
  linkedin: "LinkedIn: your profile's address, like linkedin.com/in/your-name",
  contact: "Contact link: a full web address starting with https://",
  site: "Portfolio: a web address, like your-name.dev",
  year: "Year: pick from the list.",
  hacks: "Hackathons so far: pick from the list.",
  goal: "What you want: pick from the list.",
  time: "Time: pick from the list.",
  headline: "Headline: 100 characters at most.",
  course: "Course: 80 characters at most.",
  languages: "Languages: a shorter list, please.",
  interests: "Interests: pick from the list.",
  ...Object.fromEntries(LINES.map((l) => [l.key, `${l.name}: up to ${l.max}, and a line or two for each.`])),
  lookingFor: "Too many hackathons picked.",
  adult: "Teams are only for people who are 18 or older. Tick the box to confirm.",
};

/** Returns what is wrong, or nothing after saving. */
export async function saveProfile(db: Db, id: string, form: Record<string, unknown>, now = new Date()): Promise<string[]> {
  const input = ProfileForm.safeParse(form);
  if (!input.success) return [...new Set(input.error.issues.map((i) => (i.path[0] === "pages" ? `${PAGES.find((p) => p.key === i.path[1])?.name ?? "Links"}: your name there, or the address of your page.` : PROFILE_ERRORS[String(i.path[0])]!)))];
  const { adult, ...profile } = input.data;
  // "Bangalore" and "bengaluru" are one place; its middle is what "near me" measures from
  const known = cityName(profile.city, readCities());
  const { locate } = await import("./pipeline/geo.ts");
  const place = { city: known ?? profile.city, at: locate(known, null, readCities()) };
  // one write: a confirmed age is never saved without the rest beside it. $literal keeps "$..." as text
  const typed = Object.fromEntries(Object.entries({ ...profile, ...place, updatedAt: now.toISOString() }).map(([name, value]) => [name, { $literal: value }]));
  await users(db).updateOne({ _id: id }, [{ $set: { ...typed, adultAt: { $ifNull: ["$adultAt", now.toISOString()] } } }]);
  return [];
}

const CreateForm = z.object({
  building: z.preprocess((v) => String(v ?? "").trim() || "Open to ideas", text(300).refine((v) => v !== null && v.length >= 10)),
  wanted: skills,
  spots: z.coerce.number().int().min(1),
});

export const SAID = {
  created: "Your team is up.",
  asked: "Request sent. The answer shows up with your teams.",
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
  linked: "Connected.",
  unlinked: "GitHub removed from your profile.",
  taken_account: "That account already has its own Hackzy profile. Sign in with it, or delete that profile first.",
  otheraccount: "A different account is already connected.",
  onlyway: "GitHub is your only way to sign in, so it stays. Connect Google first.",
  invited: "Invite sent.",
  uninvited: "Invite withdrawn.",
  joined: "You are on the team. Say hello to them under Messages.",
  refused: "Invite declined.",
  alreadyasked: "They have already asked to join: you will find it with your teams.",
  noroom: "Start a team with an open spot first, on a hackathon's page.",
  hi: "Sent. You can chat once they accept.",
  waiting: "You have already sent one. Wait for their answer.",
  connected: "You are connected. Say hello.",
  unhi: "Withdrawn.",
  no: "Declined.",
  nope: "They declined earlier, so you cannot ask again.",
  nochat: "You can message each other once one of you accepts.",
  sent: "Sent.",
  empty: "Write something first: up to 1,000 characters.",
  blocked: "Blocked. Neither of you will see the other again.",
  unblocked: "Unblocked.",
  reported: "Reported and blocked. Thank you.",
  reason: "Say what happened, in 5 to 500 characters.",
  looking: "You are now listed for this hackathon.",
  notlooking: "You are no longer listed for this hackathon.",
  manyevents: "That is ten hackathons already. Remove one on your profile.",
} as const;
export type Said = keyof typeof SAID;

/** How many more people a team for this event may look for. */
export const room = (event: Pick<Hackathon, "teamMax">) => (event.teamMax ? event.teamMax - 1 : MAX_SPOTS);

/** One atomic count per person and day, so that parallel requests cannot slip past a limit. */
// ponytail: deleting the account resets the count; signing in with Google again is friction enough for now
export async function spend(db: Db, id: string, now: Date, field: "used" | "sent" | "said" = "used", limit = DAILY_LIMIT): Promise<boolean> {
  const day = new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10);
  const after = await users(db).findOneAndUpdate(
    { _id: id },
    [{ $set: { [field]: { $cond: [{ $eq: [`$${field}.day`, day] }, { day, n: { $add: [`$${field}.n`, 1] } }, { day, n: 1 }] } } }],
    { returnDocument: "after" },
  );
  return !!after?.[field] && after[field].n <= limit;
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

  // the only way onto a team: room, the event's team size and one team per person, all in one write
  const admit = async (user: string, waiting: "requests.user" | "invites.user"): Promise<Said> => {
    const event = live(team.event);
    if (!event) return "closed";
    try {
      const done = await all.updateOne(
        { _id: id, spots: { $gt: 0 }, [waiting]: user, ...(event.teamMax && { [`members.${event.teamMax - 1}`]: { $exists: false } }) },
        { $push: { members: user }, $pull: { requests: { user }, invites: { user }, declined: user }, $inc: { spots: -1 } },
      );
      if (!done.modifiedCount) return "full";
    } catch (e) {
      if (!duplicate(e)) throw e;
      return "taken";
    }
    await withdraw(team.event, user);
    await all.updateMany({ event: team.event }, { $pull: { invites: { user } } });
    return "accepted";
  };

  if (what === "join") {
    if (!me.adultAt) return "profile";
    if ((await blockedWith(db, me._id)).has(team.owner)) return "gone";
    const said = await admit(me._id, "invites.user");
    return said === "accepted" ? "joined" : said === "taken" ? "already" : said;
  }
  if (what === "refuse") {
    await all.updateOne({ _id: id, "invites.user": me._id }, { $pull: { invites: { user: me._id } }, $addToSet: { refused: me._id } });
    return "refused";
  }

  if (what === "request") {
    if (!me.adultAt) return "profile";
    if (!live(team.event)) return "closed";
    if ((await blockedWith(db, me._id)).has(team.owner)) return "full";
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
    const said = await admit(them, "requests.user");
    if (said === "taken") await all.updateOne({ _id: id }, { $pull: { requests: { user: them } } });
    return said;
  }
  if (what === "uninvite") {
    await all.updateOne({ _id: id }, { $pull: { invites: { user: them } } });
    return "uninvited";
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
  await teams(db).updateMany({}, { $pull: { requests: { user: id }, invites: { user: id }, declined: id, refused: id } });
  await db.collection("links").deleteMany({ users: id });
  await db.collection("messages").deleteMany({ $or: [{ from: id }, { to: id }] });
  await db.collection("votes").deleteMany({ user: id });
  await db.collection("comments").deleteMany({ user: id });
  await (await import("./community.ts")).forgetPosts(db, id);
  // blocks others made against them stay: signing up again must not undo those. Reports stay too.
  await blocks(db).deleteMany({ by: id });
  await db.collection("sessions").deleteMany({ user: id });
  await users(db).deleteOne({ _id: id });
}

// ---- reading ----

/** Teams with room, newest first. Those of closed or vanished events, and of anyone blocked, drop out. */
export async function looking(db: Db, events: Hackathon[], filter: { event?: string; skill?: string } = {}, now = new Date(), viewer = ""): Promise<Team[]> {
  const live = events.filter((e) => isLive(e, now) && (!filter.event || e.id === filter.event)).map((e) => e.id);
  const blocked = [...(await blockedWith(db, viewer))];
  // ponytail: the newest 500 are loaded and filtered here; page in the database when there are more
  const found = await teams(db).find({ open: true, spots: { $gt: 0 }, event: { $in: live }, owner: { $nin: blocked } }, { sort: { createdAt: -1 }, limit: 500 }).toArray();
  const skill = filter.skill?.trim().toLowerCase();
  return skill ? found.filter((t) => [...t.wanted, t.building].some((s) => s.toLowerCase().includes(skill))) : found;
}

/** The teams someone is on, has asked to join, was invited to or was turned down by, for one event or all. */
export const theirs = (db: Db, id: string, event?: string) =>
  teams(db).find({ $or: [{ members: id }, { "requests.user": id }, { "invites.user": id }, { declined: id }], ...(event && { event }) }, { sort: { createdAt: -1 } }).toArray();

export const person = (u: User, contact: string | null = null): Person => ({
  id: u._id, name: u.name, picture: u.picture ?? u.github?.avatar ?? null, college: u.college, city: u.city, skills: u.skills, roles: u.roles ?? [], github: u.github ?? null, contact,
});

/**
 * What one viewer may see; pages render nothing else. Names are for people who confirmed their age,
 * members for their own team, requests and invites for its owner, and contact links pass only between members.
 */
export async function cards(db: Db, found: Team[], viewer: User | null | undefined, events: Hackathon[], now = new Date()): Promise<Card[]> {
  const me = viewer?._id ?? "";
  const adult = !!viewer?.adultAt;
  const needed = found.flatMap((t) => (adult ? [t.owner, ...(t.members.includes(me) ? t.members : []), ...(t.owner === me ? [...t.requests, ...(t.invites ?? [])].map((r) => r.user) : [])] : []));
  const [blocked, list] = await Promise.all([blockedWith(db, me), needed.length ? users(db).find({ _id: { $in: [...new Set(needed)] }, banned: { $ne: true } }).toArray() : []]);
  const people = new Map(list.filter((u) => !blocked.has(u._id)).map((u) => [u._id, u]));
  const live = new Set(events.filter((e) => isLive(e, now)).map((e) => e.id));

  // somebody who blocked you, or whom you blocked, is not there at all
  return found.filter((t) => !blocked.has(t.owner)).map((t) => {
    const inside = adult && t.members.includes(me);
    const show = (id: string): Person[] => {
      const u = people.get(id);
      return u ? [person(u, inside && id !== me && t.members.includes(id) ? u.contact : null)] : [];
    };
    const invite = t.invites?.find((i) => i.user === me);
    const you = t.owner === me ? "owner" : t.members.includes(me) ? "member" : invite ? "invited" : t.requests.some((r) => r.user === me) ? "asked" : t.declined.includes(me) ? "declined" : null;
    return {
      id: t._id, event: t.event, eventTitle: t.eventTitle, building: t.building, wanted: t.wanted, spots: t.spots, open: t.open,
      live: live.has(t.event), you, invite: invite?.note ?? "",
      // contact links are listed once, among the members
      owner: show(t.owner).map((p) => ({ ...p, contact: null }))[0] ?? null,
      members: inside ? t.members.flatMap(show) : [],
      requests: you === "owner" ? t.requests.flatMap((r) => show(r.user).map((p) => ({ ...p, note: r.note }))) : [],
      invited: you === "owner" ? (t.invites ?? []).flatMap((i) => show(i.user)) : [],
    };
  });
}
