/** One post and its replies. */
import type { APIRoute } from "astro";
import { thread } from "../../../../../../src/community.ts";
import { database } from "../../../../../../src/store.ts";
import { NOBODY, own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ params, locals }) => {
  if (!locals.user) return NOBODY();
  const found = await thread(await database(), locals.user, params.id ?? "");
  return found ? own(found) : own({ error: "This post is no longer there." }, 404);
};
