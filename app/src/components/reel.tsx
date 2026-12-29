/**
 * Closing soon, one large card at a time with its neighbours beside it. It moves on by itself and never ends;
 * the bar underneath fills until it does. A finger holds it, drags it and can throw it either way.
 */
import { useIsFocused } from "expo-router/react-navigation";
import { Image } from "expo-image";
import { memo, useCallback, useEffect, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, { cancelAnimation, Easing, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { Hackathon } from "../../../src/schema.ts";
import { open, SaveButton } from "./event-card";
import { count, Days, money, whereWhen } from "./pass";
import { Poster } from "./poster";
import { T, Tap } from "./ui";
import { useFrame } from "@/frame";
import { SPRING, useStill } from "@/motion";
import { space, useColors } from "@/theme";

/** How long each card stays, in milliseconds. */
const STAYS = 4500;
const ROUND = 28;
const INSET = 8;
const FOOT = 92;
const DASH = 18;

/** The card is made of its own artwork: a heavy blur of it below, the sharp picture lying on top. */
const Card = memo(function Card({ e, width, height, front, saved, onSave }: { e: Hackathon; width: number; height: number; front: boolean; saved: boolean; onSave: (id: string) => void }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: ROUND, boxShadow: c.lift }}>
      <Tap flat onPress={() => open(e.id)} role="link" label={`${e.title}. ${count(e).said}. ${whereWhen(e)}`} style={{ width, height, borderRadius: ROUND, backgroundColor: "#1c1c1f" }}>
        {e.poster && <Image source={e.poster} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={60} transition={300} />}
        {/* dark enough for white writing over any artwork, in both themes */}
        <View style={[StyleSheet.absoluteFill, { experimental_backgroundImage: "linear-gradient(180deg, rgba(12,12,14,0.25) 0%, rgba(12,12,14,0.72) 68%, rgba(12,12,14,0.82) 100%)" }]} />
        <View style={{ margin: INSET, borderRadius: ROUND - INSET, boxShadow: "0 8px 20px rgba(0,0,0,0.45)" }}>
          <Poster src={e.poster} title={e.title} big style={{ height: height - FOOT - INSET, borderRadius: ROUND - INSET }} />
        </View>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingBottom: INSET }}>
          <View style={{ flex: 1, gap: 1 }}>
            <T v="title" numberOfLines={1} style={{ color: "#ffffff" }}>{e.title}</T>
            <T v="small" numberOfLines={1} style={{ color: "rgba(255,255,255,0.82)" }}>{whereWhen(e)}</T>
            <T v="small" numberOfLines={1} style={{ color: "rgba(255,255,255,0.82)" }}>{money(e)}</T>
          </View>
          <Days e={e} size={62} over />
        </View>
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: ROUND, boxShadow: "inset 0 1px 1px rgba(255,255,255,0.3), inset 0 0 0 1px rgba(255,255,255,0.09)" }]} />
      </Tap>
      {front && (
        <View style={{ position: "absolute", top: INSET + 4, right: INSET + 4 }}>
          <SaveButton on={saved} title={e.title} onPress={() => onSave(e.id)} />
        </View>
      )}
    </View>
  );
});

/** Puts one card where it belongs for the place the reel is at, frame by frame. */
function Slide({ index, count: n, pos, step, front, left, layer, children }: { index: number; count: number; pos: SharedValue<number>; step: number; front: boolean; left: number; layer: number; children: ReactNode }) {
  const style = useAnimatedStyle(() => {
    // how far from the front, wrapped round so that the last sits left of the first
    const off = ((((index + n / 2 - pos.get()) % n) + n) % n) - n / 2;
    const far = Math.min(1, Math.abs(off));
    return { opacity: interpolate(far, [0, 1], [1, 0.45]), transform: [{ translateX: off * step - Math.sign(off) * far * step * 0.035 }, { scale: interpolate(far, [0, 1], [1, 0.92]) }] };
  });
  return (
    <Animated.View pointerEvents={front ? "auto" : "none"} accessibilityElementsHidden={!front} importantForAccessibility={front ? "auto" : "no-hide-descendants"} style={[{ position: "absolute", top: 0, left, zIndex: layer }, style]}>
      {children}
    </Animated.View>
  );
}

export function Reel({ events, room, saved, onSave, onShow }: { events: Hackathon[]; room: number; saved: string[]; onSave: (id: string) => void; onShow: (art: string | null) => void }) {
  const c = useColors();
  const calm = useStill();
  const seen = useIsFocused();
  const [turn, setTurn] = useState(0); // counts on for ever; the card in front is what is left after dividing
  const [held, setHeld] = useState(false);
  const pos = useSharedValue(0);
  const from = useSharedValue(0);
  const fill = useSharedValue(0);

  const n = events.length;
  const at = ((turn % n) + n) % n;
  // on its side a phone is short, so there the card is as wide as its height allows
  const { height: tall } = useFrame();
  const width = Math.min(room - 52, 440, Math.max(230, (tall * 0.6 - FOOT - INSET) * 1.9));
  const height = Math.round((width - INSET * 2) / 1.9) + FOOT + INSET;
  const step = width + 10;
  const art = events[at]?.poster ?? null;
  useEffect(() => onShow(art), [art, onShow]);

  const go = useCallback((to: number) => {
    setTurn(to);
    pos.set(calm ? to : withSpring(to, { duration: 650, dampingRatio: 0.95 }));
  }, [calm, pos]);

  // moving on by itself, only while it can be seen, and never under a finger or against the phone's wishes
  useEffect(() => {
    fill.set(0);
    if (calm || held || !seen || n < 2) return;
    fill.set(withTiming(1, { duration: STAYS, easing: Easing.linear }, (finished) => {
      if (finished) scheduleOnRN(go, turn + 1);
    }));
    return () => cancelAnimation(fill);
  }, [turn, calm, held, seen, n, fill, go]);

  const pan = usePanGesture({
    // sideways is ours; up and down stays with the list
    activeOffsetX: [-10, 10],
    failOffsetY: [-14, 14],
    onBegin: () => {
      scheduleOnRN(setHeld, true);
    },
    onActivate: () => {
      from.set(pos.get());
    },
    onUpdate: (e) => {
      pos.set(from.get() - e.translationX / step);
    },
    onDeactivate: (e) => {
      // a flick is enough, and it never skips more than one
      const way = e.translationX < -step * 0.25 || e.velocityX < -450 ? 1 : e.translationX > step * 0.25 || e.velocityX > 450 ? -1 : 0;
      const to = Math.round(from.get()) + way;
      pos.set(withSpring(to, { ...SPRING, velocity: -e.velocityX / step }));
      scheduleOnRN(setTurn, to);
    },
    onFinalize: () => {
      scheduleOnRN(setHeld, false);
    },
  });
  const bar = useAnimatedStyle(() => ({ transform: [{ translateX: (fill.get() - 1) * DASH }] }));

  const reach = Math.ceil(room / 2 / step) + 1;
  return (
    <View style={{ width: room, gap: space.lg }}>
      <GestureDetector gesture={pan}>
        <View
          accessibilityActions={[{ name: "increment", label: "Next hackathon" }, { name: "decrement", label: "Previous hackathon" }]}
          onAccessibilityAction={({ nativeEvent }) => go(turn + (nativeEvent.actionName === "decrement" ? -1 : 1))}
          style={{ height }}
        >
          {events.map((e, i) => {
            const away = Math.min((i - at + n) % n, (at - i + n) % n);
            if (away > reach) return null;
            return (
              <Slide key={e.id} index={i} count={n} pos={pos} step={step} front={away === 0} left={(room - width) / 2} layer={n - away}>
                <Card e={e} width={width} height={height} front={away === 0} saved={saved.includes(e.id)} onSave={onSave} />
              </Slide>
            );
          })}
        </View>
      </GestureDetector>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 5 }} accessible accessibilityLabel={`${at + 1} of ${n}`}>
        {events.map((e, i) => (
          <View key={e.id} style={{ width: DASH, height: 3, borderRadius: 2, overflow: "hidden", backgroundColor: c.line }}>
            {i === at && <Animated.View style={[{ width: DASH, height: 3, borderRadius: 2, backgroundColor: c.accent }, calm || held ? undefined : bar]} />}
          </View>
        ))}
      </View>
    </View>
  );
}
