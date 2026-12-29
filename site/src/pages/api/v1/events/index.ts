/** Every open event at once: the app filters on the phone, so it works offline and never sends a location. */
import type { APIRoute } from "astro";
import { isLive } from "../../../../../../src/lib/live.ts";
import { readConfig, readSite } from "../../../../../../src/store.ts";
import { json } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ request }) => {
  const { events, status } = await readSite();
  const now = new Date();
  const platforms = Object.fromEntries(Object.entries(readConfig()).map(([id, c]) => [id, { name: c.name }]));
  return json(request, { updatedAt: status?.updatedAt ?? null, platforms, events: events.filter((e) => isLive(e, now)) });
};
