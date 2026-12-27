import { rows, type Source } from "../lib/source.ts";
import { dayOnly } from "../lib/dates.ts";

export default {
  async list({ http }) {
    return rows(await http.json("https://hackathons.hackclub.com/api/events/upcoming"), "hackclub events");
  },
  parse(row) {
    return {
      url: row.website,
      title: row.name,
      poster: row.banner || row.logo,
      mode: row.hybrid ? "hybrid" : row.virtual ? "online" : "in-person",
      city: row.city,
      state: row.state,
      country: row.country,
      lat: row.latitude,
      lng: row.longitude,
      startsAt: dayOnly(row.start), // dates are reliable, times are not
      endsAt: dayOnly(row.end, true),
      audience: "High school",
    };
  },
} satisfies Source;
