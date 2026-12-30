import type { Source } from "../lib/source.ts";

/**
 * DoraHacks' own public feed (https://dorahacks.io/hackathon/feed.xml), which asks for a visit every 6 hours at most.
 * It holds only the newest 24, so one that slides off the end is kept as it was until it closes.
 */
const FEED = "https://dorahacks.io/hackathon/feed.xml";

const decode = (s: string) => s.replace(/&(lt|gt|quot|apos|amp);/g, (_, n: string) => ({ lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" })[n]!);
const text = (item: string, tag: string) => {
  const m = new RegExp(`<${tag}(?: [^>]*)?>\\s*(?:<!\\[CDATA\\[([\\s\\S]*?)\\]\\]>|([^<]*))\\s*</${tag}>`).exec(item);
  return m ? (m[1] ?? decode(m[2]!)) : null;
};
const attr = (item: string, tag: string, name: string) => {
  const m = new RegExp(`<${tag}\\s[^>]*?\\b${name}="([^"]*)"`).exec(item);
  return m ? decode(m[1]!) : null;
};
const seconds = (v: string | null) => (v && /^\d{9,11}$/.test(v) ? new Date(+v * 1000).toISOString() : null);

export default {
  async list({ http, previous }) {
    const feed = await http.text(FEED);
    const items = feed.match(/<item>[\s\S]*?<\/item>/g) ?? [];
    if (!items.length || !feed.includes("<dh:timeline")) throw new Error("unexpected response: no hackathons in the dorahacks feed");
    const here = new Set(items.map((i) => text(i, "link")));
    return [...items, ...[...previous.values()].filter((l) => !here.has(l.url))];
  },

  parse(row) {
    if (typeof row !== "string") return row; // from an earlier visit
    const title = text(row, "title") ?? "";
    if (/bounty|grant/i.test(title) && !/hack/i.test(title)) return null;
    const url = text(row, "link");
    if (!url) throw new Error("no link");
    const real = attr(row, "dh:location", "form") === "IRL";
    // "To be announced", "disclosed to approved attendees": not a place
    const place = [attr(row, "dh:location", "name"), attr(row, "dh:location", "address")].filter((p) => p && !/announced|disclosed|approved|\btb[ad]\b/i.test(p));
    const amount = Number(attr(row, "dh:prize", "amount"));
    const token = attr(row, "dh:prize", "token");
    return {
      url,
      title,
      organiser: text(row, "dh:organizer"),
      poster: attr(row, "enclosure", "url"),
      mode: real ? "in-person" : attr(row, "dh:location", "form") === "Virtual" ? "online" : null,
      venue: real ? place.map((p) => p!.trim()).join(", ") : null,
      // `start` opens sign-ups and `preRegister` starts the hacking, when both are given
      startsAt: seconds(attr(row, "dh:timeline", "preRegister")) ?? seconds(attr(row, "dh:timeline", "start")),
      endsAt: seconds(attr(row, "dh:timeline", "end")),
      prize: amount > 0 ? (token === "USD" ? `$${amount.toLocaleString("en-US")}` : `${amount.toLocaleString("en-US")} ${token ?? ""}`) : null,
      details: { about: text(row, "content:encoded")?.replace(/^<h2>Details<\/h2>/, ""), themes: [...row.matchAll(/<dh:tag>([^<]*)<\/dh:tag>/g)].map((m) => decode(m[1]!)) },
    };
  },
} satisfies Source;
