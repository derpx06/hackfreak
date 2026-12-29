/** Teams: for one hackathon, readable by anyone but without names, or everything open and all of your own. */
import type { APIRoute } from "astro";
import { isLive } from "../../../../../src/pipeline/normalise.ts";
import { database, readSite } from "../../../../../src/store.ts";
import { cards, looking, room, theirs, users } from "../../../../../src/teams.ts";
import { NOBODY, own } from "../../../lib/api.ts";

export const GET: APIRoute = async ({ url, locals }) => {
  const me = locals.user;
  const { events } = await readSite();
  const now = new Date();
  const asked = url.searchParams.get("event");
  const event = asked ? events.find((e) => e.id === asked && isLive(e, now)) : null;
  if (asked && !event) return own({ error: "This event has closed." }, 404);
  if (!asked && !me) return NOBODY();
  const db = await database();
  const [mine, found, wanting] = await Promise.all([
    me ? theirs(db, me._id, event?.id) : [],
    looking(db, event ? [event] : events, {}, now, me?._id),
    // those who picked this one: a number only
    event ? users(db).countDocuments({ lookingFor: event.id, adultAt: { $ne: null }, banned: { $ne: true }, ...(me && { _id: { $ne: me._id } }) }) : 0,
  ]);
  const yours = new Set(mine.map((t) => t._id));
  const list = await cards(db, [...mine, ...found.filter((t) => !yours.has(t._id))].slice(0, 200), me, events, now);
  return own({ teams: list, wanting, room: event ? room(event) : 0 });
};
