import { dayOnly } from "../lib/dates.ts";
import type { Source } from "../lib/source.ts";

const DATE = /^\d{1,2} [A-Z][a-z]{2} 20\d\d$/;
const day = (v: string | undefined) => (v ? new Date(`${v} UTC`).toISOString().slice(0, 10) : null);

export default {
  async list({ http }) {
    const cards = (await http.text("https://angelhack.com/events/")).split(/(?=class="[^"]*\be-loop-item-\d)/).slice(1).filter((c) => c.includes("type-event"));
    if (!cards.length) throw new Error("unexpected response: no events on angelhack");
    return cards.map((card) => ({ card }));
  },
  parse({ card }) {
    const kind = /^class="([^"]*)"/.exec(card)?.[1] ?? "";
    if (!kind.includes("event-type-hackathon") || kind.includes("event-status-past")) return null;
    // the card reads: kind, title, start, end, mode, region
    const text = card.replace(/^[^>]*>/, "").replace(/<(script|style|svg)[\s\S]*?<\/\1>/g, "").replace(/<[^>]+>/g, "\n").split("\n").map((l: string) => l.trim()).filter(Boolean);
    const at = text.findIndex((l: string) => DATE.test(l));
    if (at < 1) throw new Error("no dates on an angelhack event");
    const mode = text.slice(at).find((l: string) => /^(Virtual|In-Person|Hybrid)$/i.test(l))?.toLowerCase();
    return {
      url: /href="(https:\/\/angelhack\.com\/event\/[^"]+)"/.exec(card)?.[1] ?? "",
      title: text[at - 1],
      organiser: "AngelHack",
      poster: /<img[^>]+src="(https:[^"]+)"/.exec(card)?.[1],
      mode: mode === "virtual" ? "online" : (mode ?? null),
      startsAt: dayOnly(day(text[at])),
      endsAt: dayOnly(day(DATE.test(text[at + 1] ?? "") ? text[at + 1] : text[at]), true),
    };
  },
} satisfies Source;
