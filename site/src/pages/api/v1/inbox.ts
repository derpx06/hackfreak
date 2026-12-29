/** Chats, and what waits for an answer: hellos, invites and people asking to join. */
import type { APIRoute } from "astro";
import { chats, waiting } from "../../../../../src/people.ts";
import { database } from "../../../../../src/store.ts";
import { brief, NOBODY, own } from "../../../lib/api.ts";

export const GET: APIRoute = async ({ locals }) => {
  const me = locals.user;
  if (!me) return NOBODY();
  const db = await database();
  const [open, asked] = await Promise.all([chats(db, me), waiting(db, me)]);
  return own({
    invites: asked.invites.map((t) => ({ ...brief(t.them), team: t._id, event: t.event, eventTitle: t.eventTitle, building: t.building, note: t.note })),
    requests: asked.requests.map((t) => ({ ...brief(t.them), team: t._id, event: t.event, eventTitle: t.eventTitle, note: t.note })),
    hellos: asked.hellos.map((h) => ({ ...brief(h.them), note: h.note, at: h.at })),
    chats: open.map(({ them, last, unread }) => ({ ...brief(them), unread, last: last && { text: last.text, at: last.at, mine: last.from === me._id } })),
  });
};
