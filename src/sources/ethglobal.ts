import { rows, streamed, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

const when = (v: unknown) => toIso(typeof v === "string" ? v.replace(/^\$D/, "") : v, { zone: "utc" });

export default {
  async list({ http }) {
    return rows(streamed(await http.text("https://ethglobal.com/events"), '"events":[{'), "ethglobal events");
  },
  parse(row) {
    if (row.type !== "hackathon" || row.status === "finished") return null;
    return {
      // the bare /events/{slug} address answers with a server error for upcoming events
      url: `https://ethglobal.com/events/${row.slug}/home`,
      title: row.name,
      organiser: "ETHGlobal",
      poster: row.style?.global?.meta?.ogImage,
      mode: row.medium === "physical" ? "in-person" : row.medium === "online" ? "online" : row.medium === "hybrid" ? "hybrid" : null,
      city: row.city?.name,
      country: row.city?.country?.name,
      startsAt: when(row.startTime),
      endsAt: when(row.endTime),
      registrationDeadline: when(row.signupDeadline),
    };
  },
} satisfies Source;
