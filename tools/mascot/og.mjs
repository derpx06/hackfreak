// The link-preview picture:  node tools/mascot/og.mjs
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";

const root = `${import.meta.dirname}/../..`;
const b64 = (p) => readFileSync(`${root}/${p}`).toString("base64");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(`<style>
@font-face{font-family:U;src:url(data:font/woff2;base64,${b64("node_modules/@fontsource-variable/unbounded/files/unbounded-latin-wght-normal.woff2")})}
body{margin:0;width:1200px;height:630px;overflow:hidden;color:#f3f3f8;font-family:U;background:radial-gradient(700px 450px at 80% 40%,rgba(182,255,59,.16),transparent 70%),radial-gradient(800px 500px at 0 0,rgba(124,92,255,.3),transparent 70%),#0a0a11}
h1{position:absolute;left:72px;top:150px;margin:0;font-size:82px;line-height:1.05;letter-spacing:-3px}
p{position:absolute;left:76px;top:390px;margin:0;font-size:30px;color:#a9a9bd;font-weight:400}
b{position:absolute;left:76px;top:64px;font-size:34px;color:#b6ff3b;letter-spacing:-1px}
img{position:absolute;right:20px;top:15px;width:600px}</style>
<b>HackFreak</b><h1>Stay up.<br>Ship weird.</h1><p>Open hackathons, India first.</p><img src="data:image/webp;base64,${b64("site/public/mascot/happy.webp")}">`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: `${root}/site/public/og.png` });
await browser.close();
