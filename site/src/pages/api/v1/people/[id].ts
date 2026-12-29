/** One person's profile, as far as this viewer may see it, and what stands between the two. */
import type { APIRoute } from "astro";
import { canChat, links, pair, visible } from "../../../../../../src/people.ts";
import { isLive } from "../../../../../../src/pipeline/normalise.ts";
import { database, readSite } from "../../../../../../src/store.ts";
import { teams } from "../../../../../../src/teams.ts";
import { brief, NOBODY, own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ params, locals }) => {
  const me = locals.user;
  if (!me) return NOBODY();
  const { events } = await readSite();
  const now = new Date();
  const db = await database();
  const them = await visible(db, me, params.id ?? "", events, now);
  if (!them) return own({ error: "This profile is not available." }, 404);
  const self = them._id === me._id;
  const link = self ? null : await links(db).findOne({ _id: pair(me._id, them._id) });
  // contact links pass only between people on the same team, as on the website
  const teammate = !self && !!(await teams(db).findOne({ members: { $all: [me._id, them._id] } }));
  return own({
    ...brief(them), about: them.about ?? null, linkedin: them.linkedin ?? null, github: them.github ?? null, contact: teammate ? them.contact : null, self,
    lookingFor: (them.lookingFor ?? []).filter((id) => events.some((e) => e.id === id && isLive(e, now))),
    chat: !self && !!(await canChat(db, me, them._id)),
    // "asked": your hello waits for them; "asks": theirs waits for you
    hello: link?.status === "pending" ? (link.from === me._id ? "asked" : "asks") : null, note: link?.status === "pending" && link.to === me._id ? link.note : "",
  });
};
