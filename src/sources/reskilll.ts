import { fromLdEvent, jsonLd, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

export default {
  async list({ http }) {
    const events = jsonLd(await http.text("https://reskilll.com/allhacks")).filter((o) => o["@type"] === "Event");
    if (!events.length) throw new Error("unexpected response: no events in the reskilll page data");
    return events;
  },
  parse(e) {
    if (/cancel|postponed/i.test(e.eventStatus ?? "")) return null;
    return {
      ...fromLdEvent(e),
      url: e.url,
      title: e.name,
      startsAt: toIso(e.startDate),
      endsAt: toIso(e.endDate, { endOfDay: true }),
    };
  },
} satisfies Source;
