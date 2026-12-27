import { HttpError } from "../lib/http.ts";
import { rows, type Source } from "../lib/source.ts";
import { dayOnly, toIso } from "../lib/dates.ts";

const MODES: Record<string, "online" | "in-person" | "hybrid"> = { physical: "in-person", digital: "online", hybrid: "hybrid" };
const UNSET = /T(01:11:11|23:59:59)/;
const when = (value: string | undefined, end: boolean) => (value && UNSET.test(value) ? dayOnly(value, end) : toIso(value, { zone: "utc" }));

export default {
  async list({ http, now }) {
    // season 2027 runs from about August 2026 to July 2027
    const season = now.getUTCFullYear() + (now.getUTCMonth() >= 7 ? 1 : 0);
    const out: any[] = [];
    for (const s of [season, season + 1]) {
      try {
        const html = await http.text(`https://www.mlh.com/seasons/${s}/events`);
        const json = /<script[^>]*data-page="app"[^>]*>([\s\S]*?)<\/script>/.exec(html)?.[1];
        out.push(...rows(json && JSON.parse(json).props?.upcomingEvents, "mlh upcomingEvents"));
      } catch (e) {
        if (s !== season && e instanceof HttpError && e.status === 404) break; // next season not published yet
        throw e;
      }
    }
    return out;
  },

  parse(row) {
    if (/cancel/i.test(row.status ?? "")) return null;
    return {
      url: row.websiteUrl || new URL(row.url ?? `/events/${row.slug}`, "https://www.mlh.com").href,
      title: row.name,
      poster: row.backgroundUrl || row.logoUrl,
      mode: MODES[row.formatType] ?? null,
      city: row.venueAddress?.city,
      state: row.venueAddress?.state,
      country: row.venueAddress?.country,
      startsAt: when(row.startsAt, false),
      endsAt: when(row.endsAt, true),
    };
  },
} satisfies Source;
