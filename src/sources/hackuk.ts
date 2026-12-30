import { dayOnly } from "../lib/dates.ts";
import type { Source } from "../lib/source.ts";

const DATE = /(\d{1,2} [A-Z][a-z]{2,8} 20\d\d)(?: - (\d{1,2} [A-Z][a-z]{2,8} 20\d\d))?/;
const day = (v: string | undefined) => (v ? new Date(`${v} UTC`).toISOString().slice(0, 10) : null);

export default {
  async list({ http }) {
    const html = await http.text("https://hackuk.org/events");
    if (!html.includes("data-event-grid")) throw new Error("unexpected response: no events on hackuk.org");
    // only the upcoming grid: the ones after it are past
    const grid = html.split("data-event-grid")[1]!;
    return grid.split(/data-event-card/).slice(1).map((card) => ({ card }));
  },
  parse({ card }) {
    const text = card.replace(/<svg[\s\S]*?<\/svg>|<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, "\n").split("\n").map((l: string) => l.trim()).filter(Boolean);
    const dates = DATE.exec(text.join(" "));
    const at = text.findIndex((l: string) => DATE.test(l));
    const poster = /<img[^>]+src="(https:[^"]+)"/.exec(card)?.[1];
    return {
      url: /href="(https?:[^"]+)"/.exec(card)?.[1] ?? "",
      title: /<h4[^>]*>([\s\S]*?)<\/h4>/.exec(card)?.[1] ?? "",
      poster,
      mode: /Physical/.test(card) ? "in-person" : /Online|Digital|Virtual/.test(card) ? "online" : /Hybrid/.test(card) ? "hybrid" : null,
      venue: at >= 0 && text[at + 1] !== "Learn More" ? text[at + 1] : null,
      country: "United Kingdom",
      startsAt: dayOnly(day(dates?.[1])),
      endsAt: dayOnly(day(dates?.[2] ?? dates?.[1]), true),
    };
  },
} satisfies Source;
