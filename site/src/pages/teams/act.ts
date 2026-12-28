import type { APIRoute } from "astro";
import { authConfig, safePath } from "../../../../src/auth.ts";
import { database, readSite } from "../../../../src/store.ts";
import { act } from "../../../../src/teams.ts";

/** Every team button posts here and comes back to the page it was on. */
export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!authConfig()) return new Response(null, { status: 404 });
  const sent = await request.formData().catch(() => null);
  if (!sent) return new Response("Bad request", { status: 400 });
  const form = Object.fromEntries(sent);
  const back = new URL(safePath(form.back, "/my-teams"), "http://site.invalid");
  // never on to Google from here: the content security policy stops a form that leaves the site
  const said = locals.user ? await act(await database(), locals.user, form, (await readSite()).events) : "signin";
  if (said === "profile") return redirect(`/profile?next=${encodeURIComponent(back.pathname)}`, 303);
  back.searchParams.set("said", said);
  return redirect(back.pathname + back.search + (back.pathname.startsWith("/event/") ? "#teams" : ""), 303);
};
