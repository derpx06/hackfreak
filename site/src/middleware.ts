import { defineMiddleware } from "astro:middleware";

// no layout and no database behind it: either may be what broke
const DOWN = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Back soon</title>
<style>body{margin:0;min-height:100vh;display:grid;place-content:center;justify-items:center;padding:1rem;text-align:center;background:#0d0824;color:#f7f5ff;font:1rem/1.6 system-ui,sans-serif}img{width:14rem;height:auto}a{padding:.75rem 1.25rem;border-radius:.75rem;background:#b6ff3b;color:#101800;font-weight:600;text-decoration:none}</style>
<img src="/mascot/dead.webp" alt="" width="224" height="224"><h1>Back soon</h1><p>Glitch is rebooting. The event list cannot be loaded right now, so try again in a few minutes.</p><p><a href="">Try again</a></p>`;

export const onRequest = defineMiddleware(async (context, next) => {
  if (import.meta.env.DEV) {
    // the design on trial, remembered while browsing
    const asked = context.url.searchParams.get("design");
    if (asked) context.cookies.set("design", asked, { path: "/", sameSite: "lax" });
    context.locals.design = asked ?? context.cookies.get("design")?.value;
  }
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
  response.headers.set("x-content-type-options", "nosniff");
  response.headers.set("permissions-policy", "geolocation=(self), camera=(), microphone=()");
  response.headers.set("referrer-policy", "strict-origin-when-cross-origin");
  response.headers.set("content-security-policy", "default-src 'self'; img-src 'self' https: http: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com; connect-src 'self' https://cloudflareinsights.com; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  return response;
});
