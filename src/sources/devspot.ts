import { toIso } from "../lib/dates.ts";
import { rows, streamed, type Source } from "../lib/source.ts";

const time = (v: unknown) => toIso(typeof v === "string" ? v.replace(/(\.\d{3})\d*/, "$1") : v, { zone: "utc" });

export default {
  async list({ http }) {
    return rows(streamed(await http.text("https://devspot.app/hackathons"), '"initialHackathons":[{'), "devspot hackathons");
  },
  parse(row) {
    return {
      url: `https://devspot.app/hackathons/${row.id}`,
      title: row.name,
      organiser: row.organizer?.name,
      poster: row.banner_url || row.avatar_url,
      mode: row.type === "virtual" ? "online" : row.type === "physical" ? "in-person" : row.type === "hybrid" ? "hybrid" : null,
      venue: row.location,
      startsAt: time(row.start_date),
      endsAt: time(row.end_date),
      registrationDeadline: time(row.deadline_to_join),
      teamMax: row.team_limit,
      // never communication_link or participants: those are people
      details: { about: row.description, themes: (row.technologies ?? []).map((t: unknown) => String(t).replace(/-/g, " ")), participants: row.number_of_participants },
    };
  },
} satisfies Source;
