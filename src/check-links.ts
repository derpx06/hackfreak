/** `npm run check:links`: open 30 random register links slowly and report the broken ones. */
import { createHttp, HttpError } from "./lib/http.ts";
import { createStore } from "./store.ts";

const store = createStore();
const links = (await store.load()).events.flatMap((e) => e.links.map((l) => l.url));
await store.close();
const http = createHttp({ contact: process.env.CONTACT_URL, delayMs: 2000 });
const sample = links.map((url) => [Math.random(), url] as const).sort((a, b) => a[0] - b[0]).slice(0, 30).map(([, url]) => url);

let ok = 0;
const broken: string[] = [];
const unknown: string[] = [];
for (const url of sample) {
  try {
    await http.text(url);
    ok++;
  } catch (e) {
    // a refusal (403 and friends) says nothing about whether the page works
    (e instanceof HttpError ? broken : unknown).push(`${url}  (${(e as Error).message})`);
  }
}
console.log(`${ok} work, ${broken.length} broken, ${unknown.length} could not check, of ${sample.length}`);
for (const line of broken) console.log(`BROKEN          ${line}`);
for (const line of unknown) console.log(`could not check ${line}`);
if (broken.length) process.exitCode = 1;
