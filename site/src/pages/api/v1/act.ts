/** Everything a signed-in person does: say hi, answer, message, block, report, vote and comment. */
import type { APIRoute } from "astro";
import { reach } from "../../../../../src/people.ts";
import { database, readSite } from "../../../../../src/store.ts";
import { speak } from "../../../../../src/talk.ts";
import { act, SAID, type Said } from "../../../../../src/teams.ts";
import { body, NOBODY, own } from "../../../lib/api.ts";

const TALK: Record<string, string> = { voted: "", commented: "Posted.", removed: "Comment deleted.", flagged: "Reported. Thank you.", empty: "Write something first: up to 500 characters, without links.", gone: "That is no longer there." };
const FINE = new Set(["voted", "commented", "removed", "flagged", "hi", "unhi", "connected", "no", "sent", "blocked", "unblocked", "reported", "looking", "notlooking", "joined", "refused"]);

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return NOBODY();
  const sent = await body(request);
  if (!sent) return own({ error: "Bad request" }, 400);
  const db = await database();
  const { events } = await readSite();
  const what = String(sent.do);
  const talking = ["vote", "comment", "uncomment", "flag"].includes(what);
  const said = talking ? await speak(db, locals.user, sent, events) : what === "join" || what === "refuse" ? await act(db, locals.user, sent, events) : await reach(db, locals.user, sent, events);
  return own({ said, fine: FINE.has(said), text: (talking ? TALK[said] : undefined) ?? SAID[said as Said] });
};
