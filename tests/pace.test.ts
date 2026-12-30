import { expect, it } from "vitest";
import { address, tooFast } from "../site/src/lib/pace.ts";

it("lets a person through, stops a script, and forgets after a minute", () => {
  const now = Date.parse("2027-01-01T10:00:00Z");
  expect(Array.from({ length: 5 }, () => tooFast("a", 4, now))).toEqual([false, false, false, false, true]);
  expect(tooFast("b", 4, now)).toBe(false);
  expect(tooFast("a", 4, now + 60_000)).toBe(false);
});
it("believes only the address our own front door added", () => {
  expect(address(new Headers({ "x-forwarded-for": "1.1.1.1, 9.9.9.9" }))).toBe("9.9.9.9");
  expect(address(new Headers())).toBeNull();
});
