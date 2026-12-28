import { rows, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

const API = "https://json.commudle.com/api/v2/hackathons/public/all_hackathons?when=future&limit=20";
const MODES: Record<string, "online" | "in-person" | "hybrid"> = { online: "online", offline: "in-person", hybrid: "hybrid" };

export default {
  async list({ http }) {
    const out: any[] = [];
    let after = "";
    for (let page = 0; page < 20; page++) {
      const data = (await http.json(API + (after && `&after=${encodeURIComponent(after)}`)))?.data;
      out.push(...rows(data?.page, "commudle data.page").map((x) => x.data));
      if (!data.page_info?.has_next_page) break;
      after = data.page_info.end_cursor;
    }
    return out;
  },
  parse(row) {
    if (/cancel|closed|draft/i.test(row.status ?? "")) return null;
    const inr = Number(row.total_prize_amount?.INR);
    return {
      url: `https://www.commudle.com/communities/${row.community.slug}/hackathons/${row.slug}`,
      title: row.name,
      organiser: row.community.name,
      poster: row.banner_image?.url,
      mode: MODES[row.hackathon_location_type] ?? null,
      venue: typeof row.hackathon_location === "string" ? row.hackathon_location : row.hackathon_location?.name,
      startsAt: toIso(row.start_date, { zone: "utc" }),
      endsAt: toIso(row.end_date, { zone: "utc" }),
      teamMin: row.min_number_of_teammates,
      teamMax: row.max_number_of_teammates,
      prize: inr > 0 ? `₹${inr.toLocaleString("en-IN")}` : null,
      details: { about: row.description },
    };
  },
} satisfies Source;
