/** Pure display logic: what to show, in what words. */
import MiniSearch from "minisearch";
export { countdown } from "./countdown.ts";
import { isLive } from "../../../src/pipeline/normalise.ts";
import type { Hackathon, SourceConfig } from "../../../src/schema.ts";

export const PER_PAGE = 24;
export const NONE = "Not announced";
export const MODE_NAMES = { online: "Online", "in-person": "In person", hybrid: "Hybrid" } as const;
export const RADII = [25, 50, 100, 250, 500];
const DAY = 86_400_000;

/** Themes are read from the event's name only, and the site says so. */
const TOPICS: Record<string, [string, RegExp]> = {
  ai: ["AI and ML", /\b(ai|ml|gen ?ai|agentic|agents?|llms?|machine learning|artificial intelligence)\b/i],
  web3: ["Web3", /\b(web ?3|blockchain|crypto|defi|solana|ethereum|eth ?global)\b/i],
  security: ["Security", /\b(cyber\w*|security|infosec)\b/i],
  health: ["Health", /\b(health\w*|medical|medtech|biotech)\b/i],
  fintech: ["Fintech", /\b(fin ?tech|finance|banking)\b/i],
  climate: ["Climate and farming", /\b(sustain\w*|climate|green|energy|agri\w*)\b/i],
  hardware: ["Hardware and IoT", /\b(iot|robo\w*|hardware|embedded|drones?|electronics?)\b/i],
  games: ["Games", /\b(games?|gaming)\b/i],
  data: ["Data", /\bdata\w*/i],
};

export type Query = {
  q: string;
  mode: string[];
  city: string[];
  state: string[];
  source: string[];
  topic: string[];
  team: number; // "we are N people", 0 = any
  fee: string; // "free" | "paid" | ""
  prize: boolean;
  closes: number; // days, 0 = any
  on: string; // registration closes on this day in India, "2026-12-30"
  starts: number; // days, 0 = any
  fresh: boolean; // added in the last three days
  open: boolean; // leave out events limited to a group such as high school
  near: string; // "lat,lng" or a city name
  within: number; // km
  sort: string; // "deadline" | "near" | "starts" | "new"
  world: boolean;
  saved: string[] | null;
  page: number;
};

const oneOf = <T>(value: T, allowed: T[], fallback: T) => (allowed.includes(value) ? value : fallback);

export function readQuery(p: URLSearchParams): Query {
  const many = (key: string) => [...new Set(p.getAll(key).filter(Boolean))].slice(0, 40);
  const number = (key: string) => Number.parseInt(p.get(key) ?? "", 10) || 0;
  const near = (p.get("near") ?? "").trim().slice(0, 60);
  return {
    q: (p.get("q") ?? "").trim().slice(0, 100),
    mode: many("mode").filter((m) => Object.hasOwn(MODE_NAMES, m)),
    city: many("city"),
    state: many("state"),
    source: many("source"),
    topic: many("topic").filter((t) => Object.hasOwn(TOPICS, t)),
    team: oneOf(number("team"), [1, 2, 3, 4, 5, 6], 0),
    fee: oneOf(p.get("fee") ?? "", ["free", "paid"], ""),
    prize: p.get("prize") === "1",
    closes: oneOf(number("closes"), [3, 7, 30], 0),
    on: /^\d{4}-\d{2}-\d{2}$/.test(p.get("on") ?? "") ? p.get("on")! : "",
    starts: oneOf(number("starts"), [7, 30, 90], 0),
    fresh: p.get("fresh") === "1",
    open: p.get("open") === "1",
    near,
    within: oneOf(number("within"), RADII, 100),
    sort: oneOf(p.get("sort") ?? "", ["deadline", "near", "starts", "new"], near ? "near" : "deadline"),
    world: p.get("world") === "1",
    saved: p.has("saved") ? (p.get("saved") ?? "").split(",").filter(Boolean).slice(-200) : null,
    page: Math.max(1, number("page") || 1),
  };
}

/** India first: India, anything online, and places we were not told. */
export const nearIndia = (e: Hackathon) => e.mode === "online" || e.country === null || e.country === "India";

export function search(events: Hackathon[], q: string): Hackathon[] {
  if (!q) return events;
  const index = new MiniSearch({ fields: ["title", "city", "state", "organiser", "venue"], searchOptions: { prefix: true, fuzzy: 0.2, combineWith: "AND" } });
  index.addAll(events);
  const hits = new Set(index.search(q).map((r) => r.id));
  return events.filter((e) => hits.has(e.id));
}

export function km([lat1, lng1]: [number, number], [lat2, lng2]: [number, number]): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(a));
}

/** Where "near me" measures from: coordinates from the browser, or a city we have events in. */
export function origin(near: string, events: Hackathon[]): [number, number] | null {
  const match = /^(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)$/.exec(near);
  if (match) {
    const [lat, lng] = [Number(match[1]), Number(match[2])];
    return Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? [lat, lng] : null;
  }
  const e = events.find((x) => x.lat !== null && x.city?.toLowerCase() === near.toLowerCase());
  return e ? [e.lat!, e.lng!] : null;
}

export const topics = (e: Hackathon) => Object.keys(TOPICS).filter((t) => TOPICS[t]![1].test(e.title));
export const topicName = (t: string) => TOPICS[t]?.[0] ?? t;
const teamFits = (e: Hackathon, n: number) => (e.teamMin !== null || e.teamMax !== null) && n >= (e.teamMin ?? 1) && n <= (e.teamMax ?? Infinity);
const inDays = (iso: string | null, days: number, now: Date) => !!iso && Date.parse(iso) >= now.getTime() - DAY && Date.parse(iso) <= now.getTime() + days * DAY;

/** New since the last few syncs. The very first import is not "new". */
export function isNew(e: Hackathon, all: Hackathon[], now = new Date()): boolean {
  const added = Date.parse(e.firstSeenAt);
  return now.getTime() - added < 3 * DAY && all.some((other) => Date.parse(other.firstSeenAt) < added - DAY / 2);
}

export type Option = { value: string; label: string; count: number; on: boolean };

export function view(all: Hackathon[], query: Query, now = new Date(), config: SourceConfig = {}, perPage = PER_PAGE) {
  const open = all.filter((e) => isLive(e, now)); // something may have closed since the last update
  const from = query.near ? origin(query.near, open) : null;
  const matched = open.find((e) => e.city?.toLowerCase() === query.near.toLowerCase())?.city ?? null;
  const distance = new Map<string, number>();
  if (from) for (const e of open) if (e.mode !== "online" && e.lat !== null && e.lng !== null) distance.set(e.id, km(from, [e.lat, e.lng]));

  // saved events and "near me" are about particular places or picks, so the India default does not narrow them
  const scope = query.saved ? open.filter((e) => query.saved!.includes(e.id)) : query.world || from ? open : open.filter(nearIndia);
  const searched = search(scope, query.q);
  const fresh = new Set(query.fresh ? searched.filter((e) => isNew(e, open, now)).map((e) => e.id) : []);

  const tests: Record<string, (e: Hackathon) => boolean> = {
    mode: (e) => !query.mode.length || query.mode.includes(e.mode ?? ""),
    city: (e) => !query.city.length || query.city.includes(e.city ?? ""),
    state: (e) => !query.state.length || query.state.includes(e.state ?? ""),
    source: (e) => !query.source.length || e.links.some((l) => query.source.includes(l.source)),
    topic: (e) => !query.topic.length || topics(e).some((t) => query.topic.includes(t)),
    team: (e) => !query.team || teamFits(e, query.team),
    fee: (e) => !query.fee || e.isFree === (query.fee === "free"),
    prize: (e) => !query.prize || e.prize !== null,
    closes: (e) => !query.closes || (daysLeft(e.registrationDeadline ? lastMinute(e.registrationDeadline) : null, now) ?? Infinity) <= query.closes,
    on: (e) => !query.on || indiaDate(lastMinute(e.registrationDeadline)) === query.on,
    starts: (e) => !query.starts || inDays(e.startsAt, query.starts, now),
    fresh: (e) => !query.fresh || fresh.has(e.id),
    open: (e) => !query.open || e.audience === null,
    near: (e) => !from || (distance.get(e.id) ?? Infinity) <= query.within,
  };
  const passing = (except?: string) => searched.filter((e) => Object.entries(tests).every(([name, test]) => name === except || test(e)));

  const found = passing();
  const by = {
    deadline: null, // the stored order: nearest deadline first
    near: (a: Hackathon, b: Hackathon) => (distance.get(a.id) ?? Infinity) - (distance.get(b.id) ?? Infinity),
    starts: (a: Hackathon, b: Hackathon) => (a.startsAt ?? "9").localeCompare(b.startsAt ?? "9"),
    new: (a: Hackathon, b: Hackathon) => b.firstSeenAt.localeCompare(a.firstSeenAt),
  }[query.sort as "deadline"];
  if (by) found.sort(by);

  // each filter's counts answer "what would I get if I picked this too?"
  const facet = (name: string, values: (e: Hackathon) => (string | null)[], label: (v: string) => string, selected: string[], order?: string[]): Option[] => {
    const counts = new Map<string, number>(selected.map((v) => [v, 0]));
    for (const e of passing(name)) for (const v of new Set(values(e))) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
    const options = [...counts].map(([value, count]) => ({ value, label: label(value), count, on: selected.includes(value) }));
    return options.sort(order ? (a, b) => order.indexOf(a.value) - order.indexOf(b.value) : (a, b) => b.count - a.count || a.label.localeCompare(b.label));
  };
  const same = (v: string) => v;
  const facets = {
    mode: facet("mode", (e) => [e.mode], (v) => MODE_NAMES[v as keyof typeof MODE_NAMES] ?? v, query.mode, Object.keys(MODE_NAMES)),
    city: facet("city", (e) => [e.city], same, query.city),
    state: facet("state", (e) => [e.state], same, query.state),
    topic: facet("topic", topics, topicName, query.topic),
    source: facet("source", (e) => e.links.map((l) => l.source), (v) => platformName(v, config), query.source),
  };

  const pages = Math.max(1, Math.ceil(found.length / perPage));
  const page = Math.min(query.page, pages);
  return {
    total: found.length,
    page,
    pages,
    events: found.slice((page - 1) * perPage, page * perPage),
    facets,
    distance,
    located: from !== null,
    place: matched,
    unplaced: from ? open.filter((e) => e.mode !== "online" && e.lat === null).length : 0,
    savedOpen: query.saved ? scope.length : 0,
    open,
    // what the pictures at the top are drawn from: everything the current India or Worldwide choice shows
    scope: query.world ? open : open.filter(nearIndia),
  };
}

export const indiaDate = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 10) : null);

/** How many registrations close on each of the next days, today first. */
export function radar(events: Hackathon[], now = new Date(), days = 14): { date: string; count: number }[] {
  const dates = events.map((e) => indiaDate(lastMinute(e.registrationDeadline)));
  return Array.from({ length: days }, (_, i) => {
    const date = indiaDate(new Date(now.getTime() + i * DAY).toISOString())!;
    return { date, count: dates.filter((d) => d === date).length };
  });
}

/**
 * India's cities with something on, placed by latitude and longitude. No outline is drawn:
 * borders are sensitive, and the dots already make the shape.
 */
export function cityDots(events: Hackathon[]): { city: string; count: number; x: number; y: number }[] {
  const found = new Map<string, { city: string; count: number; x: number; y: number }>();
  for (const e of events) {
    if (e.country !== "India" || !e.city || e.lat === null || e.lng === null || e.mode === "online") continue;
    // degrees to a 100 by 106 box, narrowed for how far north this is
    const at = found.get(e.city) ?? { city: e.city, count: 0, x: ((e.lng - 68) / 29.5) * 100, y: ((36 - e.lat) / 29) * 106 };
    at.count++;
    found.set(e.city, at);
  }
  return [...found.values()].filter((c) => c.x >= 0 && c.x <= 100 && c.y >= 0 && c.y <= 106).sort((a, b) => b.count - a.count || a.city.localeCompare(b.city));
}

/** "5 Jan", "5 to 6 Jan" or "30 Dec to 2 Jan 2027": when the event itself runs. */
export function runs(e: Pick<Hackathon, "startsAt" | "endsAt">): string | null {
  const from = e.startsAt && shortFormat.format(new Date(e.startsAt));
  const to = e.endsAt && shortFormat.format(new Date(e.endsAt));
  if (from && to && from !== to) return from.split(" ")[1] === to.split(" ")[1] ? `${from.split(" ")[0]} to ${to}` : `${from} to ${to}`;
  return from || (to ? `until ${to}` : null);
}

const IST = "Asia/Kolkata";
const dayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit", hour12: true });
export const day = (iso: string | null) => (iso ? dayFormat.format(new Date(iso)) : NONE);

/** A deadline at exactly midnight means the evening before; saying the next date would cost someone the event. */
export const lastMinute = (iso: string | null) =>
  iso && (Date.parse(iso) + 5.5 * 3_600_000) % DAY === 0 ? new Date(Date.parse(iso) - 60_000).toISOString() : iso;
export const time = (iso: string) => timeFormat.format(new Date(iso));
export const moment = (iso: string | null) => (iso ? `${day(iso)}, ${timeFormat.format(new Date(iso))} IST` : NONE);

/** Whole calendar days in India between now and the deadline. */
export function daysLeft(iso: string | null, now = new Date()): number | null {
  if (!iso) return null;
  const istDay = (t: number) => Math.floor((t + 5.5 * 3_600_000) / DAY);
  return istDay(Date.parse(iso)) - istDay(now.getTime());
}
const shortFormat = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short" });
const weekday = new Intl.DateTimeFormat("en-IN", { timeZone: IST, weekday: "long" });

/** ["Today", "Monday"] for a list heading; the year is added only when it is not this one. */
export function dateHeading(iso: string | null, now = new Date(), missing = "No date"): [string, string] {
  if (!iso) return [missing, ""];
  const date = new Date(iso);
  const n = daysLeft(iso, now)!;
  const year = (t: Date) => dayFormat.format(t).slice(-4);
  const label = n === 0 ? "Today" : n === 1 ? "Tomorrow" : year(date) === year(now) ? shortFormat.format(date) : dayFormat.format(date);
  return [label, weekday.format(date)];
}

export function closes(iso: string | null, now = new Date()): string {
  const n = daysLeft(iso, now);
  return n === null ? "Deadline not announced" : n <= 0 ? "Closes today" : n === 1 ? "Closes tomorrow" : `Closes in ${n} days`;
}

export const place = (e: Hackathon) =>
  e.mode === "online" ? "Online" : [...new Set([e.city, e.country && e.country !== "India" ? e.country : e.state].filter(Boolean))].join(", ") || e.country || "Place not announced";

export const teamSize = (e: Hackathon) =>
  !e.teamMin && !e.teamMax ? null
  : e.teamMax === 1 ? "Solo"
  : e.teamMin && e.teamMax && e.teamMin !== e.teamMax ? `${e.teamMin} to ${e.teamMax} people`
  : e.teamMax ? `${e.teamMin ? "" : "Up to "}${e.teamMax} people` : `${e.teamMin}+ people`;

export const platformName = (source: string, config: SourceConfig) => config[source]?.name ?? "Official site";

const escapeIcs = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\r\n|[\r\n]/g, "\\n");

/** Calendar files fold lines at 75 bytes, not characters: "₹" takes three. */
function fold(line: string): string {
  const parts = [""];
  for (const char of line) {
    if (Buffer.byteLength(parts.at(-1)! + char) > 74) parts.push("");
    parts[parts.length - 1] += char;
  }
  return parts.join("\r\n ");
}
const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** A calendar entry for the last hour before registration closes, with a reminder a day earlier. */
export function calendar(e: Hackathon, page: string, now = new Date()): string | null {
  const deadline = lastMinute(e.registrationDeadline);
  if (!deadline) return null;
  const end = Date.parse(deadline);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//HackFreak//Deadlines//EN", "BEGIN:VEVENT",
    `UID:${e.id}@hackfreak`, `DTSTAMP:${stamp(now.getTime())}`, `DTSTART:${stamp(end - 3_600_000)}`, `DTEND:${stamp(end)}`,
    `SUMMARY:${escapeIcs(`Register: ${e.title}`)}`,
    `DESCRIPTION:${escapeIcs(`Registration closes ${moment(deadline)}. Check the official page: ${e.links[0]!.url}`)}`,
    `URL:${page}`,
    "BEGIN:VALARM", "ACTION:DISPLAY", "TRIGGER:-P1D", `DESCRIPTION:${escapeIcs(`${e.title} closes tomorrow`)}`, "END:VALARM",
    "END:VEVENT", "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
