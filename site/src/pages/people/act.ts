import type { APIRoute } from "astro";
import { authConfig, safePath } from "../../../../src/auth.ts";
import { reach } from "../../../../src/people.ts";
import { database, readSite } from "../../../../src/store.ts";

/** Every button about another person posts here and comes back to the page it was on. */
export const POST: APIRoute = async ({ request, locals, redirect }) => {
  if (!authConfig()) return new Response(null, { status: 404 });
  const sent = await request.formData().catch(() => null);
  if (!sent) return new Response("Bad request", { status: 400 });
  const form = Object.fromEntries(sent);
  const back = new URL(safePath(form.back, "/people"), "http://site.invalid");
  const said = locals.user ? await reach(await database(), locals.user, form, (await readSite()).events) : "signin";
  if (said === "profile") return redirect(`/profile?next=${encodeURIComponent(back.pathname)}`, 303);
  // a message that went through needs no notice: it is there to see
  if (said === "sent") return redirect(`${back.pathname}#end`, 303);
  if (said === "connected" && form.do === "yes") return redirect(`/messages/${encodeURIComponent(String(form.user))}#end`, 303);
  // neither of you can see the other's pages now
  if (said === "blocked" || said === "reported") return redirect(`/messages?said=${said}`, 303);
  back.searchParams.set("said", said);
  return redirect(back.pathname + back.search + (back.pathname.startsWith("/event/") ? "#teams" : ""), 303);
};
