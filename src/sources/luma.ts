import { rows, type Source } from "../lib/source.ts";

/**
 * Luma's own calendar subscriptions, one per city (help.luma.com/p/ical-syncing), which ask for a visit every 12 hours.
 * They hold every kind of event, so only those named a hackathon are taken. The host is a person: never stored.
 */
const CITIES: [name: string, country: string, id: string][] = [
  ["Bengaluru", "India", "discplace-G0tGUVYwl7T17Sb"],
  ["Mumbai", "India", "discplace-Q5hkYsjZs1ZDJcU"],
  ["New Delhi", "India", "discplace-CzipmKodUYN2Dfx"],
  ["Singapore", "Singapore", "discplace-mUbtdfNjfWaLQ72"],
  ["Dubai", "United Arab Emirates", "discplace-d3kg1aLIJ5ROF6S"],
  ["London", "United Kingdom", "discplace-QCcNk3HXowOR97j"],
  ["Berlin", "Germany", "discplace-gCfX0s3E9Hgo3rG"],
  ["New York", "United States", "discplace-Izx1rQVSh8njYpP"],
  ["San Francisco", "United States", "discplace-BDj7GNbGlsF7Cka"],
];

// not every "hack": hacker houses, "how hackers steal", tinkering nights
const HACKATHON = /hack-?a-?thon|\b(?:build|idea|design|data|code)-?a?thon\b|\bhack ?(?:day|fest|sprint|jam)\b|\bhacks? (?:\d|v\d|20\d\d)/i;
const AROUND_ONE = /workshop|meet-?up|webinar|info(?:rmation)? session|pre-?hack|kick-?off|mixer|demo (?:day|night)|after-?party|office hours|team formation/i;

const field = (event: string, name: string) => {
  const m = new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*)$`, "m").exec(event);
  return m ? m[1]!.trim().replace(/\\([nN,;\\])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c)) : null;
};
const when = (v: string | null) => {
  const m = /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(v ?? "");
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}.000Z` : null;
};

export default {
  async list({ http }) {
    const out: object[] = [];
    for (const [city, country, id] of CITIES) {
      const calendar = await http.text(`https://api.lu.ma/ics/get?entity=discover&id=${id}`);
      if (!calendar.startsWith("BEGIN:VCALENDAR")) throw new Error(`unexpected response: no luma calendar for ${city}`);
      const events = calendar.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1);
      out.push(...events.map((event) => ({ city, country, event })));
    }
    return rows(out, "luma events");
  },

  parse({ city, country, event }) {
    const title = field(event, "SUMMARY") ?? "";
    if (!HACKATHON.test(title) || AROUND_ONE.test(title) || field(event, "STATUS") === "CANCELLED") return null;
    const story = field(event, "DESCRIPTION") ?? "";
    const url = /https:\/\/(?:luma\.com|lu\.ma)\/[\w-]+/.exec(story)?.[0];
    if (!url) throw new Error(`no address for "${title}"`);
    const where = field(event, "LOCATION");
    const venue = where && !/^https?:/.test(where) ? where : null; // hidden until you are let in
    const [lat, lng] = venue ? (field(event, "GEO") ?? "").split(";") : [];
    return {
      url,
      title,
      mode: "in-person",
      venue,
      city,
      country,
      lat: lat ? Number(lat) : null,
      lng: lng ? Number(lng) : null,
      startsAt: when(field(event, "DTSTART")),
      endsAt: when(field(event, "DTEND")),
      details: { about: story.replace(/^[\s\S]*?\n\nAddress:\n[\s\S]*?\n\n|^Get up-to-date[^\n]*\n+/, "").replace(/\n+Hosted by [\s\S]*$/, "") },
    };
  },
} satisfies Source;
