/** A short tick under the finger. It follows the phone's own touch-feedback setting and needs no permission. */
import { AndroidHaptics, performAndroidHapticsAsync } from "expo-haptics";

const feel = (kind: AndroidHaptics) => void performAndroidHapticsAsync(kind).catch(() => {});

export const tick = () => feel(AndroidHaptics.Segment_Tick);
export const done = () => feel(AndroidHaptics.Confirm);
export const undone = () => feel(AndroidHaptics.Reject);
