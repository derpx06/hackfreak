/**
 * The first second: the logo exactly where the phone's own splash screen left it. Its three dots draw
 * together, turn, and spring apart again; the name rises under them, and the app is behind.
 */
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, { Easing, interpolate, useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue } from "react-native-reanimated";
import * as SplashScreen from "expo-splash-screen";
import { scheduleOnRN } from "react-native-worklets";
import { Aurora } from "./aurora";
import { T } from "./ui";
import { EASE, Enter, useStill } from "@/motion";
import { useColors } from "@/theme";

/** The logo's size on the phone's splash screen: `imageWidth` in app.json. It is drawn on a grid of 32. */
const LOGO = 112;
const K = LOGO / 32;
const DOTS = [[16, 9, "#8a6bff"], [8.5, 22, "#ff5c7a"], [23.5, 22, "#21b98a"]] as const;
const R = 7;
/** Where the three balance, and what they turn about. */
const MID = [16, 53 / 3] as const;
const NAME = [..."Hackzy"];

function Dot({ x, y, fill, apart, turn }: { x: number; y: number; fill: string; apart: SharedValue<number>; turn: SharedValue<number> }) {
  const place = useAnimatedStyle(() => ({ transform: [{ translateX: (x - MID[0]) * K * apart.get() }, { translateY: (y - MID[1]) * K * apart.get() }] }));
  // flat at first, like the picture it takes over from; then it is a ball, lit from above however far it has turned
  const lit = useAnimatedStyle(() => ({ opacity: Math.min(1, turn.get() * 2), transform: [{ rotate: `${-turn.get() * 360}deg` }] }));
  const size = R * 2 * K;
  return (
    <Animated.View style={[{ position: "absolute", left: (MID[0] - R) * K, top: (MID[1] - R) * K, width: size, height: size, borderRadius: size / 2, backgroundColor: fill }, place]}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size / 2, boxShadow: `0 10px 22px ${fill}66, inset 0 3px 5px rgba(255,255,255,0.55), inset 0 -7px 12px rgba(20,8,60,0.28)` }, lit]} />
    </Animated.View>
  );
}

/** One letter of the name. All of them follow one value, so that the name keeps time with the dots on any phone. */
function Letter({ letter, i, word }: { letter: string; i: number; word: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    const at = Math.min(1, Math.max(0, word.get() * 1.6 - i * 0.12));
    // a little past its place, and back
    const up = 1 + 2.4 * (at - 1) ** 3 + 1.4 * (at - 1) ** 2;
    return { opacity: Math.min(1, at * 2), transform: [{ translateY: (1 - up) * 26 }, { scale: 0.8 + up * 0.2 }] };
  });
  return <Animated.View style={style}><T v="display" style={{ fontSize: 46, lineHeight: 56, letterSpacing: -1.4 }}>{letter}</T></Animated.View>;
}

/** A ring of light that leaves as the dots spring apart. */
function Ring({ go, late }: { go: SharedValue<number>; late: number }) {
  const c = useColors();
  const style = useAnimatedStyle(() => {
    const at = interpolate(go.get(), [late, 1], [0, 1], "clamp");
    return { opacity: at === 0 ? 0 : (1 - at) * 0.55, transform: [{ scale: 0.5 + at * 2.6 }] };
  });
  return <Animated.View style={[{ position: "absolute", left: MID[0] * K - 60, top: MID[1] * K - 60, width: 120, height: 120, borderRadius: 60, borderWidth: 1.5, borderColor: c.accent }, style]} />;
}

export function Opening() {
  const c = useColors();
  const calm = useStill();
  const [over, setOver] = useState(false);
  const [ready, setReady] = useState(false);
  const [begun, setBegun] = useState(false);
  // the phone's own splash holds the logo until the app behind this one is built, so that nothing here stutters
  useEffect(() => {
    if (!ready) return;
    const idle = requestIdleCallback(() => {
      requestAnimationFrame(() => {
        SplashScreen.hide();
        setBegun(true);
      });
    }, { timeout: 2500 });
    return () => cancelIdleCallback(idle);
  }, [ready]);

  const apart = useSharedValue(1);
  const turn = useSharedValue(0);
  const ring = useSharedValue(0);
  const rise = useSharedValue(0);
  const word = useSharedValue(0);
  const leave = useSharedValue(0);
  useEffect(() => {
    if (!begun) return;
    if (!calm) {
      apart.set(withDelay(160, withSequence(withTiming(0.2, { duration: 340, easing: Easing.bezier(0.6, 0, 0.3, 1) }), withSpring(1, { duration: 560, dampingRatio: 0.5 }))));
      turn.set(withDelay(160, withTiming(1, { duration: 860, easing: Easing.bezier(0.5, 0, 0.15, 1) })));
      ring.set(withDelay(500, withTiming(1, { duration: 1000, easing: EASE })));
      word.set(withDelay(700, withTiming(1, { duration: 760, easing: Easing.linear })));
      rise.set(withDelay(620, withSpring(1, { duration: 520, dampingRatio: 0.8 })));
    }
    leave.set(withDelay(calm ? 600 : 1750, withTiming(1, { duration: 340, easing: EASE }, () => scheduleOnRN(setOver, true))));
  }, [begun, calm, apart, turn, ring, rise, word, leave]);

  const page = useAnimatedStyle(() => ({ opacity: 1 - leave.get() }));
  const all = useAnimatedStyle(() => ({ transform: [{ translateY: rise.get() * -30 }, { scale: 1 + leave.get() * 0.35 }] }));
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.get() * 360}deg` }] }));

  if (over) return null;
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={() => setReady(true)}
      style={[StyleSheet.absoluteFill, { zIndex: 10, backgroundColor: c.bg, alignItems: "center", justifyContent: "center" }, page]}
    >
      {begun && <Enter from={0} order={2} style={StyleSheet.absoluteFill}><Aurora /></Enter>}
      <Animated.View style={[{ width: LOGO, height: LOGO }, all]}>
        <Ring go={ring} late={0} />
        <Ring go={ring} late={0.18} />
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [MID[0] * K, MID[1] * K, 0] }, spin]}>
          {DOTS.map(([x, y, fill]) => <Dot key={fill} x={x} y={y} fill={fill} apart={apart} turn={turn} />)}
        </Animated.View>
        {!calm && (
          <View style={{ position: "absolute", top: LOGO + 14, left: -100, right: -100, flexDirection: "row", justifyContent: "center" }}>
            {NAME.map((letter, i) => <Letter key={i} letter={letter} i={i} word={word} />)}
          </View>
        )}
      </Animated.View>
    </Animated.View>
  );
}
