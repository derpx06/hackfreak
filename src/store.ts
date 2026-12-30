/**
 * Events, the Redis cache and the hand-edited files are read and written only here.
 * People and teams (auth.ts, teams.ts) use the database connection made here.
 */
import { readFileSync } from "node:fs";
import { MongoClient, type Db } from "mongodb";
import { createClient } from "redis";
import { Hackathon, Listing, SourceStatus, type Details, type SourceConfig, type Status } from "./schema.ts";

const file = <T>(path: string): T => {
  try {
    return JSON.parse(readFileSync(`${process.env.DATA_ROOT ?? process.cwd()}/${path}`, "utf8"));
  } catch (e) {
    throw new Error(`cannot read ${path}: ${(e as Error).message}`);
  }
};
export const readConfig = () => file<SourceConfig>("config/sources.json");
export const readSiteConfig = () => file<{ name: string; tagline: string; repoUrl: string | null }>("config/site.json");
export const readCities = () => file<Record<string, string>>("config/cities.json");
export const readManual = () => file<Record<string, unknown>[]>("data/manual.json");
export const readOverrides = () => file<Record<string, Record<string, unknown>>>("data/overrides.json");

export type State = {
  events: Hackathon[];
  raw: Record<string, Listing[]>;
  status: Status | null;
  uncertain: { title: string; links: string[] }[];
  /** Taken out because somebody asked. */
  hidden?: Hackathon[];
};
export type Store = { load(): Promise<State>; save(state: State): Promise<void>; close(): Promise<void> };
export type Site = { events: Hackathon[]; status: Status | null };

type Doc = Record<string, any> & { _id: string };

function mongo() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is missing. Set it in .env (see .env.example).");
  const client = new MongoClient(uri, {
    serverSelectionTimeoutMS: 5000,
    // on Vercel many copies of the site may run at once, and a free database allows 500 connections in all
    ...(process.env.VERCEL && { maxPoolSize: 5, maxIdleTimeMS: 60_000 }),
  });
  const db = client.db(process.env.MONGODB_DB || undefined);
  return { client, db, events: db.collection<Doc>("events"), raw: db.collection<Doc>("raw"), history: db.collection<Doc>("history"), meta: db.collection<Doc>("meta") };
}

/** Invalid documents (hand edits, old shapes) are dropped, not shown. */
const valid = <T>(schema: { safeParse(v: unknown): { success: boolean; data?: T } }, docs: unknown[]): T[] =>
  docs.flatMap((d) => {
    const r = schema.safeParse(d);
    return r.success ? [r.data!] : [];
  });
const toEvents = (docs: Doc[]) => valid<Hackathon>(Hackathon, docs.map(({ _id, order, ...e }) => e));
const toStatus = (doc: Doc | null): Status | null =>
  doc ? { updatedAt: doc.updatedAt, sources: Object.fromEntries(Object.entries(doc.sources).map(([k, v]) => [k, SourceStatus.parse(v)])) } : null;

const indiaDay = (iso: string) => new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 10);

export function createStore(): Store {
  const { client, events, raw, history, meta } = mongo();
  return {
    async load() {
      const [docs, rawDocs, status, uncertain] = await Promise.all([
        events.find({}, { sort: { order: 1 } }).toArray(),
        raw.find().toArray(),
        meta.findOne({ _id: "status" }),
        meta.findOne({ _id: "uncertain" }),
      ]);
      return {
        events: toEvents(docs),
        raw: Object.fromEntries(rawDocs.map((d) => [d._id, valid<Listing>(Listing, d.listings)])),
        status: toStatus(status),
        uncertain: uncertain?.pairs ?? [],
      };
    },

    /** All or nothing: readers never see half an update, and a good list is never replaced by an empty one. */
    async save(state) {
      for (const e of state.events) Hackathon.parse(e);
      await client.withSession((session) =>
        session.withTransaction(async () => {
          if (!state.events.length && (await events.countDocuments({}, { session })))
            throw new Error("refusing to replace existing events with an empty list");
          if (state.events.length)
            await events.bulkWrite(
              state.events.map((e, order) => ({ replaceOne: { filter: { _id: e.id }, replacement: { _id: e.id, ...e, order }, upsert: true } })),
              { session },
            );
          await events.deleteMany({ _id: { $nin: state.events.map((e) => e.id) } }, { session });
          // a copy per day that is never deleted; a later sync on the same day updates it
          if (state.status && state.events.length) {
            const day = indiaDay(state.status.updatedAt);
            await history.bulkWrite(
              state.events.map((e) => ({ replaceOne: { filter: { _id: `${day}:${e.id}` }, replacement: { _id: `${day}:${e.id}`, day, ...e }, upsert: true } })),
              { session },
            );
          }
          // removed on request: also from the days kept, which the community reads
          if (state.hidden?.length) await history.deleteMany({ $or: [{ id: { $in: state.hidden.map((e) => e.id) } }, { "links.url": { $in: state.hidden.flatMap((e) => e.links.map((l) => l.url)) } }] }, { session });
          for (const [name, listings] of Object.entries(state.raw))
            await raw.replaceOne({ _id: name }, { listings }, { upsert: true, session });
          if (state.status) await meta.replaceOne({ _id: "status" }, { ...state.status }, { upsert: true, session });
          await meta.replaceOne({ _id: "uncertain" }, { pairs: state.uncertain }, { upsert: true, session });
        }),
      );
      await cacheWrite({ events: state.events, status: state.status });
    },

    async close() {
      await client.close();
    },
  };
}

// ---- cache: memory (30 s) -> Redis (5 min) -> MongoDB, falling back to the last good copy ----

const FRESH = "hackfreak:fresh";
const LAST_GOOD = "hackfreak:last-good";
// fail fast when Redis is down instead of queueing: MongoDB can answer
const newRedis = () =>
  createClient({ url: process.env.REDIS_URL, disableOfflineQueue: true, socket: { connectTimeout: 1000, reconnectStrategy: (n) => Math.min(n * 500, 10_000) } });
let redisClient: Promise<ReturnType<typeof newRedis>> | null = null;
let memo: { at: number; site: Site } | null = null;
let reader: ReturnType<typeof mongo> | null = null;

async function redis() {
  if (!process.env.REDIS_URL) return null;
  redisClient ??= (async () => {
    const c = newRedis();
    c.on("error", () => {});
    await Promise.race([c.connect().catch(() => {}), new Promise((r) => setTimeout(r, 1500))]);
    return c;
  })();
  const c = await redisClient;
  return c?.isReady ? c : null;
}

/** A cache that stops answering must not take the site down with it. */
function quick<T>(work: Promise<T> | undefined): Promise<T | undefined> {
  if (!work) return Promise.resolve(undefined);
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => (timer = setTimeout(() => reject(new Error("redis did not answer")), 1000)));
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

const cacheGet = async (key: string): Promise<Site | null> => {
  try {
    const value = await quick((await redis())?.get(key));
    return value ? (JSON.parse(value) as Site) : null;
  } catch {
    return null;
  }
};

async function cacheWrite(site: Site) {
  try {
    const c = await redis();
    const body = JSON.stringify(site);
    await quick(c?.set(FRESH, body, { expiration: { type: "EX", value: 300 } }));
    await quick(c?.set(LAST_GOOD, body));
  } catch (e) {
    console.warn(`cache not refreshed: ${(e as Error).message}`);
  }
}

/** What the website shows. */
export async function readSite(): Promise<Site> {
  if (memo && Date.now() - memo.at < 30_000) return memo.site;
  let site = await cacheGet(FRESH);
  if (!site) {
    try {
      reader ??= mongo();
      const [docs, status] = await Promise.all([reader.events.find({}, { sort: { order: 1 } }).toArray(), reader.meta.findOne({ _id: "status" })]);
      site = { events: toEvents(docs), status: toStatus(status) };
      if (site.events.length) await cacheWrite(site);
    } catch (e) {
      // a client that failed to connect stays broken: start a new one next time
      reader?.client.close().catch(() => {});
      reader = null;
      site = (await cacheGet(LAST_GOOD)) ?? memo?.site ?? null;
      console.error(`database unavailable${site ? ", serving the last good copy" : ""}: ${(e as Error).message}`);
      if (!site) throw e;
    }
  }
  memo = { at: Date.now(), site };
  return site;
}

/**
 * The long text stays with each platform's own listing: it is too big for the list cache and the daily history.
 * A page without it is still a useful page, so a failure here is only logged.
 */
export async function readDetails(links: Hackathon["links"]): Promise<{ source: string; url: string; details: Details }[]> {
  try {
    reader ??= mongo();
    const { raw } = reader;
    const found = await Promise.all(
      links.map(async ({ source, url }) => {
        const doc = await raw.findOne({ _id: source }, { projection: { listings: { $elemMatch: { url } } } });
        const [listing] = valid<Listing>(Listing, doc?.listings ?? []);
        return listing?.details ? [{ source, url, details: listing.details }] : [];
      }),
    );
    return found.flat();
  } catch (e) {
    console.error(`details not loaded: ${(e as Error).message}`);
    return [];
  }
}

// ---- people and teams: never cached, and apart from the event reader, which drops its client on any failure ----

let people: Promise<{ client: MongoClient; db: Db }> | null = null;

export async function database(): Promise<Db> {
  people ??= (async () => {
    const { client, db } = mongo();
    try {
      // on Vercel a new copy starts often; there the sync, which always comes first, has made them already
      if (!process.env.VERCEL) await Promise.all([
        db.collection("sessions").createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
        // one team per person per event, held by the database so that two clicks at once cannot break it
        db.collection("teams").createIndex({ event: 1, members: 1 }, { unique: true }),
        // one account per Google or GitHub identity
        db.collection("users").createIndex({ google: 1 }, { unique: true, partialFilterExpression: { google: { $type: "string" } } }),
        db.collection("users").createIndex({ "github.id": 1 }, { unique: true, partialFilterExpression: { "github.id": { $type: "number" } } }),
        db.collection("messages").createIndex({ chat: 1, at: 1 }),
        db.collection("messages").createIndex({ to: 1, read: 1 }),
        db.collection("messages").createIndex({ from: 1, at: -1 }),
        db.collection("messages").createIndex({ to: 1, at: -1 }),
        db.collection("links").createIndex({ users: 1 }),
        db.collection("links").createIndex({ to: 1, status: 1 }),
        db.collection("blocks").createIndex({ by: 1 }),
        db.collection("blocks").createIndex({ user: 1 }),
        db.collection("teams").createIndex({ members: 1 }),
        db.collection("teams").createIndex({ owner: 1 }),
        db.collection("teams").createIndex({ "invites.user": 1 }),
        db.collection("teams").createIndex({ "requests.user": 1 }),
        db.collection("teams").createIndex({ declined: 1 }),
        db.collection("handoffs").createIndex({ expires: 1 }, { expireAfterSeconds: 0 }),
        db.collection("posts").createIndex({ to: 1, at: -1 }),
        db.collection("posts").createIndex({ user: 1 }),
        db.collection("posts").createIndex({ event: 1, at: -1 }),
        db.collection("going").createIndex({ event: 1 }),
        db.collection("going").createIndex({ user: 1 }),
        // rooms and reviews need hackathons that have left the list
        db.collection("history").createIndex({ id: 1, day: -1 }),
        db.collection("history").createIndex({ startsAt: 1 }),
        db.collection("votes").createIndex({ event: 1 }),
        db.collection("comments").createIndex({ event: 1, at: -1 }),
      ]);
    } catch (e) {
      await client.close().catch(() => {});
      throw e;
    }
    return { client, db };
  })().catch((e) => {
    people = null;
    throw e;
  });
  return (await people).db;
}

export async function closeCache() {
  memo = null;
  const c = await redisClient;
  redisClient = null;
  c?.destroy();
  await reader?.client.close();
  reader = null;
  await (await people)?.client.close();
  people = null;
}
