import { readFileSync } from "node:fs";
import type { Http } from "../src/lib/http.ts";
import type { Listing } from "../src/schema.ts";
import type { State, Store } from "../src/store.ts";

export const NOW = new Date("2026-12-28T06:00:00Z");
export const cities = JSON.parse(readFileSync("config/cities.json", "utf8"));
export const fixture = (name: string) => readFileSync(`tests/fixtures/${name}`, "utf8");

/** Answers from fixtures: the first route whose text is part of the URL wins. No network. */
export function fakeHttp(routes: [string, string][]): Http {
  const text = async (url: string) => {
    const hit = routes.find(([part]) => url.includes(part));
    if (!hit) throw new Error(`no fixture for ${url}`);
    return fixture(hit[1]);
  };
  return { text, json: async (url) => JSON.parse(await text(url)) };
}

export function memoryStore(): Store & { state: State } {
  const store = {
    state: { events: [], raw: {}, status: null, uncertain: [] } as State,
    load: async () => structuredClone(store.state),
    save: async (s: State) => void (store.state = structuredClone(s)),
    close: async () => {},
  };
  return store;
}

export function listing(over: Partial<Listing> = {}): Listing {
  return {
    source: "unstop", url: "https://example.org/a", title: "Innerve 11", organiser: null, poster: null, mode: null,
    venue: null, city: null, state: null, country: null, lat: null, lng: null, startsAt: null, endsAt: null,
    registrationDeadline: "2027-02-01T18:29:00.000Z", isFree: null, teamMin: null, teamMax: null, prize: null,
    audience: null, rev: null, details: null, ...over,
  };
}
