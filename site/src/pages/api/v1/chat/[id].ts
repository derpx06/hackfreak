/** The messages with one person, oldest first. Reading them marks them read. */
import type { APIRoute } from "astro";
import { thread } from "../../../../../../src/people.ts";
import { database } from "../../../../../../src/store.ts";
import { brief, NOBODY, own } from "../../../../lib/api.ts";

export const GET: APIRoute = async ({ params, locals }) => {
  const me = locals.user;
  if (!me) return NOBODY();
  const found = await thread(await database(), me, params.id ?? "");
  if (!found) return own({ error: "This chat is not open." }, 404);
  return own({ them: brief(found.them), messages: found.messages.map((m) => ({ id: m._id, text: m.text, at: m.at, mine: m.from === me._id })) });
};
