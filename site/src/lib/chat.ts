/** Times in a chat, in India time: the clock today, the date too before that. */
const ist = (iso: string | Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-IN", { timeZone: "Asia/Kolkata", ...options }).format(new Date(iso));

export function stamp(iso: string, now = new Date()): string {
  const clock = ist(iso, { hour: "numeric", minute: "2-digit" });
  const date = ist(iso, { day: "numeric", month: "short" });
  return date === ist(now, { day: "numeric", month: "short" }) ? clock : `${date}, ${clock}`;
}
