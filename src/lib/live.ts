import type { Listing } from "../schema.ts";

/** Open or upcoming: the deadline has not passed; with no deadline, the event has not ended. No dates: keep. */
export function isLive(e: Pick<Listing, "registrationDeadline" | "startsAt" | "endsAt">, now: Date): boolean {
  const t = now.getTime();
  if (e.registrationDeadline) return Date.parse(e.registrationDeadline) >= t;
  if (e.endsAt) return Date.parse(e.endsAt) >= t;
  if (e.startsAt) return Date.parse(e.startsAt) + 86_400_000 >= t;
  return true;
}
