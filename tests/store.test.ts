/** Real MongoDB and Redis (throwaway, local): needs `mongod` and `redis-server` installed. */
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import { createServer } from "node:net";
import { MongoClient } from "mongodb";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createClient } from "redis";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { merge } from "../src/pipeline/merge.ts";
import { closeCache, createStore, readDetails, readSite, type Store } from "../src/store.ts";
import { listing, NOW } from "./helpers.ts";

const REDIS_PORT = 6399;
let mongo: MongoMemoryReplSet;
let redis: ChildProcess;
let store: Store;
const events = merge([listing({ url: "https://a.org/1" }), listing({ title: "Other Fest", url: "https://a.org/2" })], [], NOW).events;
const status = { updatedAt: NOW.toISOString(), sources: {} };

beforeAll(async () => {
  if (existsSync("/usr/bin/mongod")) process.env.MONGOMS_SYSTEM_BINARY = "/usr/bin/mongod";
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  redis = spawn("redis-server", ["--port", String(REDIS_PORT), "--save", "", "--appendonly", "no"], { stdio: "ignore" });
  process.env.MONGODB_URI = mongo.getUri("hackfreak_test");
  process.env.REDIS_URL = `redis://127.0.0.1:${REDIS_PORT}`;
  const probe = createClient({ url: process.env.REDIS_URL });
  probe.on("error", () => {});
  await probe.connect();
  probe.destroy();
  store = createStore();
});

afterAll(async () => {
  await closeCache();
  await store?.close();
  redis?.kill();
  await mongo?.stop();
});

describe("store", () => {
  it("saves and loads the same events, in order, without duplicates on a second save", async () => {
    const state = { events, raw: { unstop: [listing()] }, status, uncertain: [] };
    await store.save(state);
    await store.save(state);
    const loaded = await store.load();
    expect(loaded.events).toEqual(events);
    expect(loaded.raw.unstop).toEqual([listing()]);
  });

  it("finds one event's details in its platform's listings", async () => {
    const details = { about: "Long story.", themes: [], eligibility: [], prizes: [], schedule: [], participants: null };
    const url = "https://a.org/1";
    await store.save({ events, raw: { unstop: [listing({ url: "https://a.org/0" }), listing({ url, details })] }, status, uncertain: [] });
    expect(await readDetails([{ source: "unstop", url }, { source: "devfolio", url }])).toEqual([{ source: "unstop", url, details }]);
    await store.save({ events, raw: { unstop: [listing()] }, status, uncertain: [] });
  });

  it("never replaces good events with an empty list", async () => {
    await expect(store.save({ events: [], raw: {}, status, uncertain: [] })).rejects.toThrow(/empty/);
    expect((await store.load()).events).toHaveLength(2);
  });

  it("keeps a dated copy for every day, even of events that have since gone", async () => {
    await store.save({ events, raw: {}, status, uncertain: [] });
    const nextDay = { updatedAt: new Date(NOW.getTime() + 86_400_000).toISOString(), sources: {} };
    await store.save({ events: events.slice(0, 1), raw: {}, status: nextDay, uncertain: [] });
    await store.save({ events: events.slice(0, 1), raw: {}, status: nextDay, uncertain: [] });
    const client = new MongoClient(process.env.MONGODB_URI!);
    const rows = await client.db().collection("history").find().toArray();
    // one that is taken out because somebody asked leaves the days kept too
    await store.save({ events: events.slice(0, 1), raw: {}, status: nextDay, uncertain: [], hidden: [events[1]!] });
    expect(await client.db().collection("history").countDocuments({ id: events[1]!.id })).toBe(0);
    await client.close();
    const days = [...new Set(rows.map((r) => r.day))].sort();
    expect(days).toHaveLength(2);
    expect(days.map((day) => rows.filter((r) => r.day === day).length)).toEqual([2, 1]);
    await store.save({ events, raw: {}, status, uncertain: [] });
  });

  it("writes nothing when one event is invalid", async () => {
    const broken = [{ ...events[0]!, links: [] }];
    await expect(store.save({ events: broken, raw: {}, status, uncertain: [] })).rejects.toThrow();
    expect((await store.load()).events).toHaveLength(2);
  });

  it("recovers after the database was unreachable on the very first try", async () => {
    const { MONGODB_URI, REDIS_URL } = process.env;
    delete process.env.REDIS_URL;
    await closeCache();
    process.env.MONGODB_URI = "mongodb://127.0.0.1:1/x?serverSelectionTimeoutMS=300";
    await expect(readSite()).rejects.toThrow();
    process.env.MONGODB_URI = MONGODB_URI;
    expect((await readSite()).events).toHaveLength(2);
    process.env.REDIS_URL = REDIS_URL;
    await closeCache();
  });

  it("does not wait for a Redis that has stopped answering", async () => {
    const { REDIS_URL } = process.env;
    const silent = createServer(() => {}); // accepts, never replies
    await new Promise<void>((done) => silent.listen(0, "127.0.0.1", done));
    process.env.REDIS_URL = `redis://127.0.0.1:${(silent.address() as { port: number }).port}`;
    await closeCache();
    const started = Date.now();
    expect((await readSite()).events).toHaveLength(2);
    expect(Date.now() - started).toBeLessThan(6000);
    await closeCache();
    silent.close();
    process.env.REDIS_URL = REDIS_URL;
  }, 15_000);

  it("keeps serving when the database goes down, then when Redis goes too", async () => {
    expect((await readSite()).events).toHaveLength(2);
    await mongo.stop({ doCleanup: false });
    const redisOnly = createClient({ url: process.env.REDIS_URL! });
    await redisOnly.connect();
    await redisOnly.del("hackfreak:fresh"); // force a database read, which now fails
    redisOnly.destroy();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 60_000); // past the in-memory cache
    expect((await readSite()).events).toHaveLength(2); // last good copy from Redis
    redis.kill();
    vi.setSystemTime(Date.now() + 60_000);
    expect((await readSite()).events).toHaveLength(2); // last good copy from memory
    vi.useRealTimers();
  });
});
