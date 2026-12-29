// The app's icon, from the three dots of the logo:  node tools/app-icon.mjs
import { chromium } from "@playwright/test";

const dots = '<circle cx="16" cy="9" r="7" fill="#6a4bff"/><circle cx="8.5" cy="22" r="7" fill="#ff5c7a"/><circle cx="23.5" cy="22" r="7" fill="#21b98a"/>';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
// Android crops the outer third of an adaptive icon, so its dots sit well inside
for (const [name, width, background] of [["icon", 700, "#ffffff"], ["adaptive-icon", 500, "transparent"]]) {
  await page.setContent(`<body style="margin:0;width:1024px;height:1024px;display:grid;place-content:center;background:${background}"><svg width="${width}" height="${width}" viewBox="0 0 32 31">${dots}</svg>`);
  await page.screenshot({ path: `${import.meta.dirname}/../app/assets/${name}.png`, omitBackground: true });
}
await browser.close();
