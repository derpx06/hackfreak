/** Kept on the phone: the last list, saved events and two preferences. */
import Storage from "expo-sqlite/kv-store";

export function read<T>(key: string, fallback: T): T {
  try {
    const text = Storage.getItemSync(key);
    return text ? (JSON.parse(text) as T) : fallback;
  } catch {
    // unreadable is the same as never written
    return fallback;
  }
}

export function write(key: string, value: unknown) {
  try {
    Storage.setItemSync(key, JSON.stringify(value));
  } catch (e) {
    console.warn(`not kept: ${(e as Error).message}`);
  }
}
