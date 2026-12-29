/** A short word at the bottom of the screen after something is done, with a way to take it back. */
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, View } from "react-native";
import { usePathname } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { T, Tap } from "./ui";
import { ease } from "@/motion";
import { BAR, radius, space, useColors } from "@/theme";

type Word = { text: string; undo?: () => void };
let show: (word: Word) => void = () => {};
export const say = (text: string, undo?: () => void) => show({ text, ...(undo && { undo }) });

const STAYS = 4000;

export function Snack() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  // an event has its Register buttons at the foot, and nothing may lie over those
  const above = usePathname().startsWith("/event/") ? 160 : BAR.gap + BAR.height + space.md;
  const [word, setWord] = useState<Word | null>(null);
  const v = useRef(new Animated.Value(0)).current;
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hide = () => ease(v, 0, 180).start(({ finished }) => finished && setWord(null));

  useEffect(() => {
    show = (next) => {
      clearTimeout(timer.current);
      setWord(next);
      AccessibilityInfo.announceForAccessibility(next.text);
      v.setValue(0);
      ease(v, 1, 240).start();
      timer.current = setTimeout(hide, STAYS);
    };
    return () => clearTimeout(timer.current);
  }, []);

  if (!word) return null;
  return (
    <Animated.View pointerEvents="box-none" style={{ position: "absolute", left: space.lg, right: space.lg, bottom: inset.bottom + above, alignItems: "center", opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }}>
      {/* the opposite of the page, so it is seen */}
      <View style={{ width: "100%", maxWidth: 440, minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: space.lg, paddingRight: space.sm, borderRadius: radius.md, backgroundColor: c.ink, elevation: 6 }}>
        <T v="small" numberOfLines={2} style={{ flex: 1, color: c.bg }}>{word.text}</T>
        {word.undo && (
          <Tap onPress={() => {
            clearTimeout(timer.current);
            word.undo!();
            hide();
          }} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: space.md, borderRadius: radius.sm }}>
            <T v="label" style={{ color: c.dark ? "#4a2fd0" : "#c3b5ff" }}>Undo</T>
          </Tap>
        )}
      </View>
    </Animated.View>
  );
}
