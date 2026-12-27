import type { Found } from "../lib/source.ts";
import { Listing } from "../schema.ts";

export type Cities = Record<string, string>;

const EMAIL = /[\w.+-]+\s?(?:@|\[at\])\s?[\w-]+(?:\.[\w-]+)+/gi;
const PHONE = /(?<![\d\w])(?:\+\d{1,3}[\s-]?\d{4,5}[\s-]?\d{5,7}|(?:\+?91[\s-]?|0)?[6-9]\d{4}[\s-]?\d{5})(?!\d)/g;

/** Free text from a platform: one line, no personal contact details, no links. */
export function clean(value: unknown, max = 300): string | null {
  if (typeof value !== "string") return null;
  const out = value
    .replace(/<[^>]*>/g, " ")
    .replace(EMAIL, "")
    .replace(PHONE, "")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:|-]+|[\s,;:|-]+$/g, "")
    .slice(0, max)
    .trim();
  return out || null;
}

/** Only http(s), with tracking parameters removed. */
export function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
    for (const key of [...u.searchParams.keys()]) if (/^(utm_|fbclid$|gclid$)/i.test(key)) u.searchParams.delete(key);
    return u.href;
  } catch {
    return null;
  }
}

export function cityName(value: unknown, cities: Cities): string | null {
  const name = clean(value, 80);
  if (!name || /\d/.test(name) || /^(na|n\/a|tbd|tba|online|virtual|remote|india)$/i.test(name)) return null;
  return cities[name.toLowerCase()] ?? name;
}

/** A known city named inside the venue text. */
export function cityIn(venue: string | null, cities: Cities): string | null {
  if (!venue) return null;
  const words = ` ${venue.toLowerCase().replace(/[^a-z]+/g, " ")} `;
  const hit = Object.keys(cities)
    .sort((a, b) => b.length - a.length)
    .find((alias) => words.includes(` ${alias} `));
  return hit ? cities[hit]! : null;
}

const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
function countryName(value: unknown): string | null {
  const name = clean(value, 80);
  if (!name) return null;
  if (/^[A-Z]{2}$/.test(name)) return countryNames.of(name) ?? name;
  if (/^(usa|united states of america)$/i.test(name)) return "United States";
  return name;
}

const within = (iso: string | null | undefined, now: Date) => {
  if (!iso) return null;
  const year = new Date(iso).getUTCFullYear();
  return year >= 2020 && year <= now.getUTCFullYear() + 3 ? iso : null; // typos like 2062 are not facts
};
const positive = (v: unknown) => (typeof v === "number" && Number.isInteger(v) && v > 0 && v < 1000 ? v : null);

export function normalise(found: Found, source: string, cities: Cities, now: Date): Listing {
  const mode = found.mode ?? null;
  const venue = mode === "online" ? null : clean(found.venue);
  // Platforms geocode campuses to neighbourhoods ("IIT Kanpur" becomes "Kalyanpur"); the name says the city.
  const campus = /\b(?:IIT|NIT|IIIT)[\s,-]+([A-Za-z]+)/.exec(venue ?? "")?.[1]?.toLowerCase();
  const city = mode === "online" ? null : ((campus && cities[campus]) || cityName(found.city, cities) || cityIn(venue, cities));
  const startsAt = within(found.startsAt, now);
  let endsAt = within(found.endsAt, now);
  if (startsAt && endsAt && endsAt < startsAt) endsAt = null;
  let teamMin = positive(found.teamMin);
  let teamMax = positive(found.teamMax);
  if (teamMin && teamMax && teamMin > teamMax) teamMin = teamMax = null;
  return Listing.parse({
    source,
    url: cleanUrl(found.url),
    title: clean(found.title, 200) ?? "",
    organiser: clean(found.organiser),
    poster: cleanUrl(found.poster),
    mode,
    venue,
    city,
    state: mode === "online" ? null : clean(found.state, 80),
    country: countryName(found.country) ?? (venue && /\bindia\b/i.test(venue) ? "India" : null),
    startsAt,
    endsAt,
    registrationDeadline: within(found.registrationDeadline, now),
    isFree: found.isFree ?? null,
    teamMin,
    teamMax,
    prize: clean(found.prize, 120),
    audience: clean(found.audience, 80),
    rev: found.rev ?? null,
  });
}

/** Platforms mix quizzes, CTFs and contests into their hackathon lists. */
export function isHackathon(title: string): boolean {
  if (/hack|ideathon|buildathon|designathon|datathon|\w+athon\b/i.test(title)) return true;
  return !/\b(quiz|ctf|capture the flag|case[- ]?study|coding (contest|challenge|competition)|debugging (test|contest|challenge)|webinar|workshop|boot\s?camp|meet-?up)\b/i.test(title);
}

/** Open or upcoming: the deadline has not passed; with no deadline, the event has not ended. No dates: keep. */
export function isLive(e: Pick<Listing, "registrationDeadline" | "startsAt" | "endsAt">, now: Date): boolean {
  const t = now.getTime();
  if (e.registrationDeadline) return Date.parse(e.registrationDeadline) >= t;
  if (e.endsAt) return Date.parse(e.endsAt) >= t;
  if (e.startsAt) return Date.parse(e.startsAt) + 86_400_000 >= t;
  return true;
}

export function describe(e: Pick<Listing, "mode" | "city" | "teamMin" | "teamMax" | "isFree">): string {
  const kind = e.mode === "online" ? "Online hackathon" : e.mode === "in-person" ? "In-person hackathon" : e.mode === "hybrid" ? "Hybrid hackathon" : "Hackathon";
  const where = e.city && e.mode !== "online" ? ` in ${e.city}` : "";
  const { teamMin: min, teamMax: max } = e;
  const team =
    max === 1 ? " for solo participants"
    : min && max ? (min === max ? ` for teams of ${max}` : ` for teams of ${min}-${max}`)
    : max ? ` for teams of up to ${max}`
    : "";
  const fee = e.isFree === true ? " Free entry." : e.isFree === false ? " Paid entry." : "";
  return `${kind}${where}${team}.${fee}`;
}
