/** Looks for new hackathons every hour or so, also while the app is closed, and rings for those that fit the rules. */
import * as BackgroundTask from "expo-background-task";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import * as TaskManager from "expo-task-manager";
import type { Hackathon, SourceConfig } from "../../src/schema.ts";
import type { Answered } from "../../src/shapes.ts";
import { announce, asleep, matching, RULES, type Rules } from "./alert-rules";
import { call, carry, getIfChanged } from "./api";
import { read, write } from "./store";

const TASK = "new-hackathons";
type List = { updatedAt: string | null; platforms: SourceConfig; events: Hackathon[] };

export const rules = (): Rules => ({ ...RULES, ...read<Partial<Rules>>("alerts", {}) });

async function channel() {
  await Notifications.setNotificationChannelAsync("new", { name: "New hackathons", importance: Notifications.AndroidImportance.DEFAULT });
  await Notifications.setNotificationChannelAsync("people", { name: "Messages and replies", importance: Notifications.AndroidImportance.HIGH });
}
const ring = async (content: { title: string; body: string; data: Record<string, string> }, channelId: string) => {
  await channel();
  await Notifications.scheduleNotificationAsync({ content, trigger: { channelId } });
};

/** Everything on the list now has been seen: only what comes later may ring. */
export const markSeen = (events: Hackathon[]) => write("seen", [...new Set([...events.map((e) => e.id), ...read<string[]>("seen", [])])].slice(0, 5000));

const silent = (r: Rules, now: Date) => !r.on || (r.quiet && asleep(now));

let busy = false;
/** Rings for what this list has that no list before it had. The app calls it too, each time it opens or refreshes. */
export async function ringFor(list: List, now = new Date()) {
  const r = rules();
  if (busy || silent(r, now)) return;
  busy = true;
  try {
    const seen = new Set(read<string[]>("seen", []));
    const found = matching(list.events.filter((e) => !seen.has(e.id)), r, list.platforms, now);
    if (found.length) await ring({ ...announce(found), data: found.length === 1 ? { id: found[0]!.id } : { to: "/alerts" } }, "new");
    // kept only once it has rung, so a failure means trying again and not missing one
    markSeen(list.events);
  } finally {
    busy = false;
  }
}

async function lookForNew(now = new Date()) {
  if (silent(rules(), now)) return;
  const next = await getIfChanged<List>("events", read<string | null>("etag", null));
  if (!next?.body.events.length) return;
  await ringFor(next.body, now);
  write("list", next.body);
  write("etag", next.etag);
}

/** The replies not looked at yet. What each post was last opened at stays on the phone. */
export const unread = (all: Answered[] = []) => {
  const opened = read<Record<string, string>>("opened-posts", {});
  return all.filter((a) => a.at > (opened[a.post] ?? ""));
};

async function lookForMessages() {
  const token = await SecureStore.getItemAsync("session");
  if (!token || !read("ring-people", true)) return;
  carry(token);
  const { inbox, answers } = await call<{ inbox: number; answers?: Answered[] }>("GET", "me");
  if (inbox > read<number>("inbox", 0)) await ring({ title: "Someone wrote to you", body: inbox === 1 ? "One message or request is waiting." : `${inbox} messages and requests are waiting.`, data: { to: "/people?tab=messages" } }, "people");
  write("inbox", inbox);
  const fresh = unread(answers).filter((a) => a.at > read("rung-reply", ""));
  if (fresh.length) {
    await ring({ title: fresh.length === 1 ? "New reply to your post" : `New replies to ${fresh.length} of your posts`, body: fresh[0]!.text, data: { to: fresh.length === 1 ? `/post/${fresh[0]!.post}` : "/community" } }, "people");
    write("rung-reply", fresh[0]!.at);
  }
}

// Android starts the app without a screen to run this, so it is defined as soon as the file is read
TaskManager.defineTask(TASK, async () => {
  const done = await Promise.allSettled([lookForNew(), lookForMessages()]);
  for (const d of done) if (d.status === "rejected") console.warn(`background check: ${(d.reason as Error).message}`);
  return done.some((d) => d.status === "rejected") ? BackgroundTask.BackgroundTaskResult.Failed : BackgroundTask.BackgroundTaskResult.Success;
});

/** On while there is something to look for: new hackathons, or messages to somebody signed in. */
export async function keepWatch(signedIn: boolean) {
  const on = rules().on || (signedIn && read("ring-people", true));
  const running = await TaskManager.isTaskRegisteredAsync(TASK);
  if (on && !running) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 60 });
  if (!on && running) await BackgroundTask.unregisterTaskAsync(TASK);
}

export async function mayRing(ask: boolean): Promise<boolean> {
  await channel();
  const has = await Notifications.getPermissionsAsync();
  return has.granted || (ask && has.canAskAgain ? (await Notifications.requestPermissionsAsync()).granted : false);
}

/** So that nobody has to wait for a new hackathon to know that it works. */
export const tryOut = (found: Hackathon[]) =>
  ring(found.length ? { ...announce(found.slice(0, 1)), data: { id: found[0]!.id } } : { title: "Alerts are working", body: "Nothing open fits your rules yet. You will hear when something does.", data: { to: "/alerts" } }, "new");
