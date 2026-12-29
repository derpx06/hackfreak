/** Reminders for saved hackathons, set on the phone itself. No server is told anything. */
import * as Notifications from "expo-notifications";
import { lastMinute, moment } from "@web/view.ts";
import type { Hackathon } from "../../src/schema.ts";
import { remindAt } from "./remind-at";

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function allowed(ask: boolean): Promise<boolean> {
  // Android shows its question only once there is a channel
  await Notifications.setNotificationChannelAsync("deadlines", { name: "Registration deadlines", importance: Notifications.AndroidImportance.DEFAULT });
  const has = await Notifications.getPermissionsAsync();
  if (has.granted) return true;
  return ask && has.canAskAgain ? (await Notifications.requestPermissionsAsync()).granted : false;
}

let last: Promise<unknown> = Promise.resolve();

/** One run at a time: an older one finishing late must not bring back what a newer one removed. */
export function syncReminders(saved: string[], events: Hackathon[]): Promise<boolean> {
  const next = last.catch(() => {}).then(() => resync(saved, events));
  last = next;
  return next;
}

/** Start again from what is saved and what each deadline is now, so a moved or removed one is never stale. */
async function resync(saved: string[], events: Hackathon[]): Promise<boolean> {
  const can = await allowed(false);
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!can) return false;
  const now = Date.now();
  for (const e of events) {
    const deadline = saved.includes(e.id) ? lastMinute(e.registrationDeadline) : null;
    const at = deadline ? remindAt(Date.parse(deadline), now) : null;
    if (!at) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: e.id,
      content: { title: e.title, body: `Registration closes ${moment(deadline)}.`, data: { id: e.id } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: "deadlines" },
    });
  }
  return true;
}
