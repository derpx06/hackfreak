import { expect, it } from "vitest";
import { closes, daysLeft, place, lastMinute, moment, view, readQuery } from "../site/src/lib/view.ts";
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
});

it("does not say a city twice when the state has the same name", () => {
  const [goa] = merge([listing({ city: "Goa", state: "Goa", country: "India" })], [], NOW).events;
  expect(place(goa!)).toBe("Goa");
});
