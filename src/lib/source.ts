/** The contract every file in src/sources implements, plus small helpers they share. */
import type { Listing } from "../schema.ts";
import type { Http } from "./http.ts";

export type Found = Partial<Omit<Listing, "source" | "details">> & { url: string; title: string; details?: RawDetails | null };
/** As the platform words it: `about` may be HTML or Markdown. normalise() cleans all of it. */
export type RawDetails = {
  about?: unknown;
  themes?: unknown[];
  eligibility?: unknown[];
  prizes?: unknown[];
  schedule?: { name?: unknown; start?: string | null; end?: string | null }[];
  participants?: unknown;
};
export type Ctx = { http: Http; now: Date; previous: Map<string, Listing> };
export type Source = {
  /** Fetch every row. Throw if the response no longer has the expected shape: never return [] for that. */
  list(ctx: Ctx): Promise<any[]>;
  /** One row to a listing. null = skip on purpose. Throw = bad row. */
  parse(row: any, ctx: Ctx): Found | null | Promise<Found | null>;
};

export function rows(value: unknown, what: string): any[] {
  if (!Array.isArray(value)) throw new Error(`unexpected response: ${what} is not a list`);
  return value;
}

export const bool = (v: unknown) => (typeof v === "boolean" ? v : null);

/** In streamed data "$23" points at another part of the page, which we do not follow, and "$$5" is the text "$5". */
const plain = (_: string, v: unknown) => (typeof v !== "string" ? v : /^\$(?:[0-9a-f]+|undefined|L[0-9a-f]+)$/.test(v) ? null : v.startsWith("$$") ? v.slice(1) : v);

/** The list or object that follows `marker` inside a Next.js page's streamed data. */
export function streamed(html: string, marker: string): any {
  const data = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1]!) as string).join("");
  const at = data.indexOf(marker);
  if (at < 0) throw new Error(`unexpected response: no ${marker} in the page data`);
  const from = at + marker.search(/[[{]/);
  for (let i = from, depth = 0, inString = false; i < data.length; i++) {
    const c = data[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "[" || c === "{") depth++;
    else if ((c === "]" || c === "}") && --depth === 0) return JSON.parse(data.slice(from, i + 1), plain);
  }
  throw new Error(`unexpected response: ${marker} is cut off`);
}

/** Every object with an @type in the page's JSON-LD. */
export function jsonLd(html: string): any[] {
  const out: any[] = [];
  const walk = (o: unknown) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === "object") {
      if ("@type" in o) out.push(o);
      Object.values(o).forEach(walk);
    }
  };
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    try {
      walk(JSON.parse(m[1]!));
    } catch {
      // one broken block must not hide the others
    }
  }
  return out;
}

/** A JSON-LD schema.org Event to the fields we keep. */
export function fromLdEvent(e: any): Omit<Found, "url" | "title"> {
  const mode = String(e.eventAttendanceMode ?? "");
  const place = [e.location].flat().find((l) => l?.["@type"] === "Place");
  const address = place?.address;
  return {
    mode: mode.includes("Mixed") ? "hybrid" : mode.includes("Offline") ? "in-person" : mode.includes("Online") ? "online" : null,
    venue: typeof address === "string" ? address : (place?.name ?? null),
    city: address?.addressLocality ?? null,
    state: address?.addressRegion ?? null,
    country: typeof address?.addressCountry === "string" ? address.addressCountry : null,
    organiser: [e.organizer].flat()[0]?.name ?? null,
    poster: [e.image].flat()[0] ?? null,
  };
}
