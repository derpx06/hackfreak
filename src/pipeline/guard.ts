import type { Listing, SourceStatus } from "../schema.ts";

const ACCEPT_AFTER = 4;

/** A renamed field shows up as a column that was mostly filled and is now mostly empty. */
export function lostField(old: Listing[], fresh: Listing[]): string | null {
  if (old.length < 10 || fresh.length < 10) return null;
  const share = (list: Listing[], f: keyof Listing) => list.filter((l) => l[f] !== null).length / list.length;
  const fields = ["registrationDeadline", "startsAt", "endsAt", "mode", "city", "organiser", "poster"] as const;
  return fields.find((f) => share(old, f) >= 0.5 && share(fresh, f) < 0.1) ?? null;
}

/**
 * Decide whether to trust what a source returned today.
 * old: its last good listings that are still open. fresh: null when the fetch failed.
 */
export function guard(prev: SourceStatus | undefined, old: Listing[], fresh: Listing[] | null, fetched: number) {
  const keep = (status: "failed" | "held", error: string, lowRuns: number, failures: number) => ({ listings: old, status, error, lowRuns, failures });
  if (!fresh) return keep("failed", "", 0, (prev?.failures ?? 0) + 1);

  const lost = lostField(old, fresh);
  // Nothing at all, or a vanished field, is never believed: old listings leave when their own dates pass.
  const broken =
    old.length > 0 && fresh.length === 0 ? `returned nothing usable from ${fetched} rows (had ${old.length})`
    : lost ? `${lost} is suddenly empty` : null;
  const reason = broken ?? (old.length >= 10 && fresh.length < 0.4 * old.length ? `dropped from ${old.length} to ${fresh.length}` : null);
  const lowRuns = reason ? (prev?.lowRuns ?? 0) + 1 : 0;
  // a real drop in numbers is accepted after a few runs
  if (broken || (reason && lowRuns < ACCEPT_AFTER)) return keep("held", `${reason}; keeping old data (run ${lowRuns})`, lowRuns, (prev?.failures ?? 0) + 1);
  return { listings: fresh, status: "ok" as const, error: null, lowRuns: 0, failures: 0 };
}
