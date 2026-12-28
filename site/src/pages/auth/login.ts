import type { APIRoute } from "astro";
import { authConfig, safePath, startSignIn } from "../../../../src/auth.ts";

export const GET: APIRoute = ({ url, cookies, redirect }) => {
  const auth = authConfig();
  if (!auth) return new Response(null, { status: 404 });
  const { url: google, state, verifier } = startSignIn(auth);
  cookies.set("signin", JSON.stringify([state, verifier, safePath(url.searchParams.get("next"), "/my-teams")]), { path: "/auth", httpOnly: true, sameSite: "lax", secure: auth.secure, maxAge: 600 });
  return redirect(google);
};
