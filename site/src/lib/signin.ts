/** Where Google and GitHub send people back to: sign them in, or connect the account to the one they are in. */
import type { APIRoute } from "astro";
import { authConfig, finishSignIn, handOff, isChallenge, link, safePath, SESSION_DAYS, signIn, signOut, type Provider } from "../../../src/auth.ts";
import { database } from "../../../src/store.ts";

export const callback = (provider: Provider): APIRoute => async ({ url, cookies, redirect, locals }) => {
  const auth = authConfig();
  if (!auth?.[provider]) return new Response(null, { status: 404 });
  let started: string[] = [];
  try {
    started = cookies.get("signin")?.json() ?? [];
  } catch {
    // a mangled cookie is the same as none
  }
  cookies.delete("signin", { path: "/auth" });
  const [state, verifier, next, from, connect, app] = started;
  const code = url.searchParams.get("code");
  const forApp = isChallenge(app);
  const failed = () => forApp ? redirect("hackzy://signed-in?failed=1") : redirect(`${locals.user ? "/profile" : "/signin"}?said=signinfailed`);
  if (!code || !state || !verifier || from !== provider || url.searchParams.get("state") !== state) return failed();

  let who;
  try {
    who = await finishSignIn(auth, code, verifier, provider);
  } catch (e) {
    console.error(`sign-in failed: ${(e as Error).message}`);
    return failed();
  }
  const db = await database();
  if (forApp) {
    // the browser stays signed out: only the app gets in
    try {
      return redirect(`hackzy://signed-in?code=${await handOff(db, who, app)}`);
    } catch (e) {
      console.error(`sign-in refused: ${(e as Error).message}`);
      return failed();
    }
  }
  const to = new URL(safePath(next, "/people"), "http://site.invalid");

  if (connect && locals.user) {
    to.searchParams.set("said", await link(db, locals.user, who));
    return redirect(to.pathname + to.search);
  }

  const old = cookies.get("session")?.value;
  if (old) await signOut(db, old);
  let session;
  try {
    session = await signIn(db, who);
  } catch (e) {
    console.error(`sign-in refused: ${(e as Error).message}`);
    return failed();
  }
  cookies.set("session", session.token, { path: "/", httpOnly: true, sameSite: "lax", secure: auth.secure, maxAge: SESSION_DAYS * 86_400 });
  const path = to.pathname + to.search;
  return redirect(session.user.adultAt ? path : `/profile?next=${encodeURIComponent(path)}`);
};
