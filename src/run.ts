/** `npm run update`: fetch, validate, clean, guard, merge, apply hand fixes, save. */
import { pathToFileURL } from "node:url";
import { dayOnly, toIso } from "./lib/dates.ts";
import { Blocked, createHttp, type Http } from "./lib/http.ts";
import type { Source } from "./lib/source.ts";
import { guard } from "./pipeline/guard.ts";
import { linkKey, merge, sortEvents } from "./pipeline/merge.ts";
import { describe, isHackathon, isLive, normalise, type Cities } from "./pipeline/normalise.ts";
import { Hackathon, type Listing, type SourceConfig, type SourceStatus, type Status } from "./schema.ts";
import { closeCache, createStore, readCities, readConfig, readManual, readOverrides, type State, type Store } from "./store.ts";

export const loadSource = async (name: string): Promise<Source> => (await import(`./sources/${name}.ts`)).default;

export type Row = { source: string; status: string; fetched: number; kept: number; bad: number; seconds: number; error: string | null };

/** Fetch and clean one source. Throws if the source as a whole cannot be trusted. */
export async function collect(name: string, source: Source, http: Http, now: Date, cities: Cities, old: Listing[]) {
  const ctx = { http, now, previous: new Map(old.map((l) => [l.url, l])) };
  const rows = await source.list(ctx);
  const listings = new Map<string, Listing>();
  let bad = 0;
  let firstError = "";
  for (const row of rows) {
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
      const kept = (old.raw[name] ?? []).filter((l) => isLive(l, now));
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

  const manual = o.manual.map((entry) => normalise(handDates(entry) as any, "manual", cities, now)).filter((l) => isLive(l, now));
  const merged = merge([...results.flatMap((r) => r.listings), ...manual], old.events, now);

  // Overrides always win. `"hidden": true` removes an event (removal requests).
  const overrides = new Map(Object.entries(o.overrides).map(([url, patch]) => [linkKey(url), handDates(patch)]));
  const events = sortEvents(
    merged.events.flatMap((event) => {
      const patches = event.links.flatMap((l) => overrides.get(linkKey(l.url)) ?? []);
      if (!patches.length) return [event];
      const patch = Object.assign({}, ...patches);
      if (patch.hidden) return [];
      const fixed = { ...event, ...patch };
      const result = Hackathon.safeParse({ ...fixed, description: patch.description ?? describe(fixed) });
      if (!result.success) throw new Error(`overrides.json gives an invalid event for ${event.links[0]!.url}: ${result.error.issues[0]?.path.join(".")}`);
      return isLive(result.data, now) ? [result.data] : [];
    }),
  );

  const status: Status = { updatedAt: now.toISOString(), sources: Object.fromEntries(results.map((r) => [r.name, r.status])) };
  const state: State = {
    // if everything is somehow gone, keep showing what was there
    events: events.length ? events : old.events,
    raw: Object.fromEntries(results.map((r) => [r.name, r.raw])),
    status,
    uncertain: merged.uncertain,
  };
  await store.save(state);

  const enabled = results.filter((r) => r.status.status !== "disabled");
  report.sort((a, b) => a.source.localeCompare(b.source));
  return { report, events: state.events, ok: enabled.length === 0 || enabled.some((r) => r.status.status !== "failed") };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const store = createStore();
  try {
    const { report, events, ok } = await update({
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
    console.log(`${events.length} events saved`);
    if (!ok) process.exitCode = 1;
  } finally {
    await store.close();
    await closeCache();
  }
}
