/** `npm run update`: fetch, validate, clean, guard, merge, apply hand fixes, save. */
import { pathToFileURL } from "node:url";
import { dayOnly, toIso } from "./lib/dates.ts";
import { Blocked, createHttp, type Http } from "./lib/http.ts";
import type { Source } from "./lib/source.ts";
import { guard } from "./pipeline/guard.ts";
import { linkKey, merge, sortEvents } from "./pipeline/merge.ts";
import { cleanUrl, describe, isHackathon, isLive, normalise, type Cities } from "./pipeline/normalise.ts";
import { Hackathon, type Listing, type SourceConfig, type SourceStatus, type Status } from "./schema.ts";
import { closeCache, createStore, database, readCities, readConfig, readManual, readOverrides, type State, type Store } from "./store.ts";

/** A source that has not answered properly for this long is no longer shown: its dates may have moved. */
const STALE_DAYS = 14;
const BUDGET_MS = 15 * 60_000;

export const loadSource = async (name: string): Promise<Source> => (await import(`./sources/${name}.ts`)).default;

export type Row = { source: string; status: string; fetched: number; kept: number; bad: number; seconds: number; error: string | null };

/** Fetch and clean one source. Throws if the source as a whole cannot be trusted. */
export async function collect(name: string, source: Source, http: Http, now: Date, cities: Cities, old: Listing[], budgetMs = BUDGET_MS) {
  const until = Date.now() + budgetMs;
  const ctx = { http, now, previous: new Map(old.map((l) => [l.url, l])) };
  const rows = await source.list(ctx);
  const listings = new Map<string, Listing>();
  let bad = 0;
  let firstError = "";
  for (const row of rows) {
    if (Date.now() > until) throw new Error(`took longer than ${Math.round(budgetMs / 60_000)} minutes`);
    try {
      const found = await source.parse(row, ctx);
      if (!found) continue;
      const l = normalise(found, name, cities, now);
      if (isHackathon(l.title) && isLive(l, now)) listings.set(linkKey(l.url), l);
    } catch (e) {
      if (e instanceof Blocked) throw e; // a refusal ends this source: do not keep knocking
      bad++;
      firstError ||= (e as Error).message.slice(0, 300);
    }
  }
  if (rows.length && bad / rows.length > 0.3) throw new Error(`${bad} of ${rows.length} rows are bad. First: ${firstError}`);
  const sorted = [...listings.values()].sort((a, b) => (a.url < b.url ? -1 : 1));
  return { listings: sorted, fetched: rows.length, bad };
}

const DATE_FIELDS = ["startsAt", "endsAt", "registrationDeadline"] as const;
/** Hand-written dates may be "2027-02-05" or "2027-02-05 18:00" (India time). */
function handDates(patch: Record<string, unknown>) {
  const out = { ...patch };
  for (const f of DATE_FIELDS)
    if (typeof out[f] === "string") {
      out[f] = toIso(out[f], { endOfDay: f !== "startsAt" }) ?? dayOnly(out[f]);
      if (!out[f]) throw new Error(`bad date in a hand-edited file: ${f}="${patch[f]}"`);
    }
  return out;
}

export async function update(o: {
  store: Store;
  http: Http;
  now: Date;
  config: SourceConfig;
  cities: Cities;
  manual: Record<string, unknown>[];
  overrides: Record<string, Record<string, unknown>>;
  load?: (name: string) => Promise<Source>;
}) {
  const { store, http, now, config, cities } = o;
  const old = await store.load();
  const report: Row[] = [];

  const results = await Promise.all(
    Object.entries(config).map(async ([name, { enabled }]) => {
      const prev = old.status?.sources[name];
      const stale = !!prev?.lastOk && now.getTime() - Date.parse(prev.lastOk) > STALE_DAYS * 86_400_000;
      const kept = stale ? [] : (old.raw[name] ?? []).filter((l) => isLive(l, now));
      if (!enabled) {
        const status: SourceStatus = { status: "disabled", fetched: 0, kept: 0, bad: 0, error: null, failures: 0, lowRuns: 0, lastOk: prev?.lastOk ?? null };
        report.push({ source: name, status: "disabled", fetched: 0, kept: 0, bad: 0, seconds: 0, error: null });
        return { name, listings: [] as Listing[], raw: old.raw[name] ?? [], status };
      }
      const started = Date.now();
      let got: Awaited<ReturnType<typeof collect>> | null = null;
      let failure = "";
      try {
        got = await collect(name, await (o.load ?? loadSource)(name), http, now, cities, old.raw[name] ?? []);
      } catch (e) {
        const cause = (e as Error & { cause?: { code?: string } }).cause?.code;
        failure = `${(e as Error).message}${cause ? ` (${cause})` : ""}`.slice(0, 400);
      }
      const verdict = guard(prev, kept, got?.listings ?? null, got?.fetched ?? 0);
      const status: SourceStatus = {
        status: verdict.status,
        fetched: got?.fetched ?? 0,
        kept: verdict.listings.length,
        bad: got?.bad ?? 0,
        error: failure || verdict.error,
        failures: verdict.failures,
        lowRuns: verdict.lowRuns,
        lastOk: verdict.status === "ok" ? now.toISOString() : (prev?.lastOk ?? null),
      };
      report.push({ source: name, status: status.status, fetched: status.fetched, kept: status.kept, bad: status.bad, seconds: Math.round((Date.now() - started) / 1000), error: status.error });
      return { name, listings: verdict.listings, raw: verdict.listings, status };
    }),
  );

  // a typo in a hand-edited file skips that entry and fails the run loudly; it never blocks the update
  const problems: string[] = [];
  const attempt = <T>(what: string, work: () => T): T | null => {
    try {
      return work();
    } catch (e) {
      problems.push(`${what}: ${(e as Error).message.slice(0, 300)}`);
      return null;
    }
  };
  const manual = o.manual.flatMap((entry, i) => {
    const l = attempt(`manual.json entry ${i + 1}`, () => normalise(handDates(entry) as any, "manual", cities, now));
    return l && isLive(l, now) ? [l] : [];
  });
  const merged = merge([...results.flatMap((r) => r.listings), ...manual], old.events, now);

  // Overrides always win. `"hidden": true` removes an event (removal requests).
  const overrides = new Map<string, Record<string, unknown>>();
  for (const [url, patch] of Object.entries(o.overrides)) {
    const clean = cleanUrl(url);
    if (!clean) problems.push(`overrides.json: "${url}" is not a web address`);
    else overrides.set(linkKey(clean), patch);
  }
  const hidden: Hackathon[] = [];
  const events = sortEvents(
    merged.events.flatMap((event) => {
      const patches: Record<string, unknown>[] = event.links.map((l) => overrides.get(linkKey(l.url))).filter((p) => p !== undefined);
      if (!patches.length) return [event];
      if (patches.some((p) => p.hidden)) return hidden.push(event), []; // a removal works even if the rest of the entry is wrong
      const fixed = attempt(`overrides.json for ${event.links[0]!.url}`, () => {
        const patch = handDates(Object.assign({}, ...patches));
        const next = { ...event, ...patch };
        return Hackathon.parse({ ...next, description: patch.description ?? describe(next) });
      });
      if (!fixed) return [event];
      return isLive(fixed, now) ? [fixed] : [];
    }),
  );

  const status: Status = { updatedAt: now.toISOString(), sources: Object.fromEntries(results.map((r) => [r.name, r.status])) };
  const state: State = {
    // if everything is somehow gone, keep showing what was there
    events: events.length ? events : old.events,
    raw: Object.fromEntries(results.map((r) => [r.name, r.raw])),
    status,
    uncertain: merged.uncertain,
    hidden,
  };
  await store.save(state);

  const enabled = results.filter((r) => r.status.status !== "disabled");
  report.sort((a, b) => a.source.localeCompare(b.source));
  const working = enabled.length === 0 || enabled.some((r) => r.status.status !== "failed");
  return { report, events: state.events, problems, ok: working && problems.length === 0 };
}

/** One full sync with the real sites and database. False when something needs a person. */
export async function runOnce(): Promise<boolean> {
  const store = createStore();
  try {
    await database(); // makes the indexes, which the website on Vercel leaves to this
    const { report, events, problems, ok } = await update({
      store,
      http: createHttp({ contact: process.env.CONTACT_URL }),
      now: new Date(),
      config: readConfig(),
      cities: readCities(),
      manual: readManual(),
      overrides: readOverrides(),
    });
    console.table(report.map(({ error, ...r }) => r));
    for (const r of report) if (r.error) console.log(`${r.source}: ${r.error}`);
    for (const problem of problems) console.error(`PROBLEM ${problem}`);
    console.log(`${events.length} events saved`);
    // shown on the run's page on GitHub
    if (process.env.GITHUB_ACTIONS) console.log(`::notice title=Sync::${events.length} events. ${report.map((r) => `${r.source} ${r.status} ${r.kept}`).join(", ")}`);
    return ok;
  } finally {
    await store.close();
    await closeCache();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!(await runOnce())) process.exitCode = 1;
}
