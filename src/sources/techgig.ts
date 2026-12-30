import { Blocked } from "../lib/http.ts";
import { toIso } from "../lib/dates.ts";
import { rows, streamed, type Source } from "../lib/source.ts";

const pageOf = (slug: string) => `https://techgig.com/hackathons/${slug}`;

export default {
  async list({ http }) {
    const html = await http.text("https://techgig.com/hackathons");
    const slugs = [...new Set([...html.matchAll(/href="\/hackathons\/([\w-]+)"/g)].map((m) => m[1]!))];
    if (!slugs.length) throw new Error("unexpected response: no hackathons on techgig");
    return rows(slugs, "techgig hackathons");
  },

  async parse(slug, { http, previous }) {
    const url = pageOf(slug);
    let c: any;
    try {
      c = streamed(await http.text(url), '"challenge":{"id"');
    } catch (e) {
      if (e instanceof Blocked) throw e;
      const before = previous.get(url);
      if (before) return before;
      throw e;
    }
    if (c.type_label !== "Hackathon" || !["live", "upcoming"].includes(c.lifecycle_status)) return null;
    const amount = Number(c.total_prize_amount);
    return {
      url,
      title: c.title,
      organiser: c.client_company_name,
      poster: c.card_image_url || c.hero_banner_image_url,
      startsAt: toIso(c.start_at),
      endsAt: toIso(c.end_at),
      registrationDeadline: toIso(c.registration_end_at),
      prize: amount > 0 ? `${c.currency === "INR" ? "₹" : `${c.currency} `}${amount.toLocaleString("en-IN")}` : null,
      // never created_by: that is a person
      // its short description is a note to the examiners
      details: {
        themes: c.skills,
        schedule: (c.rounds ?? []).map((r: any) => ({ name: r.title, start: toIso(r.start_at), end: toIso(r.end_at) })),
        participants: c.registration_count,
      },
    };
  },
} satisfies Source;
