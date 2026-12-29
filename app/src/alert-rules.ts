/** Which new hackathons are worth ringing for, and in what words. Decided on the phone: no server knows the rules. */
import { closes, lastMinute, place, readQuery, view } from "../../site/src/lib/view.ts";
import type { Hackathon, SourceConfig } from "../../src/schema.ts";

export type Rules = {
  on: boolean;
  online: boolean;
  offline: boolean;
  /** "lat,lng" rounded to about a kilometre. It narrows events at a place; online ones have none. */
  near: string;
  within: number;
  fee: "" | "free" | "paid";
  prize: boolean;
  city: string[];
  topic: string[];
  /** hold everything between 10 at night and 8 in the morning, India time */
  quiet: boolean;
};
export const RULES: Rules = { on: false, online: true, offline: true, near: "", within: 100, fee: "", prize: false, city: [], topic: [], quiet: true };

export function matching(events: Hackathon[], r: Rules, platforms: SourceConfig = {}, now = new Date()): Hackathon[] {
  const base = { ...readQuery(new URLSearchParams()), fee: r.fee, prize: r.prize, topic: r.topic };
  const all = (q: typeof base) => view(events, q, now, platforms, Number.MAX_SAFE_INTEGER).events;
  const online = r.online ? all({ ...base, mode: ["online"] }) : [];
  const offline = r.offline ? all({ ...base, near: r.near, within: r.within, city: r.city }).filter((e) => e.mode !== "online") : [];
  return [...online, ...offline];
}

export const asleep = (now: Date) => {
  const hour = Math.floor((now.getTime() / 3_600_000 + 5.5) % 24);
  return hour >= 22 || hour < 8;
};

export function announce(found: Hackathon[]): { title: string; body: string } {
  const [e] = found;
  if (found.length === 1) return { title: `New: ${e!.title}`, body: [place(e!), e!.isFree ? "Free entry" : null, closes(lastMinute(e!.registrationDeadline))].filter(Boolean).join(" · ") };
  const names = found.slice(0, 3).map((x) => x.title).join(", ");
  return { title: `${found.length} new hackathons for you`, body: found.length > 3 ? `${names} and ${found.length - 3} more` : names };
}
