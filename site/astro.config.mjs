import node from "@astrojs/node";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  // the biggest form is a full profile, and a browser sends each Hindi letter as nine characters
  adapter: node({ mode: "standalone", bodySizeLimit: 64 * 1024 }),
  // done in src/middleware.ts against SITE_URL: this one sees "localhost" behind a proxy
  security: { checkOrigin: false },
  devToolbar: { enabled: false },
});
