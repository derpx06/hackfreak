/** Asks before Back throws away something typed. */
import { usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { Alert, Platform } from "react-native";

/** `unsaved`: whether something would be lost. Returns the way out once it is saved: it leaves without asking. */
export function useLeave(unsaved: boolean, title: string): (go: () => void) => void {
  const [go, setGo] = useState<(() => void) | null>(null);
  // the web build is only for our own checks, and has no such dialog
  usePreventRemove(unsaved && !go && Platform.OS !== "web", ({ repeat }) =>
    Alert.alert(title, "What you typed will be lost.", [
      { text: "Keep writing", style: "cancel" },
      { text: "Leave", style: "destructive", onPress: () => setGo(() => repeat) },
    ]),
  );
  // the lock has to be off before the page may go
  useEffect(() => go?.(), [go]);
  return (next) => setGo(() => next);
}
