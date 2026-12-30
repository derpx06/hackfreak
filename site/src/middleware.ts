import { defineMiddleware } from "astro:middleware";
import { authConfig, sessionUser } from "../../src/auth.ts";
import { database } from "../../src/store.ts";
import { address, PER_MINUTE, tooFast } from "./lib/pace.ts";

// no layout and no database behind it: either may be what broke
const DOWN = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Back soon</title>
<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;padding:1rem;text-align:center;font:1rem/1.6 system-ui,sans-serif}a{padding:.75rem 1.25rem;border-radius:.75rem;background:#5436e0;color:#fff;font-weight:600;text-decoration:none}</style>
<svg width="96" height="96" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="9" r="7" fill="#6a4bff"/><circle cx="8.5" cy="22" r="7" fill="#ff5c7a"/><circle cx="26" cy="25" r="5" fill="#21b98a"/></svg>
<h1>Back soon</h1><p>The event list cannot be loaded right now, so try again in a few minutes.</p><p><a href="">Try again</a></p>`;

export const onRequest = defineMiddleware(async (context, next) => {
  const auth = authConfig();
  const { method, headers } = context.request;
  // the app's part of the site knows people only by a token in a header, which no other website can make a browser send
  const api = context.url.pathname.startsWith("/api/v1/");
  if (api && method !== "GET" && method !== "HEAD") {
    if (!headers.get("content-type")?.startsWith("application/json")) return new Response("Send JSON", { status: 415 });
  } else if (method !== "GET" && method !== "HEAD") {
    // Astro's own check compares with "localhost" behind a proxy, so it is off (astro.config.mjs) and done here
    const site = headers.get("sec-fetch-site");
    const same = site ? site === "same-origin" || site === "none" : headers.get("origin") === (auth?.site ?? context.url.origin);
    if (!same) return new Response("Cross-site form submissions are forbidden", { status: 403 });
  }
  // the biggest form is a full profile. The Node server refuses more by itself; Vercel would take megabytes
  if (Number(headers.get("content-length") ?? 0) > 64 * 1024) return new Response("Too big", { status: 413 });
  // before anything is looked up. With nobody in front there is no address, as on this computer
  const from = address(headers);
  const wait = () => (api ? Response.json({ error: "That was very fast. Wait a minute, then try again." }, { status: 429, headers: { "retry-after": "60", "cache-control": "no-store" } }) : new Response("That was very fast. Wait a minute, then try again.", { status: 429, headers: { "retry-after": "60", "cache-control": "no-store" } }));
  if (from && tooFast(from, PER_MINUTE.address)) return wait();
  const token = auth && (api ? /^Bearer ([\w-]{43})$/.exec(headers.get("authorization") ?? "")?.[1] : context.cookies.get("session")?.value);
  if (token) {
    try {
      context.locals.user = (await sessionUser(await database(), token)) ?? undefined;
    } catch (e) {
      // the list must stay up when the database is down, so they are simply not signed in for now
      console.error(`session not read: ${(e as Error).message}`);
      // but "not known" is not "signed out": the app would throw its sign-in away, and what somebody just wrote would be lost
      if (api && !context.url.pathname.startsWith("/api/v1/events")) return Response.json({}, { status: 503, headers: { "retry-after": "30", "cache-control": "no-store" } });
      if (method !== "GET" && method !== "HEAD") return new Response(DOWN, { status: 503, headers: { "content-type": "text/html; charset=utf-8", "retry-after": "30" } });
    }
  }
  if (from && context.locals.user && tooFast(context.locals.user._id, PER_MINUTE.person)) return wait();
  let response: Response;
  try {
    response = await next();
  } catch (e) {
    console.error(e);
    response = new Response(DOWN, {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "retry-after": "120" },
    });
  }
  // a signed-in page is that person's alone: no shared cache may keep it
  if (context.locals.user) response.headers.set("cache-control", "private, no-cache");
  if (process.env.SITE_URL?.startsWith("https:")) response.headers.set("strict-transport-security", "max-age=31536000");
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("permissions-policy", "geolocation=(self), camera=(), microphone=()");
  response.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  response.headers.set("content-security-policy", "default-src 'self'; img-src 'self' https: http: data:; frame-src https://www.google.com; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  return response;
});
