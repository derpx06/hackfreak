/** The long story of one event, merged from what each platform says, as the event page shows it. */
import type { APIRoute } from "astro";
import { isLive } from "../../../../../../src/lib/live.ts";
import { readDetails, readSite } from "../../../../../../src/store.ts";
import { json } from "../../../../lib/api.ts";
import { story } from "../../../../lib/view.ts";

export const GET: APIRoute = async ({ request, params }) => {
  const { events } = await readSite();
  const e = events.find((x) => x.id === params.id && isLive(x, new Date()));
  if (!e) return json(request, { error: "This event has closed or moved." }, 404);
  return json(request, story(await readDetails(e.links)));
};
