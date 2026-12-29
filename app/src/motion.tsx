/** Small movements that answer what a finger does. All of them stand still when the phone asks for that. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, LayoutAnimation, Pressable, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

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

const useValue = (start: number) => useRef(new Animated.Value(start)).current;
const spring = (value: Animated.Value, toValue: number, bounciness = 8) => Animated.spring(value, { toValue, bounciness, speed: 24, useNativeDriver: true });
export const ease = (value: Animated.Value, toValue: number, duration = 220, delay = 0) => Animated.timing(value, { toValue, duration, delay, easing: Easing.out(Easing.cubic), useNativeDriver: true });

const Animatable = Animated.createAnimatedComponent(Pressable);

/** Sinks a little under the finger and springs back. */
export function Springy({ style, children, flat, ...rest }: Omit<PressableProps, "style" | "children"> & { style?: StyleProp<ViewStyle>; children: ReactNode; flat?: boolean | undefined }) {
  const scale = useValue(1);
  const calm = useStill();
  return (
    <Animatable {...rest} onPressIn={() => !calm && !flat && spring(scale, 0.95, 0).start()} onPressOut={() => spring(scale, 1, 12).start()} style={[style, { transform: [{ scale }] }]}>
      {children}
    </Animatable>
  );
}

/** Rises into place the first time it is drawn. `order` staggers neighbours. */
export function Enter({ order = 0, from = 14, style, children }: { order?: number; from?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const calm = useStill();
  const at = useValue(calm ? 1 : 0);
  useEffect(() => {
    ease(at, 1, 280, order * 45).start();
  }, [at, order]);
  return <Animated.View style={[style, { opacity: at, transform: [{ translateY: at.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }] }]}>{children}</Animated.View>;
}

/** Jumps once each time `when` changes, but not when first drawn. */
export function Pop({ when, turn, children }: { when: unknown; turn?: boolean; children: ReactNode }) {
  const calm = useStill();
  const at = useValue(1);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (calm) return;
    at.setValue(turn ? 0 : 0.6);
    spring(at, 1, 16).start();
  }, [when, at, calm, turn]);
  const style = turn ? { transform: [{ rotate: at.interpolate({ inputRange: [0, 1], outputRange: ["-120deg", "0deg"] }) }] } : { transform: [{ scale: at }] };
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Turns round and round while something is being fetched. */
export function Spin({ on, children }: { on: boolean; children: ReactNode }) {
  const calm = useStill();
  const at = useValue(0);
  useEffect(() => {
    if (!on || calm) return;
    const loop = Animated.loop(Animated.timing(at, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => {
      loop.stop();
      at.setValue(0);
    };
  }, [on, at, calm]);
  return <Animated.View style={{ transform: [{ rotate: at.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "360deg"] }) }] }}>{children}</Animated.View>;
}

/** Call just before a change that adds or removes something small, so the rest slides to make room. */
export function shuffle() {
  if (!still) LayoutAnimation.configureNext(LayoutAnimation.create(200, "easeInEaseOut", "opacity"));
}
