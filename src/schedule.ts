/** `npm run schedule`: sync now if the data is old, then twice a day for as long as this runs. */
import { pathToFileURL } from "node:url";
import { runOnce } from "./run.ts";
import { closeCache, createStore } from "./store.ts";

const TIMES = ["02:35", "14:35"]; // UTC: about 8 am and 8 pm in India
// after a failure: soon, then later, then wait for the next slot rather than crawling all day
const RETRIES = [15 * 60_000, 60 * 60_000];

export function nextRun(now: Date): Date {
  const today = now.toISOString().slice(0, 10);
  const next = TIMES.map((t) => new Date(`${today}T${t}:00Z`)).find((d) => d > now);
  return next ?? new Date(Date.parse(`${today}T${TIMES[0]}:00Z`) + 86_400_000);
}

export const retryAt = (now: Date, failed: number): Date => (failed < RETRIES.length ? new Date(now.getTime() + RETRIES[failed]!) : nextRun(now));

async function lastUpdate(): Promise<number> {
  const store = createStore();
  try {
    const { status } = await store.load();
    return status ? Date.parse(status.updatedAt) : 0;
  } finally {
    await store.close();
    await closeCache();
  }
}

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function main() {
  // a restart must not fetch everything again if the data is fresh
  let due = 0;
  let failed = 0;
  for (;;) {
    try {
      if (due === 0) due = Date.now() - (await lastUpdate()) > 12 * 3_600_000 ? Date.now() : nextRun(new Date()).getTime();
      if (due > Date.now()) console.log(`next sync at ${new Date(due).toISOString()}`);
      await wait(Math.max(0, due - Date.now()));
      if (!(await runOnce())) console.error("the sync finished with problems, see above");
      failed = 0;
      due = nextRun(new Date()).getTime();
    } catch (e) {
      due = retryAt(new Date(), failed++).getTime();
      console.error(`sync failed, trying again at ${new Date(due).toISOString()}: ${(e as Error).message}`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
