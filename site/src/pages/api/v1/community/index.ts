/** The community's posts, a page at a time, with the rooms to walk into, or the one room asked for. */
import type { APIRoute } from "astro";
import { room, rooms, wall } from "../../../../../../src/community.ts";
import { database, readSite } from "../../../../../../src/store.ts";
import { NOBODY, own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ url, locals }) => {
  const me = locals.user;
  if (!me) return NOBODY();
  const asked = (name: string) => (url.searchParams.get(name) ?? "").slice(0, 200);
  const db = await database();
  const now = new Date();
  const event = asked("event");
  const first = !asked("before");
  const { events } = first ? await readSite() : { events: [] };
  const [page, all, one] = await Promise.all([
    wall(db, me, { topic: asked("topic"), event, before: asked("before"), top: asked("by") === "top" }, now),
    first && !event ? rooms(db, me, events, now) : [],
    first && event ? room(db, me, event, events) : null,
  ]);
  return own({ ...page, rooms: all, room: one });
};
