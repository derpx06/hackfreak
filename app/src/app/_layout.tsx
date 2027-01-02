import { View } from "react-native";
import { BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import { useFonts } from "expo-font";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import * as SplashScreen from "expo-splash-screen";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Aurora } from "@/components/aurora";
import { Guard } from "@/components/guard";
import { Opening } from "@/components/opening";
import { Snack } from "@/components/snack";
import { AccountProvider, useAccount } from "@/account";
import { DataProvider } from "@/data";
import { useStill } from "@/motion";
import { read } from "@/store";
import { font, setLook, useColors, type Look } from "@/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 220 });

// a theme picked by hand outlasts a restart; otherwise the phone's own is followed
setLook(read<Look | null>("theme", null) ?? "phone");

/** A page opened from a link or a notification still has the app behind its back arrow. */
export const unstable_settings = { anchor: "(tabs)" };

/** Every page. Those behind the front door open only to somebody who has signed in. */
function Pages() {
  const c = useColors();
  // the pages that are one white sheet, up to the top
  const sheet = () => <View style={{ flex: 1, backgroundColor: c.card }} />;
  const calm = useStill();
  const { inside } = useAccount();
  const tapped = Notifications.useLastNotificationResponse();
  const { id, to } = (tapped?.notification.request.content.data ?? {}) as { id?: unknown; to?: unknown };
  const ring = tapped?.notification.request.identifier;
  useEffect(() => {
    if (!inside) return;
    if (typeof id === "string") router.push({ pathname: "/event/[id]", params: { id } });
    // only our own notifications carry this, and only these places
    else if (to === "/alerts") router.push("/alerts");
    else if (to === "/community") router.dismissTo("/community");
    else if (typeof to === "string" && /^\/post\/[\w-]+$/.test(to)) router.push({ pathname: "/post/[id]", params: { id: to.slice(6) } });
    else if (typeof to === "string" && to.startsWith("/people")) router.dismissTo({ pathname: "/people", params: { tab: "messages" } });
  }, [ring, id, to, inside]);
  if (inside === null) return null;
  return (
    <Stack screenLayout={({ children }) => <Guard>{children}</Guard>} screenOptions={{ headerShadowVisible: false, headerTitleStyle: { fontFamily: font.heading, fontSize: 17 }, headerTintColor: c.ink, headerBackground: () => <Aurora />, animation: calm ? "fade" : "ios_from_right", contentStyle: { backgroundColor: c.bg } }}>
      <Stack.Protected guard={inside}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Explore" }} />
        <Stack.Screen name="event/[id]" options={{ headerShown: false }} />
        <Stack.Screen name="person/[id]" options={{ title: "" }} />
        <Stack.Screen name="chat/[id]" options={{ title: "" }} />
        <Stack.Screen name="profile" options={{ title: "Your profile" }} />
        <Stack.Screen name="alerts" options={{ title: "New hackathons" }} />
        <Stack.Screen name="looking" options={{ title: "Find a team" }} />
        <Stack.Screen name="post/[id]" options={{ title: "Post", headerBackground: sheet }} />
        <Stack.Screen name="write" options={{ title: "New post", headerBackground: sheet }} />
        <Stack.Screen name="start-team" options={{ title: "Start a team" }} />
      </Stack.Protected>
      <Stack.Screen name="signin" options={{ headerShown: false, animation: "fade" }} />
      <Stack.Screen name="signed-in" options={{ headerShown: false, animation: "none" }} />
    </Stack>
  );
}

export default function Layout() {
  const c = useColors();
  const [loaded, failed] = useFonts({ BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg);
  }, [c.bg]);
  if (!loaded && !failed) return null;
  const base = c.dark ? DarkTheme : DefaultTheme;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.bg, card: c.bg, text: c.ink, border: c.line, primary: c.accent } }}>
      <DataProvider>
        <AccountProvider>
        <Pages />
        <Snack />
        </AccountProvider>
      </DataProvider>
      <Opening />
      <StatusBar style={c.dark ? "light" : "dark"} />
    </ThemeProvider>
    </GestureHandlerRootView>
  );
}
