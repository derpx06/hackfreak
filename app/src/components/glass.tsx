/**
 * Frosted glass. A bar made of it blurs whatever its screen draws underneath; each screen puts that
 * part inside `<Behind of="...">`, and the bar outside it.
 */
import { BlurTargetView, BlurView } from "expo-blur";
import { createRef, useEffect, useState, type ComponentRef, type ReactNode } from "react";
import { PixelRatio, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useColors } from "@/theme";

const screens = { explore: createRef<ComponentRef<typeof View>>(), saved: createRef<ComponentRef<typeof View>>(), settings: createRef<ComponentRef<typeof View>>(), people: createRef<ComponentRef<typeof View>>(), community: createRef<ComponentRef<typeof View>>(), event: createRef<ComponentRef<typeof View>>() };
export type Screen = keyof typeof screens;

/** How far the blur spreads, in dp: far enough that only colours come through, never words. */
const SPREAD = 44;
const TINT = 20;
// the library multiplies by 4 and counts in screen dots, of which a sharp screen has more
const REDUCE = (TINT * 4) / (SPREAD * PixelRatio.get());
// before Android 12 there is no blur to be had, so the glass is nearly solid there
const REAL = Platform.OS !== "android" || Number(Platform.Version) >= 31;

export const Behind = ({ of, style, children }: { of: Screen; style?: StyleProp<ViewStyle>; children: ReactNode }) => (
  <BlurTargetView ref={screens[of]} style={[{ flex: 1 }, style]}>{children}</BlurTargetView>
);

/** A bar of glass, with a `key` of its own if what is behind it can change: the strength is lost with every new target. Its corners are round and its edge is lit on the side that faces the page. */
export function Glass({ of, edge = "top", round = 26 }: { of: Screen; edge?: "top" | "bottom"; round?: number }) {
  const c = useColors();
  // expo-blur drops the strength it was given at the moment it is joined to its target, so it is told again after that
  // (a second time as well, for a phone that was still busy the first time)
  const [told, setTold] = useState(0);
  useEffect(() => {
    const again = [60, 600].map((ms, i) => setTimeout(() => setTold(i + 1), ms));
    return () => again.forEach(clearTimeout);
  }, []);
  const shape = edge === "top" ? { borderTopLeftRadius: round, borderTopRightRadius: round } : { borderBottomLeftRadius: round, borderBottomRightRadius: round };
  return (
    <View style={[StyleSheet.absoluteFill, shape, { boxShadow: edge === "top" ? c.above : c.lift }]} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, shape, { overflow: "hidden" }]}>
        {REAL && <BlurView blurTarget={screens[of]} blurMethod="dimezisBlurViewSdk31Plus" intensity={TINT - 0.5 + told / 4} blurReductionFactor={REDUCE} tint={c.dark ? "dark" : "light"} style={StyleSheet.absoluteFill} />}
        {/* a wash of the page's colour keeps the writing clear over any picture; light falls on it from above */}
        <View style={[StyleSheet.absoluteFill, { backgroundColor: REAL ? c.glass : c.card, experimental_backgroundImage: c.sheen }]} />
        <View style={[StyleSheet.absoluteFill, shape, { boxShadow: `inset 0 ${edge === "top" ? 1 : -1}px 0 ${c.rim}` }]} />
      </View>
    </View>
  );
}
