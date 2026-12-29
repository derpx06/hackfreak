/** The three little characters from the website. They hop while loading, and when poked. */
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Pressable } from "react-native";
import { useStill } from "@/motion";
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from "react-native-svg";

export type Mood = "happy" | "run" | "sleep" | "lost";

const PALS = [
  { body: "M62 98C62 52 77 24 100 24s38 28 38 74c0 8-11 10-38 10s-38-2-38-10Z", feet: [84, 116, 108, 10, 5], eyes: [88, 112, 58, 8.5, 10, 5.2], mouth: "M93 75q7 7 14 0", light: "#9c85ff", dark: "#4a2fd0" },
  { body: "M16 100c0-33 13-54 32-54s32 21 32 54c0 7-10 9-32 9s-32-2-32-9Z", feet: [35, 61, 109, 8, 4], eyes: [39, 57, 74, 6.5, 7.8, 4], mouth: "M43 87q5 5 10 0", light: "#ff94a8", dark: "#e43d63" },
  { body: "M122 101c0-27 12-43 29-43s29 16 29 43c0 6-9 8-29 8s-29-2-29-8Z", feet: [139, 163, 109, 7, 3.5], eyes: [143, 160, 80, 5.5, 6.5, 3.3], mouth: "M147.5 91q4 4 8 0", light: "#5fe0b0", dark: "#0f8a62" },
] as const;

export function Crew({ mood = "happy", size = 150 }: { mood?: Mood; size?: number }) {
  const hop = useRef(new Animated.Value(0)).current;
  const [poked, setPoked] = useState(0);
  const breath = useRef(new Animated.Value(1)).current;
  const calm = useStill();
  useEffect(() => {
    if (calm) return;
    const half = (toValue: number) => Animated.timing(breath, { toValue, duration: 1700, easing: Easing.inOut(Easing.sin), useNativeDriver: true });
    const loop = Animated.loop(Animated.sequence([half(0.965), half(1)]));
    loop.start();
    return () => loop.stop();
  }, [breath, calm]);
  useEffect(() => {
    let jumping: Animated.CompositeAnimation | null = null;
    if (!calm && (mood === "run" || poked)) {
      const jump = Animated.sequence([
        Animated.timing(hop, { toValue: -14, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      ]);
      jumping = mood === "run" ? Animated.loop(jump) : jump;
      jumping.start();
    }
    return () => jumping?.stop();
  }, [mood, poked, hop, calm]);
  const asleep = mood === "sleep";
  return (
    <Pressable onPress={() => setPoked((n) => n + 1)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View style={{ transform: [{ translateY: hop }, { scaleY: breath }] }}>
        <Svg width={size} height={Math.round(size * 0.6)} viewBox="0 0 196 118">
          <Defs>
            {PALS.map((p, i) => (
              <RadialGradient key={i} id={`pal${i}`} cx="35%" cy="25%" r="85%">
                <Stop offset="0" stopColor={p.light} />
                <Stop offset="1" stopColor={p.dark} />
              </RadialGradient>
            ))}
          </Defs>
          {PALS.map((p, i) => {
            const [l, r, y, rx, ry, pupil] = p.eyes;
            const [fl, fr, fy, frx, fry] = p.feet;
            return (
              <G key={i}>
                <Ellipse cx={fl} cy={fy} rx={frx} ry={fry} fill={p.dark} />
                <Ellipse cx={fr} cy={fy} rx={frx} ry={fry} fill={p.dark} />
                {i === 0 && <Path d="M100 26c0-10 4-14 11-15" fill="none" stroke={p.dark} strokeWidth={3.5} strokeLinecap="round" />}
                {i === 0 && <Circle cx={113} cy={11} r={5.5} fill="#ffb938" />}
                <Path d={p.body} fill={`url(#pal${i})`} />
                <Ellipse cx={l - rx * 1.05} cy={y + ry * 1.15} rx={rx * 0.62} ry={ry * 0.34} fill="#ff9db4" opacity={0.55} />
                <Ellipse cx={r + rx * 1.05} cy={y + ry * 1.15} rx={rx * 0.62} ry={ry * 0.34} fill="#ff9db4" opacity={0.55} />
                {[l, r].map((x) =>
                  asleep ? (
                    <Path key={x} d={`M${x - rx * 0.8} ${y}q${rx * 0.8} ${ry * 0.7} ${rx * 1.6} 0`} fill="none" stroke="#1b1630" strokeWidth={2.6} strokeLinecap="round" />
                  ) : (
                    <G key={x}>
                      <Ellipse cx={x} cy={y} rx={rx} ry={ry} fill="#fff" />
                      <Circle cx={mood === "run" ? x + 2.5 : x} cy={y + 1} r={pupil} fill="#1b1630" />
                      <Circle cx={x + pupil * 0.38 + (mood === "run" ? 2.5 : 0)} cy={y + 1 - pupil * 0.4} r={pupil * 0.36} fill="#fff" />
                    </G>
                  ),
                )}
                <Path d={p.mouth} fill="none" stroke="#1b1630" strokeWidth={2.6} strokeLinecap="round" />
                {i === 1 && (
                  <G>
                    <Path d="M19 74C17 33 79 33 77 74" fill="none" stroke="#2c2748" strokeWidth={5} strokeLinecap="round" />
                    <Rect x={12} y={66} width={11} height={20} rx={5.5} fill="#2c2748" />
                    <Rect x={73} y={66} width={11} height={20} rx={5.5} fill="#2c2748" />
                  </G>
                )}
                {i === 2 && (
                  <G fill="none" stroke="#14101f" strokeWidth={2}>
                    <Circle cx={l} cy={y} r={8} />
                    <Circle cx={r} cy={y} r={8} />
                    <Path d={`M${l + 8} ${y - 1}q${(r - l - 16) / 2} -2 ${r - l - 16} 0`} />
                  </G>
                )}
              </G>
            );
          })}
        </Svg>
      </Animated.View>
    </Pressable>
  );
}
