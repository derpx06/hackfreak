/** One event's votes and comments. */
import type { APIRoute } from "astro";
import { database } from "../../../../../../src/store.ts";
import { talk } from "../../../../../../src/talk.ts";
import { own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ params, locals }) => own(await talk(await database(), locals.user, params.id ?? ""));
