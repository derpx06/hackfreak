/** The community's posts, a page at a time, and the hackathons talked about most. */
import type { APIRoute } from "astro";
import { rooms, wall } from "../../../../../../src/community.ts";
import { isLive } from "../../../../../../src/pipeline/normalise.ts";
import { database, readSite } from "../../../../../../src/store.ts";
import { NOBODY, own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ url, locals }) => {
  const me = locals.user;
  if (!me) return NOBODY();
  const asked = (name: string) => (url.searchParams.get(name) ?? "").slice(0, 100);
  const db = await database();
  const now = new Date();
  const front = !asked("before") && !asked("event");
  const [page, busy] = await Promise.all([
    wall(db, me, { topic: asked("topic"), event: asked("event"), before: asked("before"), top: asked("by") === "top" }, now),
    front ? readSite().then(({ events }) => rooms(db, me, new Set(events.filter((e) => isLive(e, now)).map((e) => e.id)))) : [],
  ]);
  return own({ ...page, rooms: busy });
};
