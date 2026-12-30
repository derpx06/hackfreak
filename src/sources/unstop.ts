import { createHash } from "node:crypto";
import { Blocked } from "../lib/http.ts";
import { rows, type Source } from "../lib/source.ts";
import { toIso } from "../lib/dates.ts";
import { cleanUrl } from "../pipeline/normalise.ts";

const API = "https://unstop.com/api/public";
const MODES = { online: "online", offline: "in-person", hybrid: "hybrid" } as const;
const OFFLINE = /\boffline\b|on[- ]campus|in[- ]person|on[- ]site/i;

const prizeLines = (prizes: any) =>
  [prizes].flat().flatMap((p) => {
    const amount = p?.cash > 0 ? `${p.currencyCode === "INR" ? "₹" : `${p.currencyCode ?? ""} `}${Number(p.cash).toLocaleString("en-IN")}` : "";
    return p?.rank && amount ? [`${p.rank}: ${amount}`] : p?.rank ? [p.rank] : [];
  });

// Unstop files robo races, pitch contests and lab tests under "hackathons". A real one says so somewhere.
const NAMED_ONE = /hack-?a?-?thon|\bhack\b|(?:build|idea|make|code|design)-?a?-?thon\b/i; // for lists that hold everything
const BUILD_EVENT = /hack|athon\b|-thon\b|ideathon|game[- ]?jam|build[- ]?(sprint|off|challenge)/i;

function prize(prizes: any): string | null {
  const cash = [prizes].flat().filter((p) => p?.currencyCode === "INR" && p.cash > 0);
  const total = cash.reduce((sum, p) => sum + Number(p.cash), 0);
  return total ? `₹${total.toLocaleString("en-IN")} in listed cash prizes` : null;
}

export default {
  async list({ http }) {
    const all = async (path: string, kind: string) => {
      const out: any[] = [];
      for (let page = 1, last = 1; page <= last && page <= 20; page++) {
        const data = (await http.json(`${API}/opportunity/${path}?opportunity=${kind}&oppstatus=open&per_page=100&page=${page}`))?.data;
        out.push(...rows(data?.data, "unstop data.data"));
        last = data.last_page ?? 1;
      }
      return out;
    };
    const both = async (kind: string) => {
      try {
        return await all("search-new", kind);
      } catch (e) {
        if (e instanceof Blocked) throw e;
        return all("search-result", kind);
      }
    };
    // some organisers file their hackathon under competitions
    const elsewhere = (await both("competitions")).filter((r) => NAMED_ONE.test(String(r.title)));
    return [...(await both("hackathons")), ...elsewhere];
  },

  async parse(row, { http, previous }) {
    const url = cleanUrl(row.seo_url) ?? `https://unstop.com/${row.public_url}`;
    const address = row.address_with_country_logo ?? {};
    const reg = row.regnRequirements ?? {};
    let mode: "online" | "in-person" | "hybrid" | null = MODES[row.region as keyof typeof MODES] ?? null;
    // The list's start_date and end_date are when the listing opens and closes, not the event: only rounds say that.
    let startsAt: string | null = null;
    let endsAt: string | null = null;
    let schedule: { name: unknown; start: string | null; end: string | null }[] = [];
    // "3": what is read from a competition changed, so cached ones are fetched again
    let rev: string | null = createHash("sha1").update(JSON.stringify(["3", row.updated_at, row.end_date, row.region, reg.end_regn_dt])).digest("hex").slice(0, 12);

    const before = previous.get(url);
    if (before && before.rev === rev) {
      ({ mode, startsAt, endsAt } = before);
      schedule = before.details?.schedule ?? [];
    }
    else {
      try {
        const competition = (await http.json(`${API}/competition/${row.id}`))?.data?.competition;
        const details = (competition?.rounds ?? []).map((r: any) => r.details?.[0]).filter(Boolean);
        const words = [row.title, competition?.details, ...details.flatMap((d: any) => [d.title, d.display_text])].join(" ");
        if (!BUILD_EVENT.test(words)) return null;
        const onSite = details.filter((d: any) => OFFLINE.test(`${d.title} ${d.display_text}`));
        if (mode === "online" && onSite.length) mode = "hybrid";
        const dates = (list: any[], key: string) => list.map((d) => toIso(d[key])).filter((d) => d !== null).sort();
        startsAt = dates(onSite.length ? onSite : details, "start_date")[0] ?? null;
        endsAt = dates(details, "end_date").at(-1) ?? null;
        schedule = details.map((d: any) => ({ name: d.title, start: toIso(d.start_date), end: toIso(d.end_date) }));
      } catch (e) {
        if (e instanceof Blocked) throw e;
        // keep what we knew; a new listing is only taken if its name alone shows it is a hackathon
        schedule = before?.details?.schedule ?? [];
        if (before) ({ mode, startsAt, endsAt } = before);
        else if (!BUILD_EVENT.test(String(row.title))) return null;
        rev = null; // try again next run
      }
    }

    return {
      url,
      title: row.title,
      organiser: row.organisation?.name,
      poster: row.logoUrl2,
      mode,
      venue: address.address,
      city: address.city,
      state: address.state,
      country: address.country?.name,
      lat: address.lat == null ? null : Number(address.lat),
      lng: address.lng == null ? null : Number(address.lng),
      startsAt,
      endsAt,
      registrationDeadline: toIso(reg.end_regn_dt),
      isFree: typeof row.isPaid === "boolean" ? !row.isPaid : null,
      teamMin: reg.min_team_size,
      teamMax: reg.max_team_size,
      prize: prize(row.prizes ?? []),
      rev,
      details: {
        about: row.details,
        prizes: prizeLines(row.prizes ?? []),
        eligibility: (row.filters ?? []).filter((f: any) => f?.type === "eligible" && f.name !== "All").map((f: any) => f.name),
        participants: row.registerCount,
        schedule,
      },
    };
  },
} satisfies Source;
