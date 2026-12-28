import node from "@astrojs/node";
import { defineConfig } from "astro/config";

export default defineConfig({
  output: "server",
  // the biggest form here is a few hundred characters
  adapter: node({ mode: "standalone", bodySizeLimit: 16 * 1024 }),
  // done in src/middleware.ts against SITE_URL: this one sees "localhost" behind a proxy
  security: { checkOrigin: false },
  devToolbar: { enabled: false },
});
