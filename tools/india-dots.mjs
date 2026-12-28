// Draws site/public/india.svg, the halftone India behind the city map: one dot for every small square
// that has a town in it (GeoNames). No borders are drawn. Run: node tools/india-dots.mjs
import cities from "all-the-cities";
import { writeFileSync } from "node:fs";

const STEP = 1.9;
const seen = new Set();
for (const c of cities) {
  if (c.country !== "IN") continue;
  const [lng, lat] = c.loc.coordinates;
  const x = ((lng - 68) / 29.5) * 100, y = ((36 - lat) / 29) * 106; // the same projection as cityDots
  if (x >= 0 && x <= 100 && y >= 0 && y <= 106) seen.add(`${Math.round(x / STEP)},${Math.round(y / STEP)}`);
}
const d = [...seen].map((key) => {
  const [i, j] = key.split(",").map(Number);
  return `M${(i * STEP).toFixed(1)} ${(j * STEP).toFixed(1)}h0`;
}).join("");
writeFileSync("site/public/india.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 108 114"><path d="${d}" stroke="#19e3ff" stroke-opacity=".34" stroke-width="1.15" stroke-linecap="round" fill="none"/></svg>`);
