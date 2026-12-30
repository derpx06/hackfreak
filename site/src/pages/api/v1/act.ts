/** Everything a signed-in person does: say hi, answer, message, block, report, run a team, vote, comment and post. */
import type { APIRoute } from "astro";
import { share } from "../../../../../src/community.ts";
import { reach } from "../../../../../src/people.ts";
import { database, readSite } from "../../../../../src/store.ts";
import { speak } from "../../../../../src/talk.ts";
import { act, SAID, type Said } from "../../../../../src/teams.ts";
import { body, NOBODY, own } from "../../../lib/api.ts";

const TALK: Record<string, string> = { voted: "", commented: "Posted.", removed: "Comment deleted.", flagged: "Reported. Thank you.", empty: "Write something first: up to 500 characters, without links.", gone: "That is no longer there.",
  posted: "Posted.", replied: "", liked: "", best: "Marked as the best answer.", notbest: "", badlink: "That link cannot be used. Use GitHub, Devfolio, Devpost, YouTube, Figma or a site on Vercel, Netlify or GitHub Pages.", unposted: "Deleted.", emptypost: "Write something first: up to 1,000 characters, without links." };
const FINE = new Set(["posted", "replied", "liked", "unposted", "best", "notbest", "voted", "commented", "removed", "flagged", "hi", "unhi", "connected", "no", "sent", "blocked", "unblocked", "reported", "looking", "notlooking", "joined", "refused",
  "created", "asked", "cancelled", "accepted", "declined", "left", "shut", "reopened", "deleted", "invited", "uninvited"]);
const TEAM = new Set(["create", "request", "cancel", "leave", "accept", "decline", "remove", "close", "open", "delete", "uninvite", "join", "refuse"]);

export const POST: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return NOBODY();
  const sent = await body(request);
  if (!sent) return own({ error: "Bad request" }, 400);
  const db = await database();
  const { events } = await readSite();
  const what = String(sent.do);
  const talking = ["vote", "comment", "uncomment", "flag"].includes(what);
  const posting = ["post", "reply", "like", "best", "unpost", "flagpost", "blockauthor"].includes(what);
  const said = posting ? await share(db, locals.user, sent, events) : talking ? await speak(db, locals.user, sent, events) : TEAM.has(what) ? await act(db, locals.user, sent, events) : await reach(db, locals.user, sent, events);
  return own({ said, fine: FINE.has(said), text: (talking || posting ? TALK[said] : undefined) ?? SAID[said as Said] });
};
