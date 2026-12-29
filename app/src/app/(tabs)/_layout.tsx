/** A bar along the bottom of a phone, a rail down the side of a tablet. */
import { Tabs } from "expo-router";
import { useEffect, useRef, type ReactNode } from "react";
import { Animated, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RAIL } from "@/components/event-list";
import { Glass } from "@/components/glass";
import { Icon } from "@/components/ui";
import { useAccount } from "@/account";
import { useData } from "@/data";
import { ease, Pop } from "@/motion";
import { BAR, font, radius, TABLET, useColors } from "@/theme";

/** The pill that opens behind the tab being looked at. */
function Pill({ on, children }: { on: boolean; children: ReactNode }) {
  const c = useColors();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    ease(v, on ? 1 : 0).start();
  }, [on, v]);
  return (
    <View style={{ width: 56, height: 30, alignItems: "center", justifyContent: "center" }}>
      <Animated.View style={{ position: "absolute", width: 56, height: 30, borderRadius: radius.full, backgroundColor: c.soft, opacity: v, transform: [{ scaleX: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} />
      <View>{children}</View>
    </View>
  );
}

export default function TabLayout() {
  const c = useColors();
  const { width } = useWindowDimensions();
  const { saved } = useData();
  const { inbox } = useAccount();
  const rail = width >= TABLET;
  const inset = useSafeAreaInsets();
  // on a phone the bar floats over the list, a capsule of frosted glass
  const bar = rail
    ? { backgroundColor: c.card, borderRightWidth: 0, minWidth: RAIL, paddingHorizontal: 4 }
    : { position: "absolute" as const, left: 16, right: 16, bottom: inset.bottom + BAR.gap, height: BAR.height, borderRadius: radius.full, borderWidth: 1, borderTopWidth: 1, borderColor: c.edge, borderTopColor: c.edge, backgroundColor: "transparent", overflow: "hidden" as const, elevation: 0, paddingTop: 6 };
  return (
    <Tabs
      // the floating bar sits above the system bar already, so it adds no room of its own
      {...(!rail && { safeAreaInsets: { bottom: 0 } })}
      screenOptions={{
        lazy: false,
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarActiveBackgroundColor: "transparent",
        tabBarPosition: rail ? "left" : "bottom",
        tabBarVariant: rail ? "material" : "uikit",
        tabBarLabelPosition: "below-icon",
        tabBarStyle: bar,
        tabBarLabelStyle: { fontFamily: font.strong, fontSize: 12, marginTop: 4 },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Explore", ...(!rail && { tabBarBackground: () => <Glass of="explore" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Icon name="search" color={String(color)} size={21} />
        </Pill>
      ) }} />
      <Tabs.Screen name="alerts" options={{ title: "Alerts", ...(!rail && { tabBarBackground: () => <Glass of="alerts" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Icon name="bell" color={String(color)} size={21} />
        </Pill>
      ) }} />
      <Tabs.Screen name="saved" options={{ title: "Saved", ...(!rail && { tabBarBackground: () => <Glass of="saved" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Pop when={saved.length}>
            <Icon name="save" color={String(color)} size={21} />
          </Pop>
        </Pill>
      ), ...(saved.length > 0 && { tabBarBadge: saved.length, tabBarBadgeStyle: { backgroundColor: c.accent, color: c.accentInk } }) }} />
      <Tabs.Screen name="people" options={{ title: "People", ...(!rail && { tabBarBackground: () => <Glass of="people" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Pop when={inbox}>
            <Icon name="team" color={String(color)} size={21} />
          </Pop>
        </Pill>
      ), ...(inbox > 0 && { tabBarBadge: inbox, tabBarBadgeStyle: { backgroundColor: c.urgentFill, color: "#ffffff" } }) }} />
    </Tabs>
  );
}
