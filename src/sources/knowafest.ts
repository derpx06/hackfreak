import { Blocked } from "../lib/http.ts";
import { toIso } from "../lib/dates.ts";
import { fromLdEvent, jsonLd, type Source } from "../lib/source.ts";
import { cleanUrl } from "../pipeline/normalise.ts";

/** College fests, mostly in the south of India. */
export default {
  async list({ http }) {
    const html = await http.text("https://www.knowafest.com/categories/hackathons");
    const pages = [...new Set([...html.matchAll(/href="(https:\/\/www\.knowafest\.com\/event\/[a-z0-9-]+)"/g)].map((m) => m[1]!))];
    if (!pages.length) throw new Error("unexpected response: no events on knowafest");
    return pages;
  },

  async parse(page, { http, previous }) {
    let event: any;
    try {
      event = jsonLd(await http.text(page)).find((o) => o["@type"] === "Event");
    } catch (e) {
      if (e instanceof Blocked) throw e;
      const before = [...previous.values()].find((l) => l.rev === page);
      if (before) return before;
      throw e;
    }
    if (!event?.name) throw new Error(`no event data on ${page}`);
    // the category also holds culture fests
    if (!/hack|\b\w+-?a?-?thon\b/i.test(`${event.name} ${event.description ?? ""}`)) return null;
    if (/cancel|postpone/i.test(event.eventStatus ?? "")) return null;
    const offer = [event.offers].flat()[0];
    const price = Number.parseFloat(offer?.price);
    return {
      ...fromLdEvent(event),
      // the college's own form when there is one
      url: cleanUrl(offer?.url) ?? page,
      title: event.name,
      startsAt: toIso(event.startDate),
      endsAt: toIso(event.endDate, { endOfDay: true }),
      isFree: Number.isNaN(price) ? null : price === 0,
      details: { about: event.description },
      rev: page,
    };
  },
} satisfies Source;
