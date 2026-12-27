const IST = "+05:30";
const pad = (v: string) => v.padStart(2, "0");

/**
 * Any platform date to ISO 8601 UTC, or null. A time without a zone is India time unless `zone: "utc"`.
 * A date without a time is that day in India: 00:00, or 23:59 with `endOfDay`.
 */
export function toIso(value: unknown, o: { zone?: "ist" | "utc"; endOfDay?: boolean } = {}): string | null {
  if (typeof value !== "string") return null;
  let s = value.trim();
  const dayFirst = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(s);
  if (dayFirst) s = `${dayFirst[3]}-${pad(dayFirst[2]!)}-${pad(dayFirst[1]!)}`;
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?)?$/i.exec(s);
  if (!m) return null;
  const [, y, mo, d, h, min, sec, offset] = m;
  const day = new Date(Date.UTC(+y!, +mo! - 1, +d!));
  if (day.getUTCMonth() !== +mo! - 1 || day.getUTCDate() !== +d!) return null; // e.g. 31 February
  const time = h ? `${h}:${min}:${sec ?? "00"}` : o.endOfDay ? "23:59:00" : "00:00:00";
  const zone = offset ? offset.toUpperCase().replace(/^([+-]\d{2})(\d{2})$/, "$1:$2") : h && o.zone === "utc" ? "Z" : IST;
  const date = new Date(`${y}-${mo}-${d}T${time}${zone}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** For platforms whose dates are right but whose times are not. */
export function dayOnly(value: unknown, endOfDay = false): string | null {
  return typeof value === "string" ? toIso(value.slice(0, 10), { endOfDay }) : null;
}
