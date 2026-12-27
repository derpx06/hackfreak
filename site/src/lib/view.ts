/** Pure display logic: what to show, in what words. */
import MiniSearch from "minisearch";
import { isLive } from "../../../src/pipeline/normalise.ts";
import type { Hackathon, SourceConfig } from "../../../src/schema.ts";

export const PER_PAGE = 30;
export const NONE = "Not announced";
export const MODE_NAMES = { online: "Online", "in-person": "In person", hybrid: "Hybrid" } as const;

export type Query = { q: string; mode: string; source: string; city: string; world: boolean; page: number };
export const readQuery = (p: URLSearchParams): Query => ({
  q: (p.get("q") ?? "").trim().slice(0, 100),
  mode: p.get("mode") ?? "",
  source: p.get("source") ?? "",
  city: p.get("city") ?? "",
  world: p.get("world") === "1",
  page: Math.max(1, Number.parseInt(p.get("page") ?? "1", 10) || 1),
});

/** India first: India, anything online, and places we were not told. */
export const nearIndia = (e: Hackathon) => e.mode === "online" || e.country === null || e.country === "India";

export function search(events: Hackathon[], q: string): Hackathon[] {
  if (!q) return events;
  const index = new MiniSearch({ fields: ["title", "city", "state", "organiser", "venue"], searchOptions: { prefix: true, fuzzy: 0.2, combineWith: "AND" } });
  index.addAll(events);
  const hits = new Set(index.search(q).map((r) => r.id));
  return events.filter((e) => hits.has(e.id));
}

export function view(all: Hackathon[], query: Query, now = new Date()) {
  const open = all.filter((e) => isLive(e, now)); // something may have closed since the last update
  const scope = query.world ? open : open.filter(nearIndia);
  const found = search(scope, query.q).filter(
    (e) =>
      (!query.mode || e.mode === query.mode) &&
      (!query.source || e.links.some((l) => l.source === query.source)) &&
      (!query.city || e.city === query.city),
  );
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const page = Math.min(query.page, pages);
  return {
    total: found.length,
    page,
    pages,
    events: found.slice((page - 1) * PER_PAGE, page * PER_PAGE),
    cities: [...new Set(scope.map((e) => e.city).filter((c): c is string => !!c))].sort(),
  };
}

const IST = "Asia/Kolkata";
const dayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: IST, day: "numeric", month: "short", year: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-IN", { timeZone: IST, hour: "numeric", minute: "2-digit", hour12: true });
export const day = (iso: string | null) => (iso ? dayFormat.format(new Date(iso)) : NONE);

/** A deadline at exactly midnight means the evening before; saying the next date would cost someone the event. */
export const lastMinute = (iso: string | null) =>
  iso && (Date.parse(iso) + 5.5 * 3_600_000) % 86_400_000 === 0 ? new Date(Date.parse(iso) - 60_000).toISOString() : iso;
export const moment = (iso: string | null) => (iso ? `${day(iso)}, ${timeFormat.format(new Date(iso))} IST` : NONE);

/** Whole calendar days in India between now and the deadline. */
export function daysLeft(iso: string | null, now = new Date()): number | null {
  if (!iso) return null;
  const istDay = (t: number) => Math.floor((t + 5.5 * 3_600_000) / 86_400_000);
  return istDay(Date.parse(iso)) - istDay(now.getTime());
}
export function closes(iso: string | null, now = new Date()): string {
  const n = daysLeft(iso, now);
  return n === null ? "Deadline not announced" : n <= 0 ? "Closes today" : n === 1 ? "Closes tomorrow" : `Closes in ${n} days`;
}

export const place = (e: Hackathon) =>
  e.mode === "online" ? "Online" : [...new Set([e.city, e.country && e.country !== "India" ? e.country : e.state].filter(Boolean))].join(", ") || e.country || "Place not announced";

export const platformName = (source: string, config: SourceConfig) => config[source]?.name ?? "Official site";
