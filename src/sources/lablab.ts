import { Blocked } from "../lib/http.ts";
import { fromLdEvent, jsonLd, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

export default {
  async list({ http }) {
    // lablab.ai now lists events that live on starfieldlabs.ai
    const items = jsonLd(await http.text("https://lablab.ai/event")).filter((o) => o["@type"] === "ListItem" && o.url);
    if (!items.length) throw new Error("unexpected response: no events listed on lablab.ai");
    return items;
  },
  async parse(item, { http, previous }) {
    let event: any;
    try {
      event = jsonLd(await http.text(item.url)).find((o) => o["@type"] === "Event");
    } catch (e) {
      if (e instanceof Blocked) throw e;
      const before = previous.get(item.url);
      if (before) return before;
      throw e;
    }
    if (!event) return null; // dates not announced yet
    return {
      ...fromLdEvent(event),
      url: item.url,
      title: event.name ?? item.name,
      startsAt: toIso(event.startDate),
      endsAt: toIso(event.endDate, { endOfDay: true }),
      details: { about: event.description },
    };
  },
} satisfies Source;
