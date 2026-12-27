import { expect, it } from "vitest";
import { plan, titleFor } from "../src/issues.ts";
import type { SourceStatus } from "../src/schema.ts";

const s = (over: Partial<SourceStatus>): SourceStatus => ({ status: "ok", fetched: 1, kept: 1, bad: 0, error: null, failures: 0, lowRuns: 0, lastOk: null, ...over });

it("opens one issue after 2 failed runs and closes it on recovery", () => {
  const status = { updatedAt: "2027-01-01T00:00:00.000Z", sources: { a: s({ status: "failed", failures: 2 }), b: s({ status: "failed", failures: 1 }), c: s({}), d: s({ status: "failed", failures: 5 }) } };
  const open = [{ number: 7, title: titleFor("c") }, { number: 8, title: titleFor("d") }];
  expect(plan(status, open).create.map((i) => i.title)).toEqual([titleFor("a")]);
  expect(plan(status, open).close).toEqual([7]);
});
