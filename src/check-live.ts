/** `npm run check:live [source]`: call each source once and show what comes back. Saves nothing. */
import { createHttp } from "./lib/http.ts";
import { isHackathon, isLive, normalise } from "./pipeline/normalise.ts";
import { loadSource } from "./run.ts";
import { readCities, readConfig } from "./store.ts";

const http = createHttp({ contact: process.env.CONTACT_URL });
const cities = readCities();
const only = process.argv[2];
let working = 0;

await Promise.all(
  Object.entries(readConfig())
    .filter(([name, c]) => (only ? name === only : c.enabled))
    .map(async ([name]) => {
      try {
        const source = await loadSource(name);
        const ctx = { http, now: new Date(), previous: new Map() };
        const rows = await source.list(ctx);
        let sample = "no open event among the rows";
        for (const row of rows) {
          const found = await source.parse(row, ctx);
          if (!found) continue;
          const l = normalise(found, name, cities, ctx.now);
          if (!isHackathon(l.title) || !isLive(l, ctx.now)) continue;
          sample = `${l.title} | ${l.mode ?? "mode?"} | ${l.city ?? "city?"} | deadline ${l.registrationDeadline ?? "?"} | ${l.url}`;
          break;
        }
        working++;
        console.log(`OK     ${name}: ${rows.length} rows\n         ${sample}`);
      } catch (e) {
        console.log(`FAILED ${name}: ${(e as Error).message}`);
      }
    }),
);
if (!working) process.exitCode = 1;
