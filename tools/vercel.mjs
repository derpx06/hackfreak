/**
 * `npm run build:vercel`, which vercel.json asks for. The site lives in site/, and Vercel looks for the result at the top.
 * The function is also told to run in Mumbai, beside the readers and the database: vercel.json cannot say so for a ready-made result.
 */
import { execSync } from "node:child_process";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";

execSync("npx astro build --root site", { stdio: "inherit", env: { ...process.env, VERCEL: "1" } });
const from = "site/.vercel/output";
const config = `${from}/functions/_render.func/.vc-config.json`;
writeFileSync(config, JSON.stringify({ ...JSON.parse(readFileSync(config, "utf8")), regions: ["bom1"] }, null, 2));
rmSync(".vercel/output", { recursive: true, force: true });
cpSync(from, ".vercel/output", { recursive: true, verbatimSymlinks: true });
rmSync("site/.vercel", { recursive: true, force: true });
