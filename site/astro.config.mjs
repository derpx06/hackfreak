import node from "@astrojs/node";
import vercel from "@astrojs/vercel";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  // the biggest form is a full profile, and a browser sends each Hindi letter as nine characters
  // Vercel sets VERCEL while building there; everywhere else (Docker, this computer) it is one Node program
  adapter: process.env.VERCEL ? vercel({ maxDuration: 30, includeFiles: ["../config/site.json", "../config/sources.json", "../config/cities.json"] }) : node({ mode: "standalone", bodySizeLimit: 64 * 1024 }),
  // done in src/middleware.ts against SITE_URL: this one sees "localhost" behind a proxy
  security: { checkOrigin: false },
  devToolbar: { enabled: false },
});
