import type { APIRoute } from "astro";
import { readSite } from "../../../src/store.ts";

const STALE = 36 * 3_600_000; // two missed syncs and a bit

/** For an uptime monitor: 503 when the daily sync has stopped. */
export const GET: APIRoute = async () => {
  const { events, status } = await readSite();
  const age = status ? Date.now() - Date.parse(status.updatedAt) : Infinity;
  const ok = age < STALE && events.length > 0;
  const failing = Object.entries(status?.sources ?? {}).filter(([, s]) => s.status === "failed" || s.status === "held").map(([name]) => name);
  return Response.json({ ok, updatedAt: status?.updatedAt ?? null, events: events.length, failing }, { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } });
};
