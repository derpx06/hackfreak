// Redraws the mascot pictures:  npm i --no-save three@0.180 && node tools/mascot/render.mjs
// then, for each mood:  magick glitch-<mood>.png -trim -resize 800x800 -background none -gravity center -extent 800x800 -quality 90 site/public/mascot/<mood>.webp
import { chromium } from "@playwright/test";
import { readFileSync, writeFileSync } from "node:fs";

const root = `${import.meta.dirname}/../..`;
const out = process.argv[2] ?? ".";
const browser = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error(e.message));
await page.route("http://mascot.local/**", (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path === "/")
    return route.fulfill({
      contentType: "text/html",
      body: `<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script type="module" src="/tools/mascot/scene.js"></script>`,
    });
  route.fulfill({ contentType: "text/javascript", body: readFileSync(root + path) });
});
await page.goto("http://mascot.local/");
await page.waitForFunction(() => window.ready, null, { timeout: 60_000 });
for (const mood of ["happy", "confused", "dead", "sleepy"]) {
  const url = await page.evaluate((m) => window.render(m), mood);
  writeFileSync(`${out}/glitch-${mood}.png`, Buffer.from(url.split(",")[1], "base64"));
}
await browser.close();
