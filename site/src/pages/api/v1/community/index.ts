/** The community's posts, a page at a time. */
import type { APIRoute } from "astro";
import { wall } from "../../../../../../src/community.ts";
import { database } from "../../../../../../src/store.ts";
import { NOBODY, own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ url, locals }) =>
  locals.user ? own(await wall(await database(), locals.user, (url.searchParams.get("before") ?? "").slice(0, 40))) : NOBODY();
