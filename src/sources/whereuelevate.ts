import { rows, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";

// Times carry no zone. They are UTC: most deadlines read 18:29, which is 23:59 in India.
const utc = (v: unknown) => toIso(v, { zone: "utc" });
const API = "https://api.whereuelevate.com/internity/api/v1/drills/search?drillCategory=HACKATHON&drillId=all&limit=30&mode=all&order=DESC&status=all&type=all&isActive=true&hideFromUserListing=false";

export default {
  async list({ http }) {
    const out: any[] = [];
    for (let page = 0; page < 30; page++) {
      // despite the name, `offset` is a page number
      const data = rows((await http.json(`${API}&offset=${page}`))?.data, "whereuelevate data");
      out.push(...data);
      if (data.length < 30) break;
    }
    return out;
  },
  parse(row) {
    if (/case[- ]?study/i.test(`${row.drillName} ${row.drillCustUrl}`)) return null;
    const image = String(row.drillCoverImgUrl ?? "");
    return {
      url: `https://whereuelevate.com/drills/${encodeURIComponent(row.drillCustUrl)}`,
      title: row.drillName,
      poster: image.startsWith("http") ? image : null,
      venue: row.drillLocation,
      startsAt: utc(row.drillStartDt),
      endsAt: utc(row.drillEndDt),
      registrationDeadline: utc(row.drillRegistrationEndDt),
      prize: /\d/.test(row.totalPrizeValue ?? "") ? String(row.totalPrizeValue) : null,
    };
  },
} satisfies Source;
