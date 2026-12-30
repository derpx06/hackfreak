/** One person's profile, as far as this viewer may see it, and what stands between the two. */
import type { APIRoute } from "astro";
import { canChat, links, pair, visible } from "../../../../../../src/people.ts";
import { isLive } from "../../../../../../src/pipeline/normalise.ts";
import { database, readSite } from "../../../../../../src/store.ts";
import { teams } from "../../../../../../src/teams.ts";
import { lacks, more } from "../../../../../../src/shapes.ts";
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
  // your teams that could take them, and theirs that wait for your yes
  const [yours, theirs] = self ? [[], []] : await Promise.all([teams(db).find({ owner: me._id, members: { $ne: them._id }, refused: { $ne: them._id } }).toArray(), teams(db).find({ owner: them._id, "invites.user": me._id }).toArray()]);
  const open = new Set(events.filter((e) => isLive(e, now)).map((e) => e.id));
  return own({
    ...brief(them), about: them.about ?? them.github?.bio ?? null, time: them.time ?? null, ...more(them), site: them.site ?? null, open: !!them.open, linkedin: them.linkedin ?? null, github: them.github ?? null, contact: teammate ? them.contact : null, self,
    ...(self && { lacks: lacks(them) }),
    lookingFor: (them.lookingFor ?? []).filter((id) => events.some((e) => e.id === id && isLive(e, now))),
    chat: !self && !!(await canChat(db, me, them._id)),
    // "asked": your hello waits for them; "asks": theirs waits for you; "declined": they said no to yours
    hello: link?.status === "pending" ? (link.from === me._id ? "asked" : "asks") : link?.status === "declined" && link.from === me._id ? "declined" : null, note: link?.status === "pending" && link.to === me._id ? link.note : "",
    yours: yours.filter((t) => open.has(t.event)).flatMap((t) => {
      const state = t.invites?.some((i) => i.user === them._id) ? ("invited" as const) : t.requests.some((r) => r.user === them._id) ? ("asks" as const) : t.spots > 0 ? ("open" as const) : null;
      return state ? [{ team: t._id, event: t.event, eventTitle: t.eventTitle, state, note: t.requests.find((r) => r.user === them._id)?.note ?? "" }] : [];
    }),
    invites: theirs.map((t) => ({ team: t._id, eventTitle: t.eventTitle, note: t.invites!.find((i) => i.user === me._id)!.note })),
  });
};
