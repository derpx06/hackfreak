import { rows, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

export default {
  async list({ http }) {
    return rows((await http.json("https://www.hackerearth.com/chrome-extension/events/"))?.response, "hackerearth response");
  },
  parse(row) {
    if (!String(row.url).includes("/hackathon/") || /\b(hiring|jobs?|recruitment|openings?|(developer|engineer(ing)?) specialist|specialist [–-])/i.test(row.title ?? "")) return null;
    return {
      url: row.url,
      title: row.title,
      poster: row.thumbnail,
      startsAt: toIso(row.start_utc_tz, { zone: "utc" }),
      endsAt: toIso(row.end_utc_tz, { zone: "utc" }),
    };
  },
} satisfies Source;
