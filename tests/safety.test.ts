/** One test per way the data could go quietly wrong. */
import { describe, expect, it } from "vitest";
import { Blocked, createHttp } from "../src/lib/http.ts";
import { locate } from "../src/pipeline/geo.ts";
import { guard } from "../src/pipeline/guard.ts";
import { merge } from "../src/pipeline/merge.ts";
import { cityIn, clean, cleanUrl, normalise } from "../src/pipeline/normalise.ts";
import { collect, loadSource, update } from "../src/run.ts";
import { nextRun, retryAt } from "../src/schedule.ts";
import type { Source } from "../src/lib/source.ts";
import type { SourceStatus } from "../src/schema.ts";
import { cities, listing, memoryStore, NOW } from "./helpers.ts";

const many = (n: number) => Array.from({ length: n }, (_, i) => listing({ url: `https://a.org/${i}`, city: "Pune" }));
const config = { good: { enabled: true, name: "Good" } };
const row = (over = {}) => ({ url: "https://a.org/1", title: "Orbit Hackathon", registrationDeadline: "2027-02-20T18:29:00.000Z", ...over });
const giving = (rows: any[]) => async (): Promise<Source> => ({ list: async () => rows, parse: (r) => r });
const base = { http: {} as never, now: NOW, config, cities, manual: [], overrides: {} };

describe("guard", () => {
  it("never believes a source that suddenly returns nothing usable", () => {
    let prev: SourceStatus | undefined;
    for (let run = 0; run < 10; run++) {
      const v = guard(prev, many(3), [], 40);
      expect(v.listings).toHaveLength(3);
      expect(v.status).toBe("held");
      prev = { ...v, fetched: 40, kept: 3, bad: 0, lastOk: null };
    }
  });
  it("never accepts a field that has vanished", () => {
    const prev = { lowRuns: 9 } as SourceStatus;
    expect(guard(prev, many(20), many(20).map((l) => ({ ...l, city: null })), 20).status).toBe("held");
  });
});

describe("update", () => {
  it("stops showing a source that has not answered for two weeks", async () => {
    const store = memoryStore();
    await update({ ...base, store, load: giving([row(), row({ url: "https://a.org/2", title: "Other Fest Hackathon" })]) });
    const down = async (): Promise<Source> => ({ list: async () => Promise.reject(new Error("503")), parse: () => null });
    await update({ ...base, store, load: down, now: new Date(NOW.getTime() + 13 * 86_400_000) });
    expect(store.state.raw.good).toHaveLength(2);
    await update({ ...base, store, load: down, now: new Date(NOW.getTime() + 15 * 86_400_000) });
    expect(store.state.raw.good).toHaveLength(0);
  });

  it("skips a mistake in a hand file, says so, and still saves", async () => {
    const result = await update({
      ...base,
      store: memoryStore(),
      load: giving([row()]),
      manual: [{ url: "https://m.org", title: "Manual Hackathon", mode: "offline" }],
      overrides: { "https://a.org/1": { registrationDeadline: "soon" }, "not a link": { hidden: true } },
    });
    expect(result.events.map((e) => e.title)).toEqual(["Orbit Hackathon"]);
    expect(result.problems).toHaveLength(3);
    expect(result.ok).toBe(false);
  });

  it("removes a hidden event even when the link was pasted with tracking", async () => {
    const result = await update({ ...base, store: memoryStore(), load: giving([row(), row({ url: "https://a.org/2", title: "Stays Hackathon" })]), overrides: { "https://a.org/1?utm_source=x": { hidden: true } } });
    expect(result.events.map((e) => e.title)).toEqual(["Stays Hackathon"]);
  });

  it("gives up on a source that takes too long", async () => {
    const slow: Source = { list: async () => [1, 2], parse: () => new Promise((r) => setTimeout(() => r(null), 30)) };
    await expect(collect("slow", slow, {} as never, NOW, cities, [], 10)).rejects.toThrow(/took longer/);
  });
});

describe("fetching", () => {
  const http = (answer: () => Response) => {
    let calls = 0;
    const fetch = (async (url: string) => (url.endsWith("/robots.txt") ? new Response("") : (calls++, answer()))) as unknown as typeof globalThis.fetch;
    return { count: () => calls, http: createHttp({ contact: "https://github.com/x/y", fetch, delayMs: 0, backoffMs: 0 }) };
  };
  it("treats a challenge page served as 503 as a block, asked once", async () => {
    const s = http(() => new Response("<title>Just a moment...</title>", { status: 503 }));
    await expect(s.http.text("https://a.org/x")).rejects.toThrow(Blocked);
    expect(s.count()).toBe(1);
  });
  it("leaves a site alone once it keeps failing", async () => {
    const s = http(() => new Response("", { status: 500 }));
    for (let i = 0; i < 8; i++) await s.http.text(`https://a.org/${i}`).catch(() => {});
    expect(s.count()).toBe(15); // five pages, three tries each
  });
});

describe("personal details", () => {
  it.each([
    "Call 98765  43210", "Call 98765<br> 43210", "987-654-3210", "+91 (98765) 43210", "9876 543 210", "Ring 98765 43210, now", "(020) 2543-1234 9", "+919876543210.",
  ])("removes the number in %s", (text) => expect(clean(text) ?? "").not.toMatch(/\d{3}/));
  it.each(["₹1,00,000 in prizes", "12.12.2026 - 13.12.2026", "Season 2026-2027", "Room 401, 36 hours", "Pune 411001"])("keeps %s", (text) => expect(clean(text)).toBe(text));
  it("refuses links that carry a phone number", () => {
    expect(cleanUrl("https://wa.me/919876543210")).toBeNull();
    expect(cleanUrl("https://api.whatsapp.com/send?phone=919876543210")).toBeNull();
  });
});

describe("no made-up places or merges", () => {
  it("reads a city only when it is a whole part of the address", () => {
    expect(cityIn("Anand Nagar, Pune", cities)).toBe("Pune");
    expect(cityIn("Jaipur Road, Ajmer", cities)).not.toBe("Jaipur");
    expect(cityIn("MIT campus, Bangalore - 560001", cities)).toBe("Bengaluru");
  });
  it("drops an end date that comes before registration closes", () => {
    const at = (endsAt: string) => normalise({ url: "https://x.in/e", title: "E Hackathon", registrationDeadline: "2027-02-10T00:00:00.000Z", endsAt }, "s", cities, NOW).endsAt;
    expect(at("2027-02-01T00:00:00.000Z")).toBeNull();
    expect(at("2027-02-20T00:00:00.000Z")).toBe("2027-02-20T00:00:00.000Z");
  });
  it.each(["Bhubaneswar", "Dehradun", "Davangere", "Goa", "Dharwad", "Kharghar", "Rourkela"])("can place %s on the map", (city) => {
    expect(normalise({ url: "https://x.in/e", title: "E", city, country: "India" }, "s", cities, NOW).lat).not.toBeNull();
  });
  it("does not merge two different events that share a one-word name", () => {
    const a = listing({ url: "https://a.org/1", title: "HackVerse 2027", organiser: "College A", city: "Pune" });
    const b = listing({ source: "devfolio", url: "https://b.org/1", title: "HackVerse", organiser: "Club B" });
    expect(merge([a, b], [], NOW).events).toHaveLength(2);
    expect(merge([a, { ...b, city: "Pune" }], [], NOW).events).toHaveLength(1);
  });
});

describe("unstop", () => {
  const item = (over = {}) => ({ id: 1, title: "X Hackathon", seo_url: "https://unstop.com/hackathons/x-1", region: "online", start_date: "2026-11-02T10:00:00+05:30", end_date: "2027-01-10T10:00:00+05:30", ...over });
  const answering = (json: () => Promise<any>) => ({ text: async () => "", json });
  const down = answering(async () => Promise.reject(new Error("500")));

  it("never presents the day registration opened as the start of the event", async () => {
    const source = await loadSource("unstop");
    const found = await source.parse(item(), { http: answering(async () => ({ data: { competition: { rounds: [] } } })), now: NOW, previous: new Map() });
    expect(found).toMatchObject({ startsAt: null, endsAt: null });
  });
  it("keeps what it knew when the detail page fails", async () => {
    const source = await loadSource("unstop");
    const before = listing({ url: "https://unstop.com/hackathons/x-1", mode: "hybrid", startsAt: "2027-03-01T03:30:00.000Z", endsAt: "2027-03-02T12:30:00.000Z", rev: "old" });
    const found = await source.parse(item(), { http: down, now: NOW, previous: new Map([[before.url, before]]) });
    expect(found).toMatchObject({ mode: "hybrid", startsAt: before.startsAt, endsAt: before.endsAt, rev: null });
  });
  it("does not list an unchecked newcomer that never says it is a hackathon", async () => {
    const source = await loadSource("unstop");
    expect(await source.parse(item({ title: "Robo Race" }), { http: down, now: NOW, previous: new Map() })).toBeNull();
  });
});

describe("schedule", () => {
  it.each([
    ["2026-12-28T00:00:00Z", "2026-12-28T02:35:00.000Z"],
    ["2026-12-28T02:35:00Z", "2026-12-28T14:35:00.000Z"],
    ["2026-12-31T23:00:00Z", "2027-01-01T02:35:00.000Z"],
  ])("after %s comes %s", (now, next) => expect(nextRun(new Date(now)).toISOString()).toBe(next));
});

it("backs off after repeated failures instead of crawling every 15 minutes", () => {
  const now = new Date("2026-12-28T03:00:00Z");
  expect([0, 1, 2, 3].map((n) => retryAt(now, n).toISOString().slice(11, 16))).toEqual(["03:15", "04:00", "14:35", "14:35"]);
});

it("can place every Indian city the site knows by name", () => {
  const unplaced = [...new Set(Object.values<string>(cities))].filter((c) => c !== "New York" && !locate(c, "India", cities));
  expect(unplaced).toEqual([]);
});

it("reads encoded characters in a title, and an encoded address is still removed", () => {
  expect(clean("SotonHack &#39;27 &amp; friends")).toBe("SotonHack '27 & friends");
  expect(clean("Hack Night someone&#64;example.org")).toBe("Hack Night");
});
