import type { APIRoute } from "astro";
import { isLive } from "../../../../src/pipeline/normalise.ts";
import { readSite } from "../../../../src/store.ts";
import { calendar } from "../../lib/view.ts";

export const GET: APIRoute = async ({ params, url }) => {
  const { events } = await readSite();
  const e = events.find((x) => x.id === params.id && isLive(x, new Date()));
  const file = e && calendar(e, new URL(`/event/${e.id}`, process.env.SITE_URL ?? url.origin).href);
  if (!file) return new Response("No deadline to add.", { status: 404 });
  return new Response(file, { headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": `attachment; filename="${e.id}.ics"` } });
};
