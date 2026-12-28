import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://127.0.0.1:4329", screenshot: "only-on-failure" },
  projects: [
    { name: "phone", use: { viewport: { width: 360, height: 740 } } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: "npm run build && node e2e/server.ts", url: "http://127.0.0.1:4329", reuseExistingServer: false, timeout: 180_000, gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 } },
});
