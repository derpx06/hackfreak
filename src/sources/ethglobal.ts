import { rows, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

/** The `"events":[...]` array inside the page's streamed Next.js data. */
export function eventsIn(html: string): any[] {
  const data = [...html.matchAll(/self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)/g)].map((m) => JSON.parse(m[1]!) as string).join("");
  const start = data.indexOf('"events":[{');
  if (start < 0) throw new Error("unexpected response: no events in the ethglobal page data");
  const from = start + '"events":'.length;
  for (let i = from, depth = 0, inString = false; i < data.length; i++) {
    const c = data[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "[" || c === "{") depth++;
    else if ((c === "]" || c === "}") && --depth === 0) return rows(JSON.parse(data.slice(from, i + 1)), "ethglobal events");
  }
  throw new Error("unexpected response: ethglobal event list is cut off");
}

const when = (v: unknown) => toIso(typeof v === "string" ? v.replace(/^\$D/, "") : v, { zone: "utc" });

export default {
  async list({ http }) {
    return eventsIn(await http.text("https://ethglobal.com/events"));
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
