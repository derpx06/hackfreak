import { defineMiddleware } from "astro:middleware";

export const onRequest = defineMiddleware(async (_context, next) => {
  let response: Response;
  try {
    response = await next();
  } catch (e) {
    console.error(e);
    response = new Response("<!doctype html><title>Back soon</title><p>The event list cannot be loaded right now. Please try again in a few minutes.</p>", {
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
