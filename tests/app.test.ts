import { describe, expect, it } from "vitest";
import { announce, asleep, matching, RULES } from "../app/src/alert-rules.ts";
import { remindAt } from "../app/src/remind-at.ts";
import { merge } from "../src/pipeline/merge.ts";
import { listing } from "./helpers.ts";
import { applied, readQuery, story } from "../site/src/lib/view.ts";

const HOUR = 3_600_000;

describe("the app's reminders", () => {
  const now = Date.parse("2027-01-10T12:00:00Z");
  it("rings a day before registration closes", () => expect(remindAt(now + 100 * HOUR, now)).toBe(now + 76 * HOUR));
  it("rings three hours before when the day has passed", () => expect(remindAt(now + 10 * HOUR, now)).toBe(now + 7 * HOUR));
  it("stays quiet when it is too late", () => {
    expect(remindAt(now + 2 * HOUR, now)).toBeNull();
    expect(remindAt(now - HOUR, now)).toBeNull();
  });
});

describe("what the website and the app both show", () => {
  it("names every applied filter, with the key and value that remove it", () => {
    const query = readQuery(new URLSearchParams("q=ai&mode=online&mode=hybrid&closes=7&near=18.52,73.86&within=250"));
    expect(applied(query, {}).map((a) => [a.key, a.value, a.label])).toEqual([
      ["q", undefined, "“ai”"],
      ["mode", "online", "Online"],
      ["mode", "hybrid", "Hybrid"],
      ["near", undefined, "250 km of me"],
      ["closes", undefined, "Closes within a week"],
    ]);
  });

  it("takes the fullest version of each part of an event's story", () => {
    const details = { about: "Short.", themes: ["AI"], eligibility: [], prizes: ["₹1"], schedule: [], participants: 3 };
    const told = story([
      { source: "a", url: "https://a.test", details },
      { source: "b", url: "https://b.test", details: { ...details, about: "A longer telling.", themes: ["AI", "Web3"], prizes: ["₹1", "₹2"], participants: 9 } },
    ]);
    expect(told).toMatchObject({ about: { source: "b", url: "https://b.test", text: "A longer telling." }, themes: ["AI", "Web3"], prizes: ["₹1", "₹2"], joined: 9 });
    expect(story([])).toMatchObject({ about: null, prizes: [], joined: 0 });
  });
});

describe("the app's alerts", () => {
  const now = new Date("2026-12-20T06:00:00Z");
  const events = merge(
    [
      listing({ url: "https://a.org/1", title: "Pune Free AI", city: "Pune", country: "India", isFree: true }),
      listing({ url: "https://a.org/2", title: "Delhi Paid", city: "New Delhi", country: "India", isFree: false, prize: "₹50,000" }),
      listing({ url: "https://a.org/3", title: "Online One", mode: "online", city: null, country: null, isFree: true }),
    ],
    [],
    now,
  ).events.map((e) => (e.city === "Pune" ? { ...e, lat: 18.52, lng: 73.86 } : e));
  const titles = (r: object) => matching(events, { ...RULES, ...r }, {}, now).map((e) => e.title).sort();
  it("rings for everything until something is picked", () => expect(titles({})).toEqual(["Delhi Paid", "Online One", "Pune Free AI"]));
  it("narrows by mode, entry, prize and city", () => {
    expect(titles({ offline: false })).toEqual(["Online One"]);
    expect(titles({ online: false, fee: "free" })).toEqual(["Pune Free AI"]);
    expect(titles({ fee: "paid" })).toEqual(["Delhi Paid"]);
    expect(titles({ prize: true })).toEqual(["Delhi Paid"]);
    expect(titles({ online: false, city: ["Pune"] })).toEqual(["Pune Free AI"]);
  });
  it("measures only what has a place: online ones still ring beside nearby ones", () => expect(titles({ near: "18.52,73.86", within: 50 })).toEqual(["Online One", "Pune Free AI"]));
  it("sleeps from 10 at night to 8 in the morning, India time", () => {
    expect(asleep(new Date("2026-12-20T16:29:00Z"))).toBe(false);
    expect(asleep(new Date("2026-12-20T16:30:00Z"))).toBe(true);
    expect(asleep(new Date("2026-12-20T02:29:00Z"))).toBe(true);
    expect(asleep(new Date("2026-12-20T02:30:00Z"))).toBe(false);
  });
  it("says what is new in one line", () => {
    expect(announce(events.filter((e) => e.title === "Pune Free AI")).title).toBe("New: Pune Free AI");
    expect(announce(events)).toMatchObject({ title: "3 new hackathons for you" });
  });
});
