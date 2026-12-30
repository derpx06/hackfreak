/** A glass bar along the bottom of a phone, a rail down the side of a tablet. */
import { Tabs } from "expo-router";
import { useMemo, type ReactNode } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RAIL } from "@/components/event-list";
import { Glass } from "@/components/glass";
import { Guard } from "@/components/guard";
import { Icon } from "@/components/ui";
import { useAccount } from "@/account";
import { cleared, useData } from "@/data";
import { useFrame } from "@/frame";
import { Glide, Pop } from "@/motion";
import { BAR, font, radius, useColors } from "@/theme";
import { view } from "@web/view.ts";

/** The pill that opens behind the tab being looked at. */
function Pill({ on, children }: { on: boolean; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ width: 60, height: 32, alignItems: "center", justifyContent: "center" }}>
      <Glide style={{ position: "absolute", width: 60, height: 32, borderRadius: radius.full, backgroundColor: c.soft, opacity: on ? 1 : 0, transform: [{ scaleX: on ? 1 : 0.5 }] }} />
      <View>{children}</View>
    </View>
  );
}

export default function TabLayout() {
  const c = useColors();
  const { wide: rail, short, width } = useFrame();
  const { events, saved } = useData();
  // the number on the tab is what the page shows: closed ones do not count
  const kept = useMemo(() => (saved.length ? view(events, { ...cleared(), saved }).savedOpen : 0), [events, saved]);
  const { inbox, answers } = useAccount();
  const inset = useSafeAreaInsets();
  // on a phone the bar stands on the bottom edge, and the list runs on behind its glass
  const bar = rail
    ? { backgroundColor: c.card, borderRightWidth: 0, minWidth: RAIL, paddingHorizontal: 4 }
    : { position: "absolute" as const, height: BAR + inset.bottom, paddingBottom: inset.bottom, paddingTop: 9, paddingHorizontal: 2, borderTopWidth: 0, backgroundColor: "transparent", elevation: 0 };
  return (
    <Tabs
      screenLayout={({ children }) => <Guard>{children}</Guard>}
      screenOptions={{
        animation: "none", // tabs are neighbours: nothing slides
        lazy: false,
        headerShown: false,
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.muted,
        tabBarActiveBackgroundColor: "transparent",
        tabBarPosition: rail ? "left" : "bottom",
        tabBarVariant: rail ? "material" : "uikit",
        tabBarLabelPosition: "below-icon",
        tabBarStyle: bar,
        tabBarLabelStyle: { fontFamily: font.strong, fontSize: rail ? 12 : width < 340 ? 9 : width < 392 ? 10 : 11, marginTop: 4, marginHorizontal: 0, ...(width < 392 && { letterSpacing: -0.3 }) },
        // five names have to fit beside each other on a small phone, and five icons under each other on one held sideways
        ...(rail ? short && { tabBarShowLabel: false } : { tabBarItemStyle: { paddingHorizontal: 0 }, tabBarAllowFontScaling: false }),
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Explore", ...(!rail && { tabBarBackground: () => <Glass key="explore" of="explore" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Icon name="search" color={String(color)} size={21} />
        </Pill>
      ) }} />
      <Tabs.Screen name="saved" options={{ title: "Saved", ...(!rail && { tabBarBackground: () => <Glass key="saved" of="saved" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Pop when={saved.length}>
            <Icon name="save" color={String(color)} size={21} />
          </Pop>
        </Pill>
      ), ...(kept > 0 && { tabBarBadge: kept, tabBarBadgeStyle: { backgroundColor: c.accent, color: c.accentInk } }) }} />
      <Tabs.Screen name="community" options={{ title: "Community", ...(!rail && { tabBarBackground: () => <Glass key="community" of="community" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Pop when={answers.length}>
            <Icon name="community" color={String(color)} size={21} />
          </Pop>
        </Pill>
      ), ...(answers.length > 0 && { tabBarBadge: answers.length, tabBarBadgeStyle: { backgroundColor: c.urgentFill, color: "#ffffff" } }) }} />
      <Tabs.Screen name="people" options={{ title: "People", ...(!rail && { tabBarBackground: () => <Glass key="people" of="people" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Pop when={inbox}>
            <Icon name="team" color={String(color)} size={21} />
          </Pop>
        </Pill>
      ), ...(inbox > 0 && { tabBarBadge: inbox, tabBarBadgeStyle: { backgroundColor: c.urgentFill, color: "#ffffff" } }) }} />
      <Tabs.Screen name="settings" options={{ title: "Settings", ...(!rail && { tabBarBackground: () => <Glass key="settings" of="settings" /> }), tabBarIcon: ({ color, focused }) => (
        <Pill on={focused}>
          <Icon name="gear" color={String(color)} size={21} />
        </Pill>
      ) }} />
    </Tabs>
  );
}
