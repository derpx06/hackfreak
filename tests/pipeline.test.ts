import { describe, expect, it } from "vitest";
import { dayOnly, toIso } from "../src/lib/dates.ts";
import type { Source } from "../src/lib/source.ts";
import { guard } from "../src/pipeline/guard.ts";
import { merge } from "../src/pipeline/merge.ts";
import { clean, isHackathon, isLive, normalise } from "../src/pipeline/normalise.ts";
import { update } from "../src/run.ts";
import { cities, listing, memoryStore, NOW } from "./helpers.ts";

describe("dates", () => {
  it("reads day-first dates as India time", () => expect(toIso("05-02-2027")).toBe("2027-02-04T18:30:00.000Z"));
  it("assumes India time when there is no zone", () => expect(toIso("2026-12-31T22:09")).toBe("2026-12-31T16:39:00.000Z"));
  it("can assume UTC", () => expect(toIso("2026-09-30T18:29:00", { zone: "utc" })).toBe("2026-09-30T18:29:00.000Z"));
  it("ends a date-only deadline at 23:59 IST", () => expect(toIso("2026-12-28", { endOfDay: true })).toBe("2026-12-28T18:29:00.000Z"));
  it("drops MLH 'time not set' clock times", () => expect(dayOnly("2027-01-08T01:11:11Z")).toBe("2027-01-07T18:30:00.000Z"));
  it("rejects impossible or unreadable dates", () => {
    for (const bad of ["31-02-2027", "soon", "", "2027-13-01", null]) expect(toIso(bad)).toBeNull();
  });
});

describe("cleaning", () => {
  it("strips phone numbers, emails and links from text", () => {
    expect(clean("Call +91 98765 43210 or a.b@college.edu https://x.y now")).toBe("Call or now");
    expect(clean("9876543210")).toBeNull();
  });
  it("keeps prize amounts and years", () => expect(clean("₹1,00,000 in 2027")).toBe("₹1,00,000 in 2027"));
  it("tidies cities and never invents a place", () => {
    const l = normalise({ url: "https://x.in/e", title: "E", venue: "PCCOE, Pimpri, Maharashtra, India", mode: "in-person" }, "s", cities, NOW);
    expect(l).toMatchObject({ city: "Pimpri-Chinchwad", country: "India", state: null });
    expect(normalise({ url: "https://x.in/e", title: "E" }, "s", cities, NOW)).toMatchObject({ city: null, country: null, mode: null });
  });
  it("reads the city from a campus name when the platform geocodes a neighbourhood", () => {
    expect(normalise({ url: "https://x.in/e", title: "E", city: "Kalyanpur", venue: "IIT KANPUR" }, "s", cities, NOW).city).toBe("Kanpur");
    expect(normalise({ url: "https://x.in/e", title: "E", city: "Bhilai", venue: "Delhi Public School, Bhilai" }, "s", cities, NOW).city).toBe("Bhilai");
  });
  it("places a city on the map, preferring the platform's own point", () => {
    const at = (over: object) => normalise({ url: "https://x.in/e", title: "E", ...over }, "s", cities, NOW);
    expect(at({ city: "Pune" }).lat).toBeCloseTo(18.52, 0);
    expect(at({ city: "Bangalore" }).lng).toBeCloseTo(77.59, 0);
    expect(at({ city: "Pune", lat: 18.6, lng: 73.7 })).toMatchObject({ lat: 18.6, lng: 73.7 });
    expect(at({ city: "Cambridge", country: "GB" }).lat).toBeCloseTo(52.2, 0);
    expect(at({ city: "Nowhereville" }).lat).toBeNull();
    expect(at({ city: "Pune", mode: "online" }).lat).toBeNull();
    expect(at({ city: "Pune", lat: 0, lng: 0 }).lat).toBeCloseTo(18.52, 0);
  });
  it("accepts only web links and removes tracking", () => {
    expect(() => normalise({ url: "javascript:alert(1)", title: "E" }, "s", cities, NOW)).toThrow();
    expect(normalise({ url: "https://x.in/e?utm_source=a&id=2", title: "E" }, "s", cities, NOW).url).toBe("https://x.in/e?id=2");
  });
  it("leaves out quizzes and CTFs but keeps hackathons", () => {
    expect(isHackathon("Cyber CTF 2027")).toBe(false);
    expect(isHackathon("Tech Quiz")).toBe(false);
    expect(isHackathon("CTF + Hackathon Weekend")).toBe(true);
  });
  it("drops closed events and keeps undated ones", () => {
    expect(isLive(listing({ registrationDeadline: "2026-12-27T00:00:00.000Z" }), NOW)).toBe(false);
    expect(isLive(listing({ registrationDeadline: null, endsAt: "2026-12-01T00:00:00.000Z" }), NOW)).toBe(false);
    expect(isLive(listing({ registrationDeadline: null }), NOW)).toBe(true);
  });
});

describe("merge", () => {
  const two = (a: string, b: string, over = {}) =>
    merge([listing({ title: a, url: "https://a.org/1" }), listing({ title: b, url: "https://b.org/1", source: "devfolio", ...over })], [], NOW).events;
  it("joins Innerve 11.0 and INNERVE 11, keeping both links", () => expect(two("Innerve 11.0", "INNERVE 11")[0]!.links).toHaveLength(2));
  it("keeps Innerve 10 and Innerve 11 apart", () => expect(two("Innerve 10", "Innerve 11")).toHaveLength(2));
  it("never joins generic names", () => expect(two("Ideathon", "Ideathon 2027")).toHaveLength(2));
  it("keeps different cities and far-apart dates separate", () => {
    const pune = listing({ city: "Pune", url: "https://a.org/1" });
    expect(merge([pune, listing({ city: "Delhi", url: "https://b.org/1", source: "devfolio" })], [], NOW).events).toHaveLength(2);
    expect(two("Innerve 11", "Innerve 11", { registrationDeadline: "2027-06-01T00:00:00.000Z" })).toHaveLength(2);
  });
  it("uses the earlier deadline", () => {
    expect(two("Innerve 11", "Innerve 11", { registrationDeadline: "2027-01-28T00:00:00.000Z" })[0]!.registrationDeadline).toBe("2027-01-28T00:00:00.000Z");
  });
  it("keeps the old id when any link matches", () => {
    const first = merge([listing({ url: "https://a.org/1" })], [], NOW).events;
    const later = merge([listing({ title: "Renamed", url: "https://www.a.org/1/" })], first, new Date("2027-01-02T00:00:00Z")).events;
    expect(later[0]!.id).toBe(first[0]!.id);
    expect(later[0]!.firstSeenAt).toBe(first[0]!.firstSeenAt);
  });
});

describe("guard", () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => listing({ url: `https://a.org/${i}` }));
  it("keeps the old data on a sudden drop from 200 to 20, and accepts it on the 4th run", () => {
    let prev: any;
    for (let run = 1; run <= 3; run++) {
      const v = guard(prev, many(200), many(20), 20);
      expect([v.status, v.listings.length]).toEqual(["held", 200]);
      prev = v;
    }
    expect(guard(prev, many(200), many(20), 20).listings).toHaveLength(20);
  });
  it("holds when a field silently disappears", () => {
    const lost = many(50).map((l) => ({ ...l, registrationDeadline: null }));
    expect(guard(undefined, many(50), lost, 50).status).toBe("held");
  });
  it("keeps old data when the fetch failed", () => expect(guard(undefined, many(5), null, 0).listings).toHaveLength(5));
});

describe("update run", () => {
  const source = (rows: any[]): Source => ({ list: async () => rows, parse: (r) => r });
  const row = (n: number, over = {}) => ({ url: `https://a.org/${n}`, title: `Event Number ${n}`, registrationDeadline: "2027-01-20T18:29:00.000Z", ...over });
  const config = { good: { enabled: true, name: "Good" }, bad: { enabled: true, name: "Bad" } };
  const base = { http: {} as never, now: NOW, config, cities, manual: [], overrides: {} };
  let fail = false;
  const load = async (name: string) =>
    name === "bad"
      ? { list: async () => (fail ? Promise.reject(new Error("503")) : [row(9)]), parse: (r: any) => r }
      : source([row(1, { organiser: "Ring 98765 43210, x@y.in" }), row(2)]);

  it("survives a failing source, keeps its old events, and is repeatable", async () => {
    const store = memoryStore();
    const first = await update({ ...base, store, load });
    expect(first.events).toHaveLength(3);
    const again = await update({ ...base, store, load });
    expect(again.events).toEqual(first.events);
    fail = true;
    const broken = await update({ ...base, store, load });
    expect(broken.ok).toBe(true);
    expect(broken.events).toHaveLength(3);
    expect(store.state.status!.sources.bad).toMatchObject({ status: "failed", failures: 1, error: "503" });
    expect(JSON.stringify(store.state)).not.toMatch(/98765|x@y\.in/);
    fail = false;
  });

  it("lets overrides win, hides on request and takes manual events", async () => {
    const result = await update({
      ...base,
      store: memoryStore(),
      load,
      manual: [{ url: "https://sih.gov.in", title: "Smart India Hackathon", registrationDeadline: "2027-09-30" }],
      overrides: { "https://a.org/1": { city: "Pune", registrationDeadline: "2027-03-01 18:00" }, "https://a.org/2": { hidden: true } },
    });
    expect(result.events.map((e) => e.title).sort()).toEqual(["Event Number 1", "Event Number 9", "Smart India Hackathon"]);
    expect(result.events.find((e) => e.title === "Event Number 1")).toMatchObject({ city: "Pune", registrationDeadline: "2027-03-01T12:30:00.000Z" });
  });

  it("treats a source with mostly bad rows as failed", async () => {
    const store = memoryStore();
    await update({ ...base, store, config: { good: config.good }, load: async () => source([row(1), { url: "nope", title: "" }]) });
    expect(store.state.status!.sources.good!.status).toBe("failed");
  });
});
