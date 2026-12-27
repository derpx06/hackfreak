import { createHash } from "node:crypto";
import type { Hackathon, Listing } from "../schema.ts";
import { describe } from "./normalise.ts";

export function cleanTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .replace(/['’]/g, "")
    .replace(/\b(\d+)(?:\.0)+\b/g, "$1")
    .replace(/\b20\d\d\b/g, " ")
    .replace(/\b(hackathon|national[- ]level|international|edition)\b/g, " ")
    .replace(/[^\p{L}\p{N}.]+/gu, " ")
    .replace(/(?<!\d)\.|\.(?!\d)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const VAGUE = new Set("hack hacks ideathon buildathon designathon datathon capture the flag ctf ai tech innovation coding code web web3 annual college open a an of student national mini hackfest codefest techfest techsprint hacksprint codesprint".split(" "));
export const isGeneric = (cleaned: string) => cleaned.length < 4 || cleaned.split(" ").every((w) => VAGUE.has(w) || /^[\d.]+$/.test(w));

const datesOf = (l: Listing) => [l.startsAt, l.endsAt, l.registrationDeadline].filter((d) => d !== null).map((d) => Date.parse(d));
const datesClose = (a: Listing, b: Listing) => datesOf(a).some((x) => datesOf(b).some((y) => Math.abs(x - y) <= 10 * 86_400_000));
const sameText = (a: string | null, b: string | null) => !!a && !!b && a.trim().toLowerCase() === b.trim().toLowerCase();

export function sameEvent(a: Listing, b: Listing): boolean {
  const title = cleanTitle(a.title);
  if (isGeneric(title) || title !== cleanTitle(b.title)) return false;
  if (a.city && b.city && !sameText(a.city, b.city)) return false;
  if (a.source === b.source && !sameText(a.organiser, b.organiser)) return false;
  // one word is not enough of a name on its own
  if (!title.includes(" ") && !sameText(a.city, b.city) && !sameText(a.organiser, b.organiser)) return false;
  return datesClose(a, b);
}

/** The same page, however it was typed. */
export function linkKey(url: string): string {
  const u = new URL(url);
  return u.host.replace(/^www\./, "") + u.pathname.replace(/\/+$/, "") + u.search;
}

const FACTS = ["organiser", "poster", "mode", "venue", "city", "state", "country", "lat", "lng", "startsAt", "endsAt", "registrationDeadline", "isFree", "teamMin", "teamMax", "prize", "audience"] as const;
const filled = (l: Listing) => FACTS.filter((f) => l[f] !== null).length;

function combine(group: Listing[]) {
  const [base, ...rest] = [...group].sort((a, b) => filled(b) - filled(a));
  const facts: Record<string, unknown> = { title: base!.title };
  for (const f of FACTS) facts[f] = base![f] ?? rest.map((l) => l[f]).find((v) => v !== null) ?? null;
  facts.registrationDeadline = group.map((l) => l.registrationDeadline).filter((d) => d !== null).sort()[0] ?? null;
  return facts as Omit<Hackathon, "id" | "description" | "links" | "firstSeenAt" | "lastSeenAt">;
}

const byDeadline = (a: Hackathon, b: Hackathon) => {
  const key = (e: Hackathon) => `${e.registrationDeadline ?? "~"}|${e.startsAt ?? "~"}|${e.id}`;
  return key(a) < key(b) ? -1 : 1;
};
export const sortEvents = (events: Hackathon[]) => events.sort(byDeadline);

/**
 * `listings` must arrive in a stable order (config order, then URL). An event keeps the id it had
 * whenever any of its links matches one from before.
 */
export function merge(listings: Listing[], previous: Hackathon[], now: Date) {
  const groups: Listing[][] = [];
  for (const l of listings) {
    const group = groups.find((g) => g.every((other) => linkKey(other.url) === linkKey(l.url) || sameEvent(other, l)));
    if (group) group.push(l);
    else groups.push([l]);
  }

  const before = new Map<string, Hackathon>();
  for (const e of previous) for (const link of e.links) before.set(linkKey(link.url), e);
  const taken = new Set<string>();
  const today = now.toISOString().slice(0, 10) + "T00:00:00.000Z";

  const events = groups.map((group): Hackathon => {
    const links = [...new Map(group.map((l) => [linkKey(l.url), { source: l.source, url: l.url }])).values()];
    const old = links.map((l) => before.get(linkKey(l.url))).find((e) => e && !taken.has(e.id));
    const facts = combine(group);
    const slug = cleanTitle(facts.title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "hackathon";
    let id = old?.id ?? `${slug}-${createHash("sha1").update(linkKey(links[0]!.url)).digest("hex").slice(0, 8)}`;
    while (taken.has(id)) id += "-2";
    taken.add(id);
    return { ...facts, id, description: describe(facts), links, firstSeenAt: old?.firstSeenAt ?? now.toISOString(), lastSeenAt: today };
  });

  // Same name but something disagrees: a person should look, we do not merge.
  // A vague name ("Hack 2027") is only worth a look when the city matches too.
  const titles = new Map<string, Hackathon[]>();
  for (const e of events) {
    const t = cleanTitle(e.title);
    const key = !isGeneric(t) ? t : t && e.city ? `${t}|${e.city}` : "";
    if (key) titles.set(key, [...(titles.get(key) ?? []), e]);
  }
  const uncertain = [...titles.values()].filter((g) => g.length > 1).map((g) => ({ title: g[0]!.title, links: g.flatMap((e) => e.links.map((l) => l.url)) }));

  return { events: sortEvents(events), uncertain };
}
