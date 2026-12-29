import type { APIRoute } from "astro";
import { isLive } from "../../../src/pipeline/normalise.ts";
import { readSite } from "../../../src/store.ts";

export const GET: APIRoute = async ({ url }) => {
  const base = process.env.SITE_URL ?? url.origin;
  const { events } = await readSite();
  const paths = ["/", "/privacy", "/terms", ...events.filter((e) => isLive(e, new Date())).map((e) => `/event/${e.id}`)];
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${paths.map((p) => `<url><loc>${new URL(encodeURI(p), base).href}</loc></url>`).join("")}</urlset>`;
  return new Response(xml, { headers: { "content-type": "application/xml" } });
};
