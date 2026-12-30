/** A short word at the top of the screen after something is done, with a way to take it back. Thrown upwards, it is gone. */
import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { cubicBezier, FadeInUp, FadeOutUp, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { Icon, T, Tap } from "./ui";
import { EASE, SPRING, useStill } from "@/motion";
import { radius, space, useColors } from "@/theme";

type Tone = "good" | "bad";
type Word = { id: number; text: string; tone: Tone; undo?: () => void };
let show: (word: Word) => void = () => {};
let count = 0;
export const say = (text: string, undo?: () => void, tone: Tone = "good") => show({ id: ++count, text, tone, ...(undo && { undo }) });
/** Something did not work. */
export const sorry = (text: string) => say(text, undefined, "bad");

const STAYS = 4200;
const LAND = cubicBezier(0.34, 1.7, 0.64, 1);

function Toast({ word, hide }: { word: Word; hide: () => void }) {
  const c = useColors();
  const calm = useStill();
  const y = useSharedValue(0);
  const pan = usePanGesture({
    activeOffsetY: [-6, 6],
    onUpdate: (e) => {
      y.set(e.translationY < 0 ? e.translationY : e.translationY / 6);
    },
    onDeactivate: (e) => {
      if (e.translationY < -24 || e.velocityY < -400) scheduleOnRN(hide);
      else y.set(withSpring(0, SPRING));
    },
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  const [fill, ink] = word.tone === "bad" ? [c.urgentFill, "#ffffff"] : ["#2f8a67", "#ffffff"];
  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[{ maxWidth: 460, minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: 10, paddingRight: word.undo ? 6 : space.xl, paddingVertical: 8, borderRadius: 28, overflow: "hidden", backgroundColor: c.card, borderWidth: StyleSheet.hairlineWidth, borderColor: c.edge, boxShadow: `${c.lift}, inset 0 1px 0 ${c.rim}` }, style]}>
        <Animated.View style={[{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: fill }, !calm && { animationName: { from: { transform: [{ scale: 0.4 }] }, to: { transform: [{ scale: 1 }] } }, animationDuration: 380, animationDelay: 90, animationTimingFunction: LAND, animationFillMode: "both" }]}>
          <Icon name={word.tone === "bad" ? "alert" : "check"} size={19} color={ink} />
        </Animated.View>
        <T v="label" numberOfLines={3} style={{ flexShrink: 1 }}>{word.text}</T>
        {word.undo && (
          <Tap onPress={() => (word.undo!(), hide())} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: space.lg, borderRadius: radius.full, backgroundColor: c.soft }}>
            <T v="label" tone="accent">Undo</T>
          </Tap>
        )}
        {/* how long there is left to take it back */}
        {word.undo && !calm && <Animated.View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 2.5, backgroundColor: c.accent, transformOrigin: "left", animationName: { from: { transform: [{ scaleX: 1 }] }, to: { transform: [{ scaleX: 0 }] } }, animationDuration: STAYS, animationTimingFunction: "linear", animationFillMode: "both" }} />}
      </Animated.View>
    </GestureDetector>
  );
}

/** `over`: inside a sheet, which covers the page's own. It shows only what went wrong; good news waits for the page. */
export function Snack({ over }: { over?: boolean }) {
  const inset = useSafeAreaInsets();
  const [word, setWord] = useState<Word | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hide = () => (clearTimeout(timer.current), setWord(null));

  useEffect(() => {
    const under = show;
    show = (next) => {
      if (over && next.tone !== "bad") return under(next);
      clearTimeout(timer.current);
      setWord(next);
      AccessibilityInfo.announceForAccessibility(next.text);
      timer.current = setTimeout(() => setWord(null), STAYS);
    };
    return () => {
      show = under;
      clearTimeout(timer.current);
    };
  }, [over]);

  if (!word) return null;
  return (
    <Animated.View key={word.id} entering={FadeInUp.duration(300).easing(EASE)} exiting={FadeOutUp.duration(180)} pointerEvents="box-none" style={{ position: "absolute", left: space.lg, right: space.lg, top: inset.top + space.sm, alignItems: "center" }}>
      <Toast word={word} hide={hide} />
    </Animated.View>
  );
}
