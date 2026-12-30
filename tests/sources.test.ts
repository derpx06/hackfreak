import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { collect, loadSource, update } from "../src/run.ts";
import { readConfig } from "../src/store.ts";
import { cities, fakeHttp, listing, memoryStore, NOW } from "./helpers.ts";

const routes: Record<string, [string, string][]> = {
  unstop: [["search-new", "unstop.json"], ["competition/", "unstop-rounds.json"]],
  devfolio: [["devfolio", "devfolio.json"]],
  hack2skill: [["hack2skill", "hack2skill.json"]],
  devnovate: [["devnovate", "devnovate.json"]],
  commudle: [["commudle", "commudle.json"]],
  whereuelevate: [["whereuelevate", "whereuelevate.json"]],
  reskilll: [["reskilll", "reskilll.html"]],
  hackerearth: [["hackerearth", "hackerearth.json"]],
  mlh: [["mlh.com", "mlh.html"]],
  ethglobal: [["ethglobal", "ethglobal.html"]],
  lablab: [["lablab.ai/event", "lablab.html"], ["starfieldlabs", "lablab-event.html"]],
  hackclub: [["hackclub", "hackclub.json"]],
  dorahacks: [["dorahacks", "dorahacks.xml"]],
  luma: [["api.lu.ma", "luma.ics"]],
  knowafest: [["knowafest.com/categories", "knowafest.html"], ["knowafest.com/event", "knowafest-event.html"]],
  techgig: [["techgig.com/hackathons/", "techgig-event.html"], ["techgig.com/hackathons", "techgig.html"]],
  devspot: [["devspot", "devspot.html"]],
  hackindia: [["hackindia", "hackindia.html"]],
  hackuk: [["hackuk", "hackuk.html"]],
  hackerrank: [["hackerrank", "hackerrank.html"]],
  angelhack: [["angelhack", "angelhack.html"]],
};
const mlhPage = () => {
  const events = fakeHttp([["", "mlh.json"]]);
  return {
    ...events,
    text: async () => `<script data-page="app" type="application/json">${JSON.stringify({ props: { upcomingEvents: await events.json("x") } })}</script>`,
  };
};
const run = async (name: string) => {
  const http = name === "mlh" ? mlhPage() : fakeHttp(routes[name]!);
  return collect(name, await loadSource(name), http, NOW, cities, []);
};

it("has one file and one fixture route per configured source", () => {
  const files = readdirSync("src/sources").map((f) => f.replace(".ts", ""));
  expect(Object.keys(readConfig()).sort()).toEqual(files.sort());
  expect(Object.keys(routes).sort()).toEqual(files.sort());
});

describe.each(Object.keys(routes))("%s", (name) => {
  it("reads its real sample without bad rows", async () => {
    const { listings, fetched, bad } = await run(name);
    expect(fetched).toBeGreaterThan(0);
    expect(bad).toBe(0);
    for (const l of listings) {
      expect(l.url).toMatch(/^https?:\/\//);
      expect(l.title.length).toBeGreaterThan(0);
    }
    // the WhereUElevate sample holds only closed events
    if (name !== "whereuelevate" && name !== "reskilll") expect(listings.length).toBeGreaterThan(0);
  });

  it("fails loudly when the response changes shape", async () => {
    const source = await loadSource(name);
    const http = { text: async () => "<html>redesigned</html>", json: async () => ({ surprise: true }) };
    await expect(source.list({ http, now: NOW, previous: new Map() })).rejects.toThrow();
  });
});

it("marks an online event with an offline final as hybrid", async () => {
  const source = await loadSource("unstop");
  const http = { text: async () => "", json: async () => ({ data: { competition: { rounds: [{ details: [{ title: "Grand Finale - offline", start_date: "2027-03-01T09:00:00+05:30", end_date: "2027-03-02T18:00:00+05:30" }] }] } } }) };
  const found = await source.parse({ id: 1, title: "X Hackathon", seo_url: "https://unstop.com/hackathons/x-1", region: "online" }, { http, now: NOW, previous: new Map() });
  expect(found).toMatchObject({ mode: "hybrid", startsAt: "2027-03-01T03:30:00.000Z" });
});

it("runs all of them together: repeatable, unique ids, nothing personal saved", async () => {
  const config = Object.fromEntries(Object.entries(readConfig()).map(([name, c]) => [name, { ...c, enabled: true }]));
  const http = fakeHttp(Object.values(routes).flat().filter(([part]) => part !== "mlh.com"));
  const mlh = mlhPage();
  const all = { json: http.json, text: (url: string) => (url.includes("mlh.com") ? mlh.text() : http.text(url)) };
  const store = memoryStore();
  const run = () => update({ store, http: all, now: NOW, config, cities, manual: [], overrides: {} });
  const first = await run();
  expect(first.report.filter((r) => r.status !== "ok")).toEqual([]);
  expect((await run()).events).toEqual(first.events);
  expect(new Set(first.events.map((e) => e.id)).size).toBe(first.events.length);
  expect(JSON.stringify(store.state)).not.toMatch(/[\w.+-]+@[\w-]+\.[a-z]{2,}|\+91[\s-]?[6-9]\d{4}/i);
  expect(first.events.length).toBeGreaterThan(15);
});

it("drops an Unstop listing that never calls itself a hackathon", async () => {
  const source = await loadSource("unstop");
  const http = { text: async () => "", json: async () => ({ data: { competition: { details: "Build a robot and race it", rounds: [] } } }) };
  expect(await source.parse({ id: 2, title: "Robo Race", seo_url: "https://unstop.com/hackathons/robo-2", region: "offline" }, { http, now: NOW, previous: new Map() })).toBeNull();
});

it("reads a DoraHacks place, dates and prize, and leaves out what is not a hackathon", async () => {
  const { listings } = await run("dorahacks");
  expect(listings.some((l) => /bounty/i.test(l.title))).toBe(false);
  expect(listings.find((l) => l.title === "LNMHacks 9.0")).toMatchObject({
    organiser: "LNMHacks", mode: "in-person", city: "Jaipur", country: "India", prize: "$15,000", startsAt: "2027-01-22T06:30:00.000Z", endsAt: "2027-01-24T06:30:00.000Z", registrationDeadline: null,
  });
});

it("keeps a DoraHacks event that slid off the end of the feed", async () => {
  const old = listing({ source: "dorahacks", url: "https://dorahacks.io/hackathon/1", title: "Older Hackathon", endsAt: "2027-02-01T00:00:00.000Z" });
  const { listings } = await collect("dorahacks", await loadSource("dorahacks"), fakeHttp(routes.dorahacks!), NOW, cities, [old]);
  expect(listings.map((l) => l.url)).toContain(old.url);
});

it("takes only hackathons from a Luma city, and never its host", async () => {
  const sample = fakeHttp(routes.luma!);
  const http = { ...sample, text: async (url: string) => (url.endsWith("G0tGUVYwl7T17Sb") ? sample.text(url) : "BEGIN:VCALENDAR\r\nEND:VCALENDAR") };
  const { listings } = await collect("luma", await loadSource("luma"), http, NOW, cities, []);
  expect(listings.map((l) => l.title)).toEqual(["Bruno Product Hackathon - 2027"]);
  expect(listings[0]).toMatchObject({ city: "Bengaluru", country: "India", organiser: null, url: "https://luma.com/6wjswjqu", startsAt: "2027-01-09T04:30:00.000Z" });
  expect(JSON.stringify(listings)).not.toContain("Test Host");
});

it("links a KnowAFest event to the college's own form, with its fee", async () => {
  const { listings } = await run("knowafest");
  expect(listings[0]).toMatchObject({ url: "https://forms.gle/dKVDWFSR9ik1cJyH7", city: "Salem", isFree: false, organiser: "Knowledge Institute of Technology" });
});

it("takes the registration end from TechGig, and nobody's name", async () => {
  const { listings } = await run("techgig");
  expect(listings[0]).toMatchObject({ url: "https://techgig.com/hackathons/curastack-ai-buildathon", registrationDeadline: "2027-03-31T18:29:00.000Z", prize: null });
  expect(JSON.stringify(listings)).not.toContain("Test Person");
});

it("leaves out a HackIndia event whose registration has closed", async () => {
  const { listings, fetched } = await run("hackindia");
  expect(fetched).toBe(2);
  expect(listings.map((l) => l.url)).toEqual(["https://hackindia.xyz/2027/hackindia-originals-finnext-2027"]);
});

it("takes the upcoming Hackathons UK events, with the organiser's own address", async () => {
  const { listings } = await run("hackuk");
  expect(listings.map((l) => l.title).sort()).toEqual(["AstonHack 12", "BloomHack"]);
  expect(listings.find((l) => l.title === "BloomHack")).toMatchObject({ url: "https://bloomhack.wecs.uk/", venue: "University of Southampton", country: "United Kingdom", mode: "in-person" });
});

it("takes HackerRank's hackathon and not its puzzles or what has ended", async () => {
  const { listings, fetched } = await run("hackerrank");
  expect(fetched).toBe(3);
  expect(listings.map((l) => [l.title, l.startsAt])).toEqual([["HackerRank Orchestrate February 2027", "2027-02-06T12:30:00.000Z"]]);
});

it("reads an AngelHack hackathon, and leaves out its courses and what is over", async () => {
  const { listings, fetched } = await run("angelhack"); // the sample's first card has its dates moved on
  expect(fetched).toBe(3);
  expect(listings.map((l) => l.title)).toEqual(["Building with IBM Bob Hackathon"]);
  expect(listings[0]).toMatchObject({ url: "https://angelhack.com/event/building-with-ibm-bob/", mode: "online", startsAt: "2026-12-27T18:30:00.000Z", endsAt: "2027-01-18T18:29:00.000Z" });
});

it("finds hackathons that Unstop files under competitions, and nothing else from there", async () => {
  const row = (id: number, title: string) => ({ id, title });
  const lists: Record<string, object[]> = { hackathons: [row(1, "Innerve")], competitions: [row(2, "Hack Pulse: Hackathon"), row(3, "Ideathon 2027"), row(4, "Case Study Contest")] };
  const http = { text: async () => "", json: async (url: string) => ({ data: { data: lists[new URL(url).searchParams.get("opportunity")!], last_page: 1 } }) };
  const found = await (await loadSource("unstop")).list({ http, now: NOW, previous: new Map() });
  expect(found.map((r) => r.id)).toEqual([1, 2, 3]);
});

it("takes Devfolio hackathons that are announced but not open, and says when they open", async () => {
  const row = { name: "Hack-n-Win", slug: "hack-n-win", private: false, hackathon_setting: { reg_starts_at: "2027-01-28T18:30:00.000Z" } };
  const http = { text: async () => "", json: async (url: string) => ({ result: url.includes("upcoming") ? [row] : [], pages: 1 }) };
  const { listings } = await collect("devfolio", await loadSource("devfolio"), http, NOW, cities, []);
  expect(listings[0]).toMatchObject({ title: "Hack-n-Win", details: { schedule: [{ name: "Applications open", start: "2027-01-28T18:30:00.000Z", end: null }] } });
});
