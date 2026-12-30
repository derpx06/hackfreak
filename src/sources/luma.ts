import { HttpError } from "../lib/http.ts";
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
  ["Bangkok", "Thailand", "discplace-1bk5q2gBJbv7Ngw"],
  ["Kuala Lumpur", "Malaysia", "discplace-O15L1VZiYe0GYGm"],
  ["Ho Chi Minh City", "Vietnam", "discplace-3ixpMOGpQaA4dWG"],
  ["Hong Kong", "Hong Kong", "discplace-z9B5Guglh2WINA1"],
  ["Jakarta", "Indonesia", "discplace-D0vMN5ttALav9XP"],
  ["Taipei", "Taiwan", "discplace-fi7MDZq99wfKWfa"],
  ["Manila", "Philippines", "discplace-XeAvnK62YmCW54R"],
  ["Tel Aviv-Yafo", "Israel", "discplace-fHkSoyCyugTZSbr"],
  ["Seoul", "South Korea", "discplace-eQieweHXBFCWbCj"],
  ["Istanbul", "Turkey", "discplace-0vKyo1D6kdT4ml6"],
  ["Nairobi", "Kenya", "discplace-YSx1DPerjjIyq7M"],
  ["Osaka", "Japan", "discplace-jiWYrxy3DvINpjv"],
  ["Warsaw", "Poland", "discplace-PTcuEQVHuySJe8N"],
  ["Helsinki", "Finland", "discplace-gEii5B2Ju5KKRNH"],
  ["Tokyo", "Japan", "discplace-9H7asQEvWiv6DA9"],
  ["Budapest", "Hungary", "discplace-zS3rBqHSdNGTSZB"],
  ["Vienna", "Austria", "discplace-3YgdIjqj7Pveid3"],
  ["Stockholm", "Sweden", "discplace-e7EG0Ef6S2aQnvN"],
  ["Prague", "Czechia", "discplace-6xx9LRci5NFgdJ5"],
  ["Rome", "Italy", "discplace-CLGg2G8Q96daz0w"],
  ["Copenhagen", "Denmark", "discplace-CmmHAjPdBSsqmJf"],
  ["Munich", "Germany", "discplace-P00kEGGGHNLEYGe"],
  ["Hamburg", "Germany", "discplace-xZzD6rDcDK12oi7"],
  ["Oslo", "Norway", "discplace-Q5DXX8la0vuCuz2"],
  ["Milan", "Italy", "discplace-9AyCYUvGH7xiqhh"],
  ["Frankfurt", "Germany", "discplace-9fJOlBTzIKNMSda"],
  ["Zurich", "Switzerland", "discplace-tSRc3NkTycobe0w"],
  ["Lausanne", "Switzerland", "discplace-SmrXTBH5rgPvd1h"],
  ["Geneva", "Switzerland", "discplace-RnVxN1SH4HYTeqF"],
  ["Amsterdam", "Netherlands", "discplace-FC4SDMUVXiFtMOr"],
  ["Brussels", "Belgium", "discplace-CMxOe3Mv06uUk7l"],
  ["Paris", "France", "discplace-NdLrh1xJfeotJZC"],
  ["Barcelona", "Spain", "discplace-WcS4REeayDPXV4n"],
  ["Dublin", "Ireland", "discplace-ffI8KmAB4gC5LMC"],
  ["Madrid", "Spain", "discplace-03jiEcS4mvwJuDa"],
  ["Lagos", "Nigeria", "discplace-ARF3ZNcu47bs56x"],
  ["Lisbon", "Portugal", "discplace-mgGFFo5EDdyekyE"],
  ["Cape Town", "South Africa", "discplace-YBoSEMjeIijj03X"],
  ["Melbourne", "Australia", "discplace-DlA8FnyHTxhIkN2"],
  ["Brisbane", "Australia", "discplace-SQBjjDiskwFZwtG"],
  ["Sydney", "Australia", "discplace-TPdKGPI56hGfOdi"],
  ["Edmonton", "Canada", "discplace-Boo0oZU0eJQMr24"],
  ["Vancouver", "Canada", "discplace-4fa7ldlAkBTTivm"],
  ["Auckland", "New Zealand", "discplace-NvBaYaVTkHmsPVy"],
  ["Calgary", "Canada", "discplace-7AxSBoZHQy3igIZ"],
  ["Seattle", "United States", "discplace-FQ4E58PeBMHGTKK"],
  ["Montréal", "Canada", "discplace-CXKKcJmNkbj6ikW"],
  ["Honolulu", "United States", "discplace-Ce0yAAavKebPHcB"],
  ["Portland", "United States", "discplace-HthnjGVBzGh90sQ"],
  ["Boston", "United States", "discplace-VWeZ1zUvnawYHMj"],
  ["Toronto", "Canada", "discplace-Cx3JMS6vXKAbhV5"],
  ["Waterloo", "Canada", "discplace-idpnif8MiNuyYI7"],
  ["Minneapolis", "United States", "discplace-IHi0OqR5c6t4Hb3"],
  ["Philadelphia", "United States", "discplace-VGLZZfVwOKRD1Yd"],
  ["Detroit", "United States", "discplace-nkE8zpyEW5OBLlE"],
  ["Pittsburgh", "United States", "discplace-Dt211oc2OdbLhnS"],
  ["Chicago", "United States", "discplace-NdGm35qFD0vaXNF"],
  ["Washington, DC", "United States", "discplace-AANPgOymN6bqFn8"],
  ["Salt Lake City", "United States", "discplace-gxZJbB572Ls8RRu"],
  ["Sacramento", "United States", "discplace-3ewzk9TI8gm2QCC"],
  ["Cincinnati", "United States", "discplace-WdZuTYoQlHeu403"],
  ["Denver", "United States", "discplace-I94ZmQKKyVnCQKv"],
  ["Raleigh", "United States", "discplace-gpqryTpxaqtM41R"],
  ["Las Vegas", "United States", "discplace-RF9Yq9JDUxmcpTr"],
  ["Los Angeles", "United States", "discplace-OgfEAh5KgfMzise"],
  ["Atlanta", "United States", "discplace-C6hWuH5suHJIUqC"],
  ["San Diego", "United States", "discplace-MNBATdzid940kqJ"],
  ["Phoenix", "United States", "discplace-Vk9M1gTb4AMVXuD"],
  ["Dallas", "United States", "discplace-Ez9iuaZfs6AZDls"],
  ["Rio de Janeiro", "Brazil", "discplace-EWglyhh4fsHKo2F"],
  ["Austin", "United States", "discplace-0tPy8KGz3xMycnt"],
  ["Houston", "United States", "discplace-aQeJaEtqg3shHZ1"],
  ["Miami", "United States", "discplace-fSrrRYurTwydAGK"],
  ["São Paulo", "Brazil", "discplace-AQZnCu9wl4LmOIp"],
  ["Mexico City", "Mexico", "discplace-ntiNB0E437TyRqt"],
  ["Buenos Aires", "Argentina", "discplace-wX2J5xGwAJpznew"],
  ["Medellín", "Colombia", "discplace-K11Mq0Pw6sbManZ"],
  ["Bogotá", "Colombia", "discplace-Rac9aE9RdKypLVS"],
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
      const calendar = await http.text(`https://api.lu.ma/ics/get?entity=discover&id=${id}`).catch((e) => {
        if (e instanceof HttpError && e.status === 404) return null; // a city Luma has dropped
        throw e;
      });
      if (calendar === null) continue;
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
