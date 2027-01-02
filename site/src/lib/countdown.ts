/** "2d 04h 12m 09s" until the moment passes. The same words are redrawn in the browser every second. */
export function countdown(iso: string, now = new Date()): string {
  const s = Math.max(0, Math.floor((Date.parse(iso) - now.getTime()) / 1000));
  if (!s) return "Closed";
  const two = (n: number) => String(n).padStart(2, "0");
  return `${s >= 86_400 ? `${Math.floor(s / 86_400)}d ` : ""}${two(Math.floor(s / 3600) % 24)}h ${two(Math.floor(s / 60) % 60)}m ${two(s % 60)}s`;
}

const WORDS: Record<string, string> = { d: "days", h: "hours", m: "min", s: "sec" };
/** The same, as a number and a word for each box. */
export const countdownParts = (iso: string, now = new Date()) => countdown(iso, now).split(" ").map((x) => [x.replace(/\D+$/, ""), WORDS[x.replace(/^\d+/, "")] ?? x] as const).map(([n, word]) => [n, n === "1" ? word.replace(/s$/, "") : word] as const);
