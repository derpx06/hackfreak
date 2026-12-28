import { bool, rows, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

export default {
  async list({ http }) {
    const out: any[] = [];
    for (let page = 1, last = 1; page <= last && page <= 30; page++) {
      const body = await http.json(`https://api.devfolio.co/api/hackathons?filter=application_open&page=${page}`);
      out.push(...rows(body?.result, "devfolio result"));
      last = body.pages ?? 1;
    }
    return out;
  },

  parse(row) {
    if (row.private) return null;
    const s = row.hackathon_setting ?? {};
    const paid = bool(s.paid);
    return {
      url: s.external_apply_url || `https://${s.subdomain ?? row.slug}.devfolio.co`,
      title: row.name,
      organiser: row.hackathon_brand?.name,
      poster: row.cover_img,
      mode: s.is_hybrid ? "hybrid" : row.is_online === true ? "online" : row.is_online === false ? "in-person" : null,
      venue: row.location,
      city: row.city,
      state: row.state,
      country: row.country,
      startsAt: toIso(row.starts_at, { zone: "utc" }),
      endsAt: toIso(row.ends_at, { zone: "utc" }),
      registrationDeadline: toIso(s.reg_ends_at, { zone: "utc" }),
      isFree: paid === null ? null : !paid,
      teamMin: row.team_min,
      teamMax: row.team_size,
      // never participants_details: those are people
      details: {
        about: row.desc,
        themes: (row.themes ?? []).map((t: any) => t?.name).filter((n: unknown) => n !== "No Restrictions"),
        participants: row.participants_count,
      },
    };
  },
} satisfies Source;
