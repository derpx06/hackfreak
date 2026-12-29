/** The app trades its one-time code for a session, and ends it here. */
import type { APIRoute } from "astro";
import { authConfig, signOut, takeOver } from "../../../../../src/auth.ts";
import { database } from "../../../../../src/store.ts";
import { body, own } from "../../../lib/api.ts";

export const POST: APIRoute = async ({ request }) => {
  const sent = authConfig() && (await body(request));
  const token = sent ? await takeOver(await database(), sent.code, sent.verifier) : null;
  return token ? own({ token }) : own({ error: "Sign in did not finish. Please try again." }, 400);
};

export const DELETE: APIRoute = async ({ request, locals }) => {
  if (locals.user) await signOut(await database(), request.headers.get("authorization")!.slice(7));
  return own({});
};
