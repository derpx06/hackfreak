/**
 * The three of them, acting out what is going on: looking for something, asleep, lost, cut off, cheering.
 * Each is drawn in layers (body, eyes, pupils) that move on their own, on the phone's drawing thread.
 */
import { useEffect, useId, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, { type CSSAnimationProperties } from "react-native-reanimated";
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { useStill } from "@/motion";

export type Mood = "happy" | "run" | "find" | "sleep" | "lost" | "offline" | "cheer" | "wave" | "chat" | "ring";

/** The drawing's own size; everything below is in these units. */
const W = 196;
const H = 118;
const INK = "#1b1630";
export const PALS = [
  { body: "M62 98C62 52 77 24 100 24s38 28 38 74c0 8-11 10-38 10s-38-2-38-10Z", mid: 100, feet: [84, 116, 108, 10, 5], eyes: [88, 112, 58, 8.5, 10, 5.2], mouth: [100, 75, 7], light: "#9c85ff", dark: "#4a2fd0" },
  { body: "M16 100c0-33 13-54 32-54s32 21 32 54c0 7-10 9-32 9s-32-2-32-9Z", mid: 48, feet: [35, 61, 109, 8, 4], eyes: [39, 57, 74, 6.5, 7.8, 4], mouth: [48, 87, 5], light: "#ff94a8", dark: "#e43d63" },
  { body: "M122 101c0-27 12-43 29-43s29 16 29 43c0 6-9 8-29 8s-29-2-29-8Z", mid: 151, feet: [139, 163, 109, 7, 3.5], eyes: [143, 160, 80, 5.5, 6.5, 3.3], mouth: [151.5, 91, 4], light: "#5fe0b0", dark: "#0f8a62" },
] as const;
type Pal = (typeof PALS)[number];

type Frames = CSSAnimationProperties["animationName"];
type Act = { frames: Frames; ms: number; wait?: number; times?: number };
type Move = { translateX: number } | { translateY: number } | { scaleX: number } | { scaleY: number } | { rotate: string };
const to = (...transform: Move[]) => ({ transform: transform as never });

/** One moving layer. With no act it simply stands. */
function Layer({ act, origin, paused, children }: { act?: Act | undefined; origin?: [number, number] | undefined; paused: boolean; children: ReactNode }) {
  const calm = useStill();
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        origin && { transformOrigin: [`${(origin[0] / W) * 100}%`, `${(origin[1] / H) * 100}%`, 0] },
        act && !calm && { animationName: act.frames, animationDuration: act.ms, animationDelay: act.wait ?? 0, animationIterationCount: act.times ?? "infinite", animationTimingFunction: "ease-in-out", animationPlayState: paused ? "paused" : "running" },
      ]}
    >
      {children}
    </Animated.View>
  );
}
const Draw = ({ children }: { children: ReactNode }) => <Svg width="100%" height="100%" viewBox={`0 0 ${W} ${H}`}>{children}</Svg>;

const BREATHE: Frames = { "0%, 100%": to({ scaleX: 1 }, { scaleY: 1 }), "50%": to({ scaleX: 1.012 }, { scaleY: 0.965 }) };
// a hop with weight: down before it, stretched in the air, squashed on landing
const HOP = (high: number, lean = 0): Frames => ({
  "0%, 100%": to({ translateY: 0 }, { rotate: "0deg" }, { scaleX: 1.07 }, { scaleY: 0.9 }),
  "40%": to({ translateY: -high }, { rotate: `${lean}deg` }, { scaleX: 0.96 }, { scaleY: 1.05 }),
  "75%": to({ translateY: 0 }, { rotate: "0deg" }, { scaleX: 1 }, { scaleY: 1 }),
});
const body = (mood: Mood, i: number): Act => {
  switch (mood) {
    case "run": return { frames: HOP(15, 3), ms: 620, wait: [90, 0, 180][i]! };
    case "cheer": return { frames: HOP(24, [0, -7, 7][i]!), ms: 560, wait: [0, 110, 200][i]! };
    case "find": return { frames: { "0%, 100%": to({ rotate: "-3deg" }), "50%": to({ rotate: "3deg" }) }, ms: 2600 };
    case "sleep": return { frames: { "0%, 100%": to({ scaleX: 1 }, { scaleY: 1 }), "50%": to({ scaleX: 1.03 }, { scaleY: 0.93 }) }, ms: 4200, wait: i * 350 };
    case "lost":
    case "offline": return { frames: { "0%, 20%, 100%": to({ rotate: "0deg" }), "35%, 60%": to({ rotate: `${[4, -6, 6][i]!}deg` }) }, ms: 4600, wait: i * 260 };
    case "wave": return i === 2 ? { frames: { "0%, 100%": to({ rotate: "2deg" }), "50%": to({ rotate: "6deg" }) }, ms: 1200 } : { frames: BREATHE, ms: 3400, wait: i * 300 };
    default: return { frames: BREATHE, ms: 3400, wait: i * 420 };
  }
};
const look = (mood: Mood, i: number): Act | undefined => {
  switch (mood) {
    case "run": return { frames: { "0%, 100%": to({ translateX: 2.4 }) }, ms: 1000 };
    case "find": return { frames: { "0%, 100%": to({ translateX: -3.4 }), "50%": to({ translateX: 3.4 }) }, ms: 2600 };
    case "lost":
    case "offline": return { frames: { "0%, 100%": to({ translateX: 0 }, { translateY: 0 }), "15%, 35%": to({ translateX: -3 }, { translateY: -1 }), "50%, 75%": to({ translateX: 3 }, { translateY: -2 }) }, ms: 4600, wait: i * 200 };
    case "ring":
    case "cheer": return { frames: { "0%, 100%": to({ translateY: -2.4 }) }, ms: 1000 };
    case "chat": return { frames: { "0%, 100%": to({ translateX: 2.4 }, { translateY: -1.6 }) }, ms: 1000 };
    default: return { frames: { "0%, 30%, 100%": to({ translateX: 0 }), "36%, 50%": to({ translateX: 2.6 }), "58%, 74%": to({ translateX: -2.6 }) }, ms: 7000, wait: i * 500 };
  }
};
const BLINK: Frames = { "0%, 45%, 51%, 100%": to({ scaleY: 1 }), "48%": to({ scaleY: 0.08 }) };

function One({ p, i, mood, id, paused }: { p: Pal; i: number; mood: Mood; id: string; paused: boolean }) {
  const [l, r, y, rx, ry, pupil] = p.eyes;
  const [fl, fr, fy, frx, fry] = p.feet;
  const [mx, my, m] = p.mouth;
  const asleep = mood === "sleep";
  const sad = mood === "lost" || mood === "offline";
  const pair = [l, r];
  return (
    <>
      {/* it stays on the ground while its owner is in the air */}
      {(mood === "run" || mood === "cheer") && (
        <Layer paused={paused} origin={[p.mid, 112]} act={{ ...body(mood, i), frames: { "0%, 75%, 100%": { opacity: 0.22, ...to({ scaleX: 1 }) }, "40%": { opacity: 0.08, ...to({ scaleX: 0.7 }) } } }}>
          <Draw><Ellipse cx={p.mid} cy={112.5} rx={(fr - fl) * 0.95} ry={3.4} fill="#000" /></Draw>
        </Layer>
      )}
      <Layer act={body(mood, i)} origin={[p.mid, 110]} paused={paused}>
        <Draw>
          <Defs>
            <RadialGradient id={id} cx="35%" cy="25%" r="85%"><Stop offset="0" stopColor={p.light} /><Stop offset="1" stopColor={p.dark} /></RadialGradient>
          </Defs>
          <Ellipse cx={fl} cy={fy} rx={frx} ry={fry} fill={p.dark} />
          <Ellipse cx={fr} cy={fy} rx={frx} ry={fry} fill={p.dark} />
          {i === 0 && <Path d="M100 26c0-10 4-14 11-15" fill="none" stroke={p.dark} strokeWidth={3.5} strokeLinecap="round" />}
          <Path d={p.body} fill={`url(#${id})`} />
          {pair.map((x, side) => <Ellipse key={x} cx={x + (side ? 1 : -1) * rx * 1.05} cy={y + ry * 1.15} rx={rx * 0.62} ry={ry * 0.34} fill="#ff9db4" opacity={mood === "cheer" ? 0.85 : 0.55} />)}
          {asleep && pair.map((x) => <Path key={x} d={`M${x - rx * 0.8} ${y}q${rx * 0.8} ${ry * 0.7} ${rx * 1.6} 0`} fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />)}
          {mood === "cheer" ? <Path d={`M${mx - m} ${my - 1}h${m * 2}c0 ${m * 1.7}-${m * 2} ${m * 1.7}-${m * 2} 0Z`} fill={INK} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
            : asleep ? <Circle cx={mx} cy={my + 1} r={m * 0.4} fill={INK} />
            : <Path d={sad ? `M${mx - m * 0.8} ${my + 3}q${m * 0.8} ${-m * 0.8} ${m * 1.6} 0` : `M${mx - m} ${my}q${m} ${m} ${m * 2} 0`} fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />}
        </Draw>
        {i === 0 && (
          <Layer paused={paused} act={mood === "offline" ? { frames: { "0%, 100%": { opacity: 0.25 }, "50%": { opacity: 1 } }, ms: 1300 } : undefined}>
            <Draw><Circle cx={113} cy={11} r={5.5} fill={mood === "offline" ? "#ff5c7a" : "#ffb938"} /></Draw>
          </Layer>
        )}
        {!asleep && (
          <Layer act={mood === "cheer" ? undefined : { frames: BLINK, ms: 4300 + i * 900, wait: i * 700 }} origin={[p.mid, y]} paused={paused}>
            <Draw>{pair.map((x) => <Ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} fill="#fff" />)}</Draw>
            <Layer act={look(mood, i)} paused={paused}>
              <Draw>
                {pair.map((x) => (
                  <G key={x}>
                    <Circle cx={x} cy={y + 1} r={pupil} fill={INK} />
                    <Circle cx={x + pupil * 0.38} cy={y + 1 - pupil * 0.4} r={pupil * 0.36} fill="#fff" />
                  </G>
                ))}
              </Draw>
            </Layer>
          </Layer>
        )}
        {i > 0 && (
          <View style={StyleSheet.absoluteFill}>
            <Draw>
              {i === 1 ? (
                <G>
                  <Path d="M19 74C17 33 79 33 77 74" fill="none" stroke="#2c2748" strokeWidth={5} strokeLinecap="round" />
                  <Rect x={12} y={66} width={11} height={20} rx={5.5} fill="#2c2748" />
                  <Rect x={73} y={66} width={11} height={20} rx={5.5} fill="#2c2748" />
                </G>
              ) : (
                <G fill="none" stroke="#14101f" strokeWidth={2}>
                  <Circle cx={l} cy={y} r={8} />
                  <Circle cx={r} cy={y} r={8} />
                  <Path d={`M${l + 8} ${y - 1}q${(r - l - 16) / 2} -2 ${r - l - 16} 0`} />
                </G>
              )}
            </Draw>
          </View>
        )}
      </Layer>
    </>
  );
}

const BITS = [[-62, -30, "#ff5c7a"], [-44, -46, "#ffb938"], [-22, -54, "#5fe0b0"], [4, -58, "#9c85ff"], [28, -54, "#ff94a8"], [48, -44, "#ffb938"], [66, -28, "#8a6bff"], [-72, -8, "#5fe0b0"], [76, -6, "#ff5c7a"]] as const;

/** What they hold, hear or dream of. */
function Prop({ mood, paused }: { mood: Mood; paused: boolean }) {
  switch (mood) {
    case "find":
      return (
        <Layer paused={paused} act={{ frames: { "0%, 100%": to({ translateX: -46 }, { translateY: 4 }, { rotate: "-10deg" }), "50%": to({ translateX: 46 }, { translateY: -2 }, { rotate: "10deg" }) }, ms: 2600 }}>
          <Draw>
            <Path d="M109 89l13 15" stroke="#2c2748" strokeWidth={7} strokeLinecap="round" />
            <Circle cx={100} cy={78} r={15} fill="rgba(255,255,255,0.28)" stroke="#2c2748" strokeWidth={4.5} />
            <Path d="M91 74q3-6 9-7" stroke="#fff" strokeWidth={2.6} strokeLinecap="round" fill="none" />
          </Draw>
        </Layer>
      );
    case "sleep":
      return [0, 1, 2].map((k) => (
        <Layer key={k} paused={paused} act={{ frames: { "0%": { opacity: 0, ...to({ translateX: 0 }, { translateY: 8 }) }, "25%": { opacity: 1, ...to({ translateX: 4 }, { translateY: 0 }) }, "100%": { opacity: 0, ...to({ translateX: 16 }, { translateY: -26 }) } }, ms: 3900, wait: k * 1300 }}>
          <Draw><Path d={`M${128 + k * 3} ${22}h${9 + k}l-${9 + k} ${10 + k}h${9 + k}`} fill="none" stroke="#9c85ff" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /></Draw>
        </Layer>
      ));
    case "lost":
      return (
        <Layer paused={paused} origin={[42, 24]} act={{ frames: { "0%, 100%": to({ translateY: 0 }, { rotate: "-8deg" }), "50%": to({ translateY: -6 }, { rotate: "10deg" }) }, ms: 1900 }}>
          <Draw>
            <Path d="M34 14c0-12 18-12 18 0 0 7-9 7-9 14" fill="none" stroke="#ffb938" strokeWidth={5} strokeLinecap="round" />
            <Circle cx={43} cy={37} r={3} fill="#ffb938" />
          </Draw>
        </Layer>
      );
    case "offline":
      return (
        <Layer paused={paused} act={{ frames: { "0%, 100%": to({ translateX: -4 }), "50%": to({ translateX: 6 }) }, ms: 3400 }}>
          <Draw>
            <Path d="M136 40a10 10 0 0 1 1-20 14 14 0 0 1 27-2 11 11 0 0 1 3 22Z" fill="#aca7c6" />
            <Path d="M137 43l30-28" stroke="#ff5c7a" strokeWidth={4.5} strokeLinecap="round" />
          </Draw>
        </Layer>
      );
    case "cheer":
      return BITS.map(([x, y, fill], k) => (
        <Layer key={k} paused={paused} act={{ frames: { "0%": { opacity: 0, ...to({ translateX: 0 }, { translateY: 0 }) }, "12%": { opacity: 1 }, "60%": { opacity: 1, ...to({ translateX: x }, { translateY: y }) }, "100%": { opacity: 0, ...to({ translateX: x * 1.15 }, { translateY: y + 34 }) } }, ms: 1680, wait: (k % 3) * 120 }}>
          <Draw>{k % 2 ? <Circle cx={98} cy={44} r={3.2} fill={fill} /> : <Rect x={95} y={40} width={6} height={9} rx={1.6} fill={fill} transform={`rotate(${k * 40} 98 44)`} />}</Draw>
        </Layer>
      ));
    case "wave":
      return (
        <Layer paused={paused} origin={[176, 92]} act={{ frames: { "0%, 100%": to({ rotate: "-8deg" }), "50%": to({ rotate: "26deg" }) }, ms: 520 }}>
          <Draw>
            <Path d="M176 92l9-17" stroke="#0f8a62" strokeWidth={6.5} strokeLinecap="round" />
            <Circle cx={186} cy={72} r={6} fill="#5fe0b0" />
          </Draw>
        </Layer>
      );
    case "chat":
      return (
        <>
          <View style={StyleSheet.absoluteFill}><Draw><Path d="M142 8h38a10 10 0 0 1 10 10v12a10 10 0 0 1-10 10h-22l-9 9v-9h-7a10 10 0 0 1-10-10V18a10 10 0 0 1 10-10Z" fill="#ffffff" stroke="#dcd8ee" strokeWidth={1.5} /></Draw></View>
          {[0, 1, 2].map((k) => (
            <Layer key={k} paused={paused} act={{ frames: { "0%, 60%, 100%": { opacity: 0.35, ...to({ translateY: 0 }) }, "30%": { opacity: 1, ...to({ translateY: -4 }) } }, ms: 1200, wait: k * 160 }}>
              <Draw><Circle cx={150 + k * 11} cy={24} r={3.4} fill="#5b3df0" /></Draw>
            </Layer>
          ))}
        </>
      );
    case "ring":
      return (
        <Layer paused={paused} origin={[42, 4]} act={{ frames: { "0%, 50%, 100%": to({ rotate: "0deg" }), "8%, 24%, 40%": to({ rotate: "18deg" }), "16%, 32%": to({ rotate: "-18deg" }) }, ms: 1900 }}>
          <Draw>
            <Circle cx={42} cy={33} r={4} fill="#c77f00" />
            <Path d="M29 30c4-4 3-9 4-14 1-6 5-9 9-9s8 3 9 9c1 5 0 10 4 14Z" fill="#ffb938" stroke="#c77f00" strokeWidth={1.6} strokeLinejoin="round" />
            <Circle cx={42} cy={5.500} r={2.600} fill="#c77f00" />
          </Draw>
        </Layer>
      );
    default:
      return null;
  }
}

/** `paused` when nobody can see them, so that they cost no battery. */
export function Crew({ mood = "happy", size = 150, paused = false }: { mood?: Mood; size?: number; paused?: boolean }) {
  const id = useId();
  const [poked, setPoked] = useState(0);
  // a poke is answered with a jump for joy
  useEffect(() => {
    if (!poked) return;
    const t = setTimeout(() => setPoked(0), 1680);
    return () => clearTimeout(t);
  }, [poked]);
  const now = poked ? "cheer" : mood;
  const k = size / W;
  return (
    <Pressable onPress={() => setPoked((n) => n + 1)} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: H * k }}>
      {/* drawn at its own size and scaled, so that every movement scales with it */}
      <View key={now} pointerEvents="none" style={{ width: W, height: H, transformOrigin: "top left", transform: [{ scale: k }] }}>
        {PALS.map((p, i) => <One key={i} p={p} i={i} mood={now} id={`${id}${i}`} paused={paused} />)}
        <Prop mood={now} paused={paused} />
      </View>
    </Pressable>
  );
}
