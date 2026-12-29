/** Votes and comment counts for every event that has any: for the cards. */
import type { APIRoute } from "astro";
import { database } from "../../../../../src/store.ts";
import { tally } from "../../../../../src/talk.ts";
import { own } from "../../../lib/api.ts";

let kept: { at: number; body: unknown } | null = null;
export const GET: APIRoute = async () => {
  // asked for by every phone that opens the app, so it is counted at most every 20 seconds
  if (!kept || Date.now() - kept.at > 20_000) kept = { at: Date.now(), body: await tally(await database()) };
  return own(kept.body);
};
