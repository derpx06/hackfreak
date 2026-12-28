// The link-preview picture:  node tools/og.mjs
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const root = `${import.meta.dirname}/..`;
const b64 = (p) => readFileSync(`${root}/${p}`).toString("base64");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
@font-face{font-family:B;src:url(data:font/woff2;base64,${b64("node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2")});font-weight:200 800}
body{margin:0;width:1200px;height:630px;display:grid;place-content:center;justify-items:center;text-align:center;font-family:B;color:#14131a;background:radial-gradient(600px 400px at 25% 30%,#6a4bff2e,transparent 70%),radial-gradient(600px 400px at 78% 45%,#ff5c7a26,transparent 70%),radial-gradient(500px 320px at 52% 90%,#21b98a22,transparent 70%),#fafafc}
h1{margin:36px 0 0;font-size:88px;font-weight:800;line-height:1.02;letter-spacing:-3.5px}
p{margin:28px 0 0;font-size:30px;color:#5b5a69}
b{display:flex;align-items:center;gap:14px;font-size:38px;font-weight:800;letter-spacing:-1px}</style>
<b><img width="56" height="56" src="data:image/svg+xml;base64,${b64("site/public/favicon.svg")}">HackTribe</b><h1>Hackathons you can<br>still register for</h1><p>India first, then everywhere.</p>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${root}/site/public/og.png` });
await browser.close();
