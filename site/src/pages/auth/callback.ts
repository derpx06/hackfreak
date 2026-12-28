import type { APIRoute } from "astro";
import { authConfig, finishSignIn, safePath, SESSION_DAYS, signIn, signOut } from "../../../../src/auth.ts";
import { database } from "../../../../src/store.ts";

export const GET: APIRoute = async ({ url, cookies, redirect }) => {
  const auth = authConfig();
  if (!auth) return new Response(null, { status: 404 });
  let started: string[] = [];
  try {
    started = cookies.get("signin")?.json() ?? [];
  } catch {
    // a mangled cookie is the same as none
  }
  cookies.delete("signin", { path: "/auth" });
  const [state, verifier, next] = started;
  const code = url.searchParams.get("code");
  const failed = () => redirect("/teams?said=signinfailed");
  if (!code || !state || !verifier || url.searchParams.get("state") !== state) return failed();

  let who;
  try {
    who = await finishSignIn(auth, code, verifier);
  } catch (e) {
    console.error(`sign-in failed: ${(e as Error).message}`);
    return failed();
  }
  const db = await database();
  const old = cookies.get("session")?.value;
  if (old) await signOut(db, old);
  const { token, user } = await signIn(db, who);
  cookies.set("session", token, { path: "/", httpOnly: true, sameSite: "lax", secure: auth.secure, maxAge: SESSION_DAYS * 86_400 });
  const to = safePath(next, "/my-teams");
  return redirect(user.adultAt ? to : `/profile?next=${encodeURIComponent(to)}`);
};
