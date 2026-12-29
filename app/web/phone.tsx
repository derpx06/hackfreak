/** Stand-ins for what only a phone has, so that the app can be looked at in a browser. Never part of the Android app. */
import { createElement } from "react";

type Any = any;
const kv = globalThis.localStorage;
// kv-store
export default { getItemSync: (k: string) => kv?.getItem(k) ?? null, setItemSync: (k: string, v: string) => kv?.setItem(k, v) };
// secure-store: a browser has no vault, so this is for looking only
export const getItemAsync = async (k: string) => kv.getItem(`vault:${k}`);
export const setItemAsync = async (k: string, v: string) => kv.setItem(`vault:${k}`, v);
export const deleteItemAsync = async (k: string) => kv.removeItem(`vault:${k}`);
// notifications: shown as the browser's own
export const AndroidImportance = { DEFAULT: 3, HIGH: 4 };
export const SchedulableTriggerInputTypes = { DATE: "date" };
export const setNotificationHandler = () => {};
export const setNotificationChannelAsync = async () => {};
export const useLastNotificationResponse = () => null;
const N: Any = (globalThis as Any).Notification;
export const getPermissionsAsync = async () => ({ granted: N?.permission === "granted", canAskAgain: N?.permission === "default" });
export const requestPermissionsAsync = async () => ({ granted: (await N?.requestPermission()) === "granted" });
export const cancelAllScheduledNotificationsAsync = async () => {};
export const scheduleNotificationAsync = async ({ content, trigger }: Any) => void (trigger.type ? 0 : new N(content.title, { body: content.body }));
// background work
export const BackgroundTaskResult = { Success: 1, Failed: 2 };
export const defineTask = () => {};
export const isTaskRegisteredAsync = async () => false;
export const registerTaskAsync = async () => {};
export const unregisterTaskAsync = async () => {};
// the sign-in page takes the place of the app, and comes back to /signed-in
export const openAuthSessionAsync = async (url: string) => void (globalThis as Any).location.assign(url);
// haptics
export const AndroidHaptics = {};
export const performAndroidHapticsAsync = async () => {};
// webview
export const WebView = ({ source }: Any) => createElement("iframe", { src: /<iframe src="([^"]+)/.exec(source.html)?.[1], style: { border: 0, width: "100%", height: "100%" } });
// the boxes draw their own focus; a browser would add a second one
const sheet = globalThis.document?.createElement("style");
if (sheet) {
  sheet.textContent = "input:focus,textarea:focus{outline:none}";
  document.head.append(sheet);
}
