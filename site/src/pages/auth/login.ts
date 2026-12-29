import type { APIRoute } from "astro";
import { authConfig, isChallenge, safePath, startSignIn } from "../../../../src/auth.ts";

export const GET: APIRoute = ({ url, cookies, redirect }) => {
  const auth = authConfig();
  if (!auth) return new Response(null, { status: 404 });
  const next = safePath(url.searchParams.get("next"), "/people");
  const asked = url.searchParams.get("with");
  if (!asked && auth.google && auth.github) return redirect(`/signin?next=${encodeURIComponent(next)}`);
  const provider = asked === "github" || (!asked && !auth.google) ? "github" : "google";
  const started = startSignIn(auth, provider);
  if (!started) return new Response(null, { status: 404 });
  const app = url.searchParams.get("app"); // set when the phone app is asking
  const connect = url.searchParams.has("connect") ? "1" : "";
  cookies.set("signin", JSON.stringify([started.state, started.verifier, next, provider, connect, isChallenge(app) ? app : ""]), { path: "/auth", httpOnly: true, sameSite: "lax", secure: auth.secure, maxAge: 600 });
  return redirect(started.url);
};
