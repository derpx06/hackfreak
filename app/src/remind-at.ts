/** When to ring: a day before registration closes, or three hours before if that has passed. Null when too late. */
export function remindAt(deadline: number, now: number): number | null {
  for (const hours of [24, 3]) {
    const at = deadline - hours * 3_600_000;
    if (at > now + 60_000) return at;
  }
  return null;
}
