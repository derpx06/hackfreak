import { expect, it } from "vitest";
import { alike, calendar, closes, daysLeft, isNew, km, place, lastMinute, moment, view, readQuery, dateHeading, runs } from "../site/src/lib/view.ts";
import { merge } from "../src/pipeline/merge.ts";
import { listing, NOW } from "./helpers.ts";

it("shows a midnight deadline as the evening before", () => {
  const midnight = "2026-12-30T18:30:00.000Z"; // 31 Dec 00:00 IST
  expect(moment(lastMinute(midnight))).toMatch(/30 Dec 2026, 11:59\s?pm IST/i);
  expect(daysLeft(lastMinute(midnight), NOW)).toBe(2);
  expect(lastMinute("2026-12-31T18:29:00.000Z")).toBe("2026-12-31T18:29:00.000Z");
  expect(closes(null, NOW)).toBe("Deadline not announced");
});

it("shows India and online by default and hides what has closed since the update", () => {
  const events = merge(
    [
      listing({ url: "https://a.org/1", title: "Pune Sprint", country: "India" }),
      listing({ url: "https://a.org/2", title: "Toronto Sprint", country: "Canada", mode: "in-person" }),
      listing({ url: "https://a.org/3", title: "Closed Sprint", registrationDeadline: "2026-12-27T00:00:00.000Z" }),
    ],
    [],
    NOW,
  ).events;
  const titles = (q: string) => view(events, readQuery(new URLSearchParams(q)), NOW).events.map((e) => e.title);
  expect(titles("")).toEqual(["Pune Sprint"]);
  expect(titles("world=1").sort()).toEqual(["Pune Sprint", "Toronto Sprint"]);
  expect(titles("q=punee")).toEqual(["Pune Sprint"]); // a typo still finds it
  // an empty answer knows whether the rest of the world has one
  const abroad = (q: string) => view(events, readQuery(new URLSearchParams(q)), NOW).abroad;
  expect([abroad("q=toronto"), abroad("q=nowhereatall"), abroad(""), abroad("q=toronto&world=1")]).toEqual([1, 0, 0, 0]);
});

it("does not say a city twice when the state has the same name", () => {
  const [goa] = merge([listing({ city: "Goa", state: "Goa", country: "India" })], [], NOW).events;
  expect(place(goa!)).toBe("Goa");
});

const make = (title: string, over: object = {}) => listing({ url: `https://a.org/${encodeURIComponent(title)}`, title, country: "India", mode: "in-person", ...over });
const events = merge(
  [
    make("Pune AI Sprint", { city: "Pune", lat: 18.52, lng: 73.86, isFree: true, teamMin: 1, teamMax: 4, prize: "₹10,000" }),
    make("Mumbai Web3 Night", { city: "Mumbai", lat: 19.076, lng: 72.877, isFree: false, teamMin: 2, teamMax: 4 }),
    make("Delhi Data Jam", { city: "Delhi", lat: 28.61, lng: 77.21, mode: "hybrid", startsAt: "2027-01-02T04:30:00.000Z" }),
    make("Remote Game Jam", { mode: "online", audience: "High school" }),
  ],
  [],
  NOW,
).events;
const ask = (query: string) => view(events, readQuery(new URLSearchParams(query)), NOW);
const names = (query: string) => ask(query).events.map((e) => e.title).sort();

it("combines filters: any value within one, all across them", () => {
  expect(names("city=Pune&city=Delhi")).toEqual(["Delhi Data Jam", "Pune AI Sprint"]);
  expect(names("city=Pune&city=Delhi&mode=hybrid")).toEqual(["Delhi Data Jam"]);
  expect(names("team=1")).toEqual(["Pune AI Sprint"]);
  expect(names("fee=paid")).toEqual(["Mumbai Web3 Night"]);
  expect(names("prize=1")).toEqual(["Pune AI Sprint"]);
  expect(names("open=1")).not.toContain("Remote Game Jam");
  expect(names("topic=web3&topic=games")).toEqual(["Mumbai Web3 Night", "Remote Game Jam"]);
  expect(names("starts=7")).toEqual(["Delhi Data Jam"]);
  expect(names("closes=3")).toEqual([]);
});

it("counts each option as if its own filter were not applied", () => {
  const { facets } = ask("city=Pune&fee=free");
  expect(facets.city.map((o) => [o.value, o.count, o.on])).toEqual([["Pune", 1, true]]);
  expect(ask("city=Pune").facets.city.map((o) => o.value).sort()).toEqual(["Delhi", "Mumbai", "Pune"]);
  expect(ask("city=Nowhere").facets.city.find((o) => o.value === "Nowhere")).toMatchObject({ count: 0, on: true });
});

it("measures from a position or a city, leaving online events out", () => {
  expect(km([18.52, 73.86], [19.076, 72.877])).toBeGreaterThan(110);
  expect(km([18.52, 73.86], [19.076, 72.877])).toBeLessThan(130);
  expect(names("near=18.52,73.86&within=25")).toEqual(["Pune AI Sprint"]);
  expect(ask("near=Pune&within=250").events.map((e) => e.title)).toEqual(["Pune AI Sprint", "Mumbai Web3 Night"]);
  for (const nonsense of ["near=999,999", "near=Atlantis", "near=1,2,3", "within=-5", "team=99", "sort=drop", "page=-2"]) expect(ask(nonsense).total).toBe(4);
});

it("calls only later arrivals new", () => {
  expect(events.some((e) => isNew(e, events, NOW))).toBe(false);
  const later = { ...events[0]!, firstSeenAt: new Date(NOW.getTime() + 86_400_000).toISOString() };
  expect(isNew(later, [...events, later], new Date(NOW.getTime() + 2 * 86_400_000))).toBe(true);
});

it("writes a calendar file that outside text cannot break out of", () => {
  const [e] = merge([make("Bad; title, with\nBEGIN:VEVENT", { registrationDeadline: "2027-02-01T18:29:00.000Z" })], [], NOW).events;
  const file = calendar(e!, "https://site.example/event/x", NOW)!;
  expect(file.match(/^BEGIN:VEVENT/gm)).toHaveLength(1);
  expect(file.replace(/\r\n /g, "")).toContain("SUMMARY:Register: Bad\\; title\\, with\\nBEGIN:VEVENT");
  expect(file).toContain("DTEND:20270201T182900Z");
  const [long] = merge([make("₹".repeat(90), { registrationDeadline: "2027-02-01T18:29:00.000Z" })], [], NOW).events;
  expect(calendar(long!, "https://x", NOW)!.split("\r\n").every((line) => Buffer.byteLength(line) <= 75)).toBe(true);
  expect(calendar({ ...e!, registrationDeadline: null }, "https://x", NOW)).toBeNull();
});

it("says when a place cannot be used, and counts events it cannot place", () => {
  expect(ask("near=pune").place).toBe("Pune");
  expect(ask("near=Atlantis")).toMatchObject({ located: false, place: null });
  expect(ask("mode=constructor&topic=__proto__").total).toBe(4);
  expect(ask("near=Pune").unplaced).toBe(0);
  expect(ask(`saved=${events[0]!.id}&fee=paid`)).toMatchObject({ savedOpen: 1 });
});

it("heads a date in India time, with the year only when it differs", () => {
  const now = new Date("2026-12-28T06:00:00Z");
  expect(dateHeading("2026-12-28T18:00:00.000Z", now)).toEqual(["Today", "Monday"]);
  expect(dateHeading("2026-12-28T19:00:00.000Z", now)[0]).toBe("Tomorrow"); // already the 29th in India
  expect(dateHeading("2026-12-31T06:00:00.000Z", now)[0]).toBe("31 Dec");
  expect(dateHeading("2027-01-05T06:00:00.000Z", now)[0]).toBe("5 Jan 2027");
  expect(dateHeading(null, now, "Deadline not announced")).toEqual(["Deadline not announced", ""]);
});

it("says when an event runs", () => {
  expect(runs({ startsAt: "2027-01-05T03:00:00.000Z", endsAt: "2027-01-06T12:00:00.000Z" })).toBe("5 to 6 Jan");
  expect(runs({ startsAt: "2026-12-30T03:00:00.000Z", endsAt: "2027-01-02T12:00:00.000Z" })).toBe("30 Dec to 2 Jan");
  expect(runs({ startsAt: null, endsAt: null })).toBeNull();
});

it("names a city over other events only when all of them are there", () => {
  const at = (n: number, city: string) => listing({ url: `https://a.org/${n}`, title: `${city} Sprint ${n}`, country: "India", mode: "in-person", city });
  const open = merge([at(1, "Pune"), at(2, "Pune"), at(3, "Pune"), at(4, "Delhi")], [], NOW).events;
  const one = open.find((e) => e.title.endsWith("1"))!;
  expect(alike(one, open, 2)).toMatchObject({ title: "Also in Pune", events: [{ city: "Pune" }, { city: "Pune" }] });
  expect(alike(one, open, 3)).toMatchObject({ title: "More to hack on", events: [{ city: "Pune" }, { city: "Pune" }, { city: "Delhi" }] });
  expect(alike(open.find((e) => e.city === "Delhi")!, open, 3).title).toBe("More to hack on");
});
