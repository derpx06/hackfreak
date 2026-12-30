/** People looking for a team, best fit first. */
import type { APIRoute } from "astro";
import { people } from "../../../../../../src/people.ts";
import { database, readSite } from "../../../../../../src/store.ts";
import { brief, NOBODY, own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ url, locals }) => {
  if (!locals.user) return NOBODY();
  const asked = (name: string) => (url.searchParams.get(name) ?? "").slice(0, 100);
  const found = await people(await database(), locals.user, (await readSite()).events, { event: asked("event"), role: asked("role"), skill: asked("skill"), place: asked("place"), q: asked("q"), by: asked("by") });
  return own({ people: found.slice(0, 100).map(({ user, reasons, events, km, hello }) => ({ ...brief(user), reasons, events, km, hello })) });
};
