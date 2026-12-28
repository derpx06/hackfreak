import { bool, rows, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

// The feed carries organiser phone numbers and emails. Only the fields named below are ever read.
function mode(status: string, venue: string) {
  if (/hybrid/i.test(venue) || status === "HYBRID") return "hybrid";
  if (status === "OFFLINE") return "in-person";
  // "ONLINE" next to a named building contradicts itself, so we do not say
  if (status === "ONLINE" && /^\s*($|online|virtual|remote|https?:)/i.test(venue)) return "online";
  return null;
}

export default {
  async list({ http }) {
    return rows(await http.json("https://devnovate.co/api/v1/events"), "devnovate events");
  },
  parse(row) {
    if (row.approvalStatus !== "approved" || row.eventType !== "hackathon") return null;
    const venue = String(row.location ?? "");
    const team = /^\s*(\d+)\s*(?:-\s*(\d+))?/.exec(row.teamSize ?? "");
    const paid = bool(row.paid);
    return {
      url: `https://devnovate.co/event/${encodeURIComponent(row.eventName)}`,
      title: row.name,
      organiser: row.organizationName,
      // no poster: devnovate.co sends Cross-Origin-Resource-Policy: same-origin, so other sites may not show its images
      mode: mode(row.status, venue),
      venue,
      startsAt: toIso(row.startDate),
      endsAt: toIso(row.endDate, { endOfDay: true }),
      registrationDeadline: toIso(row.registrationDeadline, { endOfDay: true }),
      isFree: paid === null ? null : !paid,
      teamMin: team ? Number(team[1]) : null,
      teamMax: team ? Number(team[2] ?? team[1]) : null,
      prize: /\d/.test(row.prizePool ?? "") ? row.prizePool : null,
      details: {
        about: row.subtitle,
        themes: row.theme ?? [],
        participants: row.numberOfRegistrations,
        prizes: (row.prizes ?? []).filter((p: any) => /\d/.test(p?.amount ?? "")).map((p: any) => `${p.place}: ${p.amount}`),
      },
    };
  },
} satisfies Source;
