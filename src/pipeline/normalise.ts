import type { Found, RawDetails } from "../lib/source.ts";
import { Listing, type Details } from "../schema.ts";
import { locate, round } from "./geo.ts";

export type Cities = Record<string, string>;

const EMAIL = /[\w.+-]+\s?(?:@|\[at\])\s?[\w-]+(?:\.[\w-]+)+/gi;
// any run of digits and phone punctuation; it is a phone number if it holds ten or more digits and is not two dates
const PHONE = /(?<![\w₹$€£]|\d[,.])[+(]{0,2}\d[\d ().\/-]{7,}\d(?!\w|,\d)/g;
const unphone = (run: string) => (run.replace(/\D/g, "").length >= 10 && !/(19|20)\d\d\D.*(19|20)\d\d/.test(run) ? "" : run);

/** Free text from a platform: one line, no personal contact details, no links. */
export function clean(value: unknown, max = 300): string | null {
  if (typeof value !== "string") return null;
  const out = value
    .replace(/<[^>]*>/g, " ")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/\s+/g, " ") // first, so that two spaces or a line break cannot hide a number
    .replace(EMAIL, "")
    .replace(PHONE, unphone)
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:|-]+|[\s,;:|-]+$/g, "")
    .slice(0, max)
    .trim();
  return out || null;
}

// a heading that opens a list of people to get in touch with
const CONTACTS = /^[^\p{L}\p{N}]*(?:(?:for|in case of) (?:any |more |further )?(?:queries|query|details|information|info|doubts|assistance)|contacts?(?: us| details?| info(?:rmation)?| persons?)?|queries|(?:student |faculty |event )?co-?ordinators?(?: details)?|organi[sz](?:ing|ers?)(?: team| committee| details)?|reach (?:out|us)|get in touch|point of contact|help ?line)(?![\p{L}])[^.]{0,50}$/iu;
const PERSONAL = /whats ?app|telegram|wa\.me|t\.me\/|co-?ordinator|\bcontact|\bph(?:one)?\s*(?:no|number)?\s*[.:-]|\bcall (?:us|me|on|at)\b/i;
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", ndash: "–", mdash: "—", hellip: "…", bull: "•" };

/** A platform's long description as plain paragraphs, with nobody's contact details in it. */
export function aboutText(value: unknown, max = 5000): string | null {
  if (typeof value !== "string") return null;
  const text = value
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/(p|div|h\d|li|ul|ol|tr|table|blockquote)>|<br\s*\/?>|<h\d\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:#(\d{1,6})|#x([0-9a-f]{1,5})|([a-z]{2,6}));/gi, (all, dec, hex, name) => (name ? (ENTITIES[name.toLowerCase()] ?? all) : String.fromCodePoint(Math.min(Number.parseInt(dec ?? hex, dec ? 10 : 16), 0x10ffff))));
  const out: string[] = [];
  let length = 0;
  for (const raw of text.split("\n")) {
    let line = raw.replace(/\s+/g, " ").trim();
    const bare = line.replace(/[*_#`~]+/g, "").trim();
    if (bare.length < 80 && CONTACTS.test(bare)) break; // contacts come last; the names under the heading go too
    // checked before web addresses are removed, so that a chat link takes its whole line
    if (PERSONAL.test(line) || line.replace(EMAIL, "") !== line || line.replace(PHONE, unphone) !== line) continue;
    line = line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/(?:https?:\/\/|www\.)\S+/g, "")
      .replace(/^#{1,6}\s*|\*\*|__|`|~~/g, "")
      .replace(/^[-*+]\s+/, "• ")
      .replace(/^(?:[-*_=]\s*){3,}$|^[•*]$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!line && (!out.length || out.at(-1) === "")) continue;
    length += line.length + 1;
    if (length > max) {
      out.push("…");
      break;
    }
    out.push(line);
  }
  return out.join("\n").trim() || null;
}

function cleanDetails(d: RawDetails): Details | null {
  const list = (values: unknown[] | undefined) => [...new Set((values ?? []).flatMap((v) => clean(v, 80) ?? []))].slice(0, 12);
  const out: Details = {
    about: aboutText(d.about),
    themes: list(d.themes),
    eligibility: list(d.eligibility),
    prizes: list(d.prizes),
    schedule: (d.schedule ?? []).flatMap((s) => {
      const name = clean(s.name, 100);
      return name ? [{ name, start: s.start ?? null, end: s.end ?? null }] : [];
    }).slice(0, 12),
    participants: typeof d.participants === "number" && Number.isInteger(d.participants) && d.participants > 0 ? d.participants : null,
  };
  return out.about || out.participants || out.themes.length || out.eligibility.length || out.prizes.length || out.schedule.length ? out : null;
}

/** Only http(s), with tracking parameters removed. */
export function cleanUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const u = new URL(value.trim());
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
    if (/(^|\.)(wa\.me|whatsapp\.com)$/i.test(u.hostname)) return null; // these carry phone numbers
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

/**
 * A known city that is a whole part of the venue text, read from the end, where addresses name the city.
 * "Anand Nagar, Pune" is Pune; "Jaipur Road, Ajmer" is not Jaipur.
 */
export function cityIn(venue: string | null, cities: Cities): string | null {
  if (!venue) return null;
  const parts = venue.toLowerCase().split(/[,;|()\n]| [-–] /).map((p) => p.replace(/[^a-z]+/g, " ").trim());
  const hit = parts.reverse().find((p) => Object.hasOwn(cities, p));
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
  const campus = /\b(?:IIT|NIT|IIIT|MNIT|SVNIT|VNIT)[\s,-]+([A-Za-z]+)/.exec(venue ?? "")?.[1]?.toLowerCase();
  const city = mode === "online" ? null : ((campus && cities[campus]) || cityName(found.city, cities) || cityIn(venue, cities));
  const startsAt = within(found.startsAt, now);
  let endsAt = within(found.endsAt, now);
  // an "end" before the start, or before registration even closes, is some other date
  const deadline = within(found.registrationDeadline, now);
  if (endsAt && ((startsAt && endsAt < startsAt) || (deadline && endsAt < deadline))) endsAt = null;
  let teamMin = positive(found.teamMin);
  let teamMax = positive(found.teamMax);
  if (teamMin && teamMax && teamMin > teamMax) teamMin = teamMax = null;
  const country = countryName(found.country) ?? (venue && /\bindia\b/i.test(venue) ? "India" : null);
  // the platform's own point if it gives a real one, else the city centre
  const [lat, lng] = [Number(found.lat), Number(found.lng)];
  const own = found.lat != null && found.lng != null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0);
  const point = mode === "online" ? null : own ? [round(lat), round(lng)] : locate(city, country, cities);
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
    country,
    lat: point?.[0] ?? null,
    lng: point?.[1] ?? null,
    startsAt,
    endsAt,
    registrationDeadline: deadline,
    isFree: found.isFree ?? null,
    teamMin,
    teamMax,
    prize: clean(found.prize, 120),
    audience: clean(found.audience, 80),
    rev: found.rev ?? null,
    details: found.details ? cleanDetails(found.details) : null,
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
