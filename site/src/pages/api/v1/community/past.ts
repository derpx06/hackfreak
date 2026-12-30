/** Hackathons that have begun or ended, by name, to review one. */
import type { APIRoute } from "astro";
import { past } from "../../../../../../src/community.ts";
import { database } from "../../../../../../src/store.ts";
import { NOBODY, own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ url, locals }) => (locals.user ? own({ events: await past(await database(), url.searchParams.get("q") ?? "") }) : NOBODY());
