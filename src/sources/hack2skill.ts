import { rows, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

const MODES = { VIRTUAL: "online", HYBRID: "hybrid", IN_PERSON: "in-person" } as const;

export default {
  async list({ http }) {
    const data = (await http.json("https://hack2skill.com/api/v1/innovator/public/event/list?page=1"))?.data;
    return [...rows(data?.flagshipEvents, "flagshipEvents"), ...rows(data?.communityEvents, "communityEvents")];
  },

  parse(row) {
    if (row.status !== "APPROVED" || /boot\s?camp|workshop|webinar|meet-?up/i.test(row.title ?? "")) return null;
    // the list keeps old events: without a closing date we cannot tell that one is still open
    if (!row.registrationEnd) return null;
    const tags = row.tags ?? {};
    const team = tags.teamSize?.isHidden ? {} : (tags.teamSize ?? {});
    const url = new URL(row.customEventUrl || `https://hack2skill.com/event/${row.eventUrl}`);
    if (url.hostname.endsWith("hack2skill.com")) url.search = "";
    return {
      url: url.href,
      title: row.title,
      poster: row.thumbnail,
      mode: MODES[tags.mode?.value as keyof typeof MODES] ?? null,
      registrationDeadline: toIso(row.registrationEnd, { zone: "utc" }),
      isFree: tags.ticket?.value === "FREE" ? true : tags.ticket?.value === "PAID" ? false : null,
      teamMin: team.min,
      teamMax: team.max,
    };
  },
} satisfies Source;
