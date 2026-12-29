/**
 * Small movements that answer what a finger does. All of it runs on the phone's drawing thread, so it stays smooth
 * while the app is busy, and all of it stands still when the phone asks for that.
 */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cubicBezier, Easing, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

let still = false;
const listeners = new Set<(value: boolean) => void>();
const tell = (value: boolean) => {
  still = value;
  for (const listener of listeners) listener(value);
};
AccessibilityInfo.isReduceMotionEnabled().then(tell);
AccessibilityInfo.addEventListener("reduceMotionChanged", tell);

export function useStill() {
  const [value, set] = useState(still);
  useEffect(() => {
    listeners.add(set);
    set(still);
    return () => void listeners.delete(set);
  }, []);
  return value;
}

/** Quick away, soft landing. The same curve for everything no finger is on. */
export const EASE = Easing.bezier(0.23, 1, 0.32, 1);
const CURVE = cubicBezier(0.23, 1, 0.32, 1);
/** What follows a finger, or takes over from one. */
export const SPRING = { duration: 420, dampingRatio: 0.86 } as const;

const Animatable = Animated.createAnimatedComponent(Pressable);

/** Sinks a little under the finger. Wide rows (`flat`) only light up. Colours change over smoothly too. */
export function Springy({ style, children, flat, ...rest }: Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children: ReactNode; flat?: boolean | undefined }) {
  const calm = useStill();
  const [down, setDown] = useState(false);
  return (
    <Animatable
      {...rest}
      onPressIn={() => !flat && setDown(true)}
      onPressOut={() => setDown(false)}
      style={[style, { transform: [{ scale: down && !calm ? 0.965 : 1 }], transitionProperty: ["transform", "backgroundColor", "borderColor"], transitionDuration: down ? 110 : 180, transitionTimingFunction: CURVE }]}
    >
      {children}
    </Animatable>
  );
}

/** Slides between places or fades when its style changes. */
export function Glide({ style, children }: { style: StyleProp<ViewStyle>; children?: ReactNode }) {
  const calm = useStill();
  return <Animated.View style={[style, { transitionProperty: ["transform", "opacity", "backgroundColor"], transitionDuration: calm ? 0 : 240, transitionTimingFunction: CURVE }]}>{children}</Animated.View>;
}

/** Comes into place the first time it is drawn, from below or (`side`) from the side. `order` staggers neighbours. */
export function Enter({ order = 0, from = 10, side = 0, style, children }: { order?: number; from?: number; side?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const calm = useStill();
  const start = side ? { translateX: side } : { translateY: from };
  const end = side ? { translateX: 0 } : { translateY: 0 };
  return (
    <Animated.View style={[style, { animationName: { from: { opacity: 0, ...(!calm && { transform: [start] }) }, to: { opacity: 1, ...(!calm && { transform: [end] }) } }, animationDuration: 260, animationDelay: order * 45, animationTimingFunction: CURVE, animationFillMode: "both" }]}>
      {children}
    </Animated.View>
  );
}

/** Jumps once each time `when` changes, but not when first drawn. */
export function Pop({ when, turn = false, children }: { when: unknown; turn?: boolean; children: ReactNode }) {
  const calm = useStill();
  const at = useSharedValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (calm) return;
    at.set(turn ? 0 : 0.7);
    at.set(withSpring(1, { duration: 380, dampingRatio: 0.6 }));
  }, [when, at, calm, turn]);
  const style = useAnimatedStyle(() => ({ transform: turn ? [{ rotate: `${(at.get() - 1) * 90}deg` }] : [{ scale: at.get() }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Turns round and round while something is being fetched. */
export function Spin({ on, children }: { on: boolean; children: ReactNode }) {
  const calm = useStill();
  return <Animated.View style={on && !calm ? { animationName: { from: { transform: [{ rotate: "0deg" }] }, to: { transform: [{ rotate: "360deg" }] } }, animationDuration: 900, animationIterationCount: "infinite", animationTimingFunction: "linear" } : undefined}>{children}</Animated.View>;
}
