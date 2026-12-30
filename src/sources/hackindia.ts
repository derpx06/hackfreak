import { toIso } from "../lib/dates.ts";
import { streamed, type Source } from "../lib/source.ts";

export default {
  async list({ http }) {
    const html = await http.text("https://hackindia.xyz/hackathons");
    // each card is a link followed by its event
    const cards = html.split(/(?=\\"href\\":\\"\/20\d\d\/)/).slice(1).filter((c) => c.includes('\\"event\\":{'));
    if (!cards.length) throw new Error("unexpected response: no hackathons on hackindia");
    return cards.map((c) => ({
      path: /^\\"href\\":\\"(\/20\d\d\/[\w-]+)/.exec(c)?.[1],
      ...streamed(`self.__next_f.push([1,"${c.slice(0, c.lastIndexOf("}") + 1).split('"])</script>')[0]}"])`, '"event":{"id"'),
    }));
  },
  parse(row) {
    if (!row.path) throw new Error("no address");
    if (row.event_type !== "hackathon" || row.is_cancelled || row.is_draft || row.status === "registration_closed") return null;
    const fee = Number.parseFloat(row.registration_fee);
    return {
      url: `https://hackindia.xyz${row.path}`,
      title: row.title,
      organiser: "HackIndia",
      poster: row.banner_url || row.image_url,
      mode: row.is_online === true ? "online" : row.is_online === false ? "in-person" : null,
      venue: row.is_online ? null : row.location,
      country: row.is_online ? null : "India",
      startsAt: toIso(row.start_date),
      endsAt: toIso(row.end_date),
      registrationDeadline: toIso(row.registration_end_date),
      isFree: Number.isNaN(fee) ? null : fee === 0,
      teamMin: row.team_size_min,
      teamMax: row.team_size_max,
      prize: row.prize_pool ? String(row.prize_pool) : null,
      details: { about: row.description, themes: row.tracks, participants: row.current_participants },
    };
  },
} satisfies Source;
