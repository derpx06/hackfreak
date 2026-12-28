import type { APIRoute } from "astro";

export const GET: APIRoute = ({ url }) =>
  new Response(`User-agent: *\nAllow: /\nDisallow: /people\nDisallow: /messages\nDisallow: /profile\nDisallow: /signin\nDisallow: /auth/\nSitemap: ${new URL("/sitemap.xml", process.env.SITE_URL ?? url.origin).href}\n`);
