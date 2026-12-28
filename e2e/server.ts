/** Throwaway database with sample events, then the built website on top of it. */
import { existsSync } from "node:fs";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { update } from "../src/run.ts";
import { createStore, readCities } from "../src/store.ts";

if (existsSync("/usr/bin/mongod")) process.env.MONGOMS_SYSTEM_BINARY = "/usr/bin/mongod";
const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
process.env.MONGODB_URI = mongo.getUri("hackfreak_e2e");
delete process.env.REDIS_URL;
// without this the throwaway database outlives the run and leaves 200 MB in /tmp each time
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => void mongo.stop().finally(() => process.exit(0)));

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const sample = (i: number, over: object) => ({
  url: `https://organiser.example.org/event/${i}`,
  title: `Sample Sprint ${i}`,
  mode: "in-person",
  city: "Pune",
  country: "India",
  registrationDeadline: inDays(i + 1),
  startsAt: inDays(i + 5),
  isFree: true,
  teamMin: 2,
  teamMax: 4,
  ...over,
});
const rows = [
  sample(1, { title: "Code Orbit Online", mode: "online", city: null, country: null, organiser: "Orbit Club", details: { about: "Two days of orbit maths.\n\nContact us\nAsha 98765 43210", prizes: ["Winner: ₹10,000"], participants: 120 } }),
  sample(2, { title: "Delhi Buildathon", city: "New Delhi", poster: "https://organiser.invalid/missing.png" }),
  sample(5, { title: "Poster Jam", poster: "https://organiser.example.org/ok.png", teamMin: 1, teamMax: 1, prize: "₹50,000 in listed cash prizes" }),
  sample(3, { title: "<img src=x onerror=alert(1)> Pwnathon" }),
  sample(4, { title: "Toronto Hack Night", city: "Toronto", country: "CA" }),
  sample(6, { title: "Mumbai AI Sprint", city: "Mumbai", isFree: false }),
  ...Array.from({ length: 35 }, (_, i) => sample(i + 10, {})),
];
const store = createStore();
await update({
  store,
  http: {} as never,
  now: new Date(),
  // one source is broken, so the health page has a failure to show
  config: { devfolio: { enabled: true, name: "Devfolio" }, hackerearth: { enabled: true, name: "HackerEarth" } },
  cities: readCities(),
  manual: [],
  overrides: {},
  load: async (name) => ({
    list: async () => {
      if (name === "hackerearth") throw new Error("503");
      return rows;
    },
    parse: (r) => r,
  }),
});
await store.close();

process.env.PORT = "4329";
process.env.HOST = "127.0.0.1";
await import("../site/dist/server/entry.mjs" as string);
