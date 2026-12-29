/**
 * Frosted glass. A bar made of it blurs whatever its screen draws underneath; each screen puts that
 * part inside `<Behind of="...">`, and the bar outside it.
 */
import { BlurTargetView, BlurView } from "expo-blur";
import { createRef, type ComponentRef, type ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useColors } from "@/theme";

const screens = { explore: createRef<ComponentRef<typeof View>>(), saved: createRef<ComponentRef<typeof View>>(), alerts: createRef<ComponentRef<typeof View>>(), people: createRef<ComponentRef<typeof View>>(), event: createRef<ComponentRef<typeof View>>() };
export type Screen = keyof typeof screens;

export const Behind = ({ of, style, children }: { of: Screen; style?: StyleProp<ViewStyle>; children: ReactNode }) => (
  <BlurTargetView ref={screens[of]} style={[{ flex: 1 }, style]}>{children}</BlurTargetView>
);

export function Glass({ of }: { of: Screen }) {
  const c = useColors();
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <BlurView key={of} blurTarget={screens[of]} blurMethod="dimezisBlurViewSdk31Plus" intensity={60} tint={c.dark ? "dark" : "light"} style={StyleSheet.absoluteFill} />
      {/* a wash of the page's colour, so writing on the glass keeps its contrast over any picture */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c.glass }]} />
    </View>
  );
}
