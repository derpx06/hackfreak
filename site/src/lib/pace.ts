/** How fast one visitor may ask. Far above what a person does; there to stop a script, not a hostel sharing one address. */
export const PER_MINUTE = { person: 300, address: 900 };
let minute = 0;
const asked = new Map<string, number>();

// ponytail: counted in each running copy of the site, forgotten every minute; count in Redis if copies ever multiply
export function tooFast(who: string, most: number, now = Date.now()): boolean {
  const at = Math.floor(now / 60_000);
  if (at !== minute) {
    minute = at;
    asked.clear();
  }
  const n = (asked.get(who) ?? 0) + 1;
  asked.set(who, n);
  return n > most;
}

/** The visitor's address as our own front door (Vercel, or Caddy) reports it: the last one, since only that was not typed by the visitor. */
export const address = (headers: Headers): string | null => headers.get("x-forwarded-for")?.split(",").at(-1)?.trim() || null;
