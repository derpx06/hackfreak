import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { collect, loadSource, update } from "../src/run.ts";
import { readConfig } from "../src/store.ts";
import { cities, fakeHttp, memoryStore, NOW } from "./helpers.ts";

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

it("runs all 12 together: repeatable, unique ids, nothing personal saved", async () => {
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
