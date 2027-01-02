/** Times in a chat, in India time: the clock today, the date too before that. */
const ist = (iso: string | Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...options }).format(new Date(iso));

export function stamp(iso: string, now = new Date()): string {
  const clock = ist(iso, { hour: "numeric", minute: "2-digit" });
  const date = ist(iso, { day: "numeric", month: "short" });
  return date === ist(now, { day: "numeric", month: "short" }) ? clock : `${date}, ${clock}`;
}

/** How long ago, as short as it goes: for lists, where the minute does not matter. */
export function ago(iso: string, now = new Date()): string {
  const minutes = Math.floor((now.getTime() - Date.parse(iso)) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h`;
  if (minutes < 10_080) return `${Math.floor(minutes / 1440)}d`;
  const sameYear = ist(iso, { year: "numeric" }) === ist(now, { year: "numeric" });
  return ist(iso, { day: "numeric", month: "short", ...(!sameYear && { year: "numeric" }) });
}
