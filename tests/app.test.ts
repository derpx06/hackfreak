/** Android runs the app on Hermes, which lacks things every browser has. Using one closes the app, and no browser test sees it. */
import { globSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

const MISSING = /Intl\.(ListFormat|PluralRules|RelativeTimeFormat|DisplayNames|Segmenter|DurationFormat|Locale)\b|\.checkVisibility\(|\bTemporal\./;

it("uses nothing in the app that Android's engine does not have", () => {
  const files = [...globSync("app/src/**/*.{ts,tsx}"), "src/shapes.ts", "src/schema.ts", "src/lib/live.ts", ...["view", "chat", "countdown", "icons"].map((f) => `site/src/lib/${f}.ts`)];
  expect(files.length).toBeGreaterThan(40);
  const used = files.flatMap((f) => readFileSync(f, "utf8").split("\n").flatMap((line, i) => (MISSING.test(line.replace(/\/\*\*.*\*\//, "")) ? [`${f}:${i + 1}`] : [])));
  expect(used).toEqual([]);
});
