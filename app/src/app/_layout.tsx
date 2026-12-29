import { BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold } from "@expo-google-fonts/bricolage-grotesque";
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from "@expo-google-fonts/inter";
import { useFonts } from "expo-font";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { DarkTheme, DefaultTheme, ThemeProvider } from "expo-router/react-navigation";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { useEffect } from "react";
import { Appearance } from "react-native";
import { Snack } from "@/components/snack";
import { AccountProvider } from "@/account";
import { DataProvider } from "@/data";
import { read } from "@/store";
import { font, useColors } from "@/theme";

// a theme picked by hand outlasts a restart; otherwise the phone's own is followed
const theme = read<"light" | "dark" | null>("theme", null);
if (theme) Appearance.setColorScheme(theme);

/** A page opened from a link or a notification still has the app behind its back arrow. */
export const unstable_settings = { initialRouteName: "(tabs)" };

export default function Layout() {
  const c = useColors();
  const [loaded, failed] = useFonts({ BricolageGrotesque_700Bold, BricolageGrotesque_800ExtraBold, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold });
  const tapped = Notifications.useLastNotificationResponse();
  const { id, to } = (tapped?.notification.request.content.data ?? {}) as { id?: unknown; to?: unknown };
  const ring = tapped?.notification.request.identifier;

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(c.bg);
  }, [c.bg]);
  useEffect(() => {
    if (!loaded && !failed) return;
    if (typeof id === "string") router.push({ pathname: "/event/[id]", params: { id } });
    // only our own notifications carry this, and only these two places
    else if (to === "/alerts") router.dismissTo("/alerts");
    else if (typeof to === "string" && to.startsWith("/people")) router.dismissTo({ pathname: "/people", params: { tab: "messages" } });
  }, [ring, id, to, loaded, failed]);

  if (!loaded && !failed) return null;
  const base = c.dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: c.bg, card: c.bg, text: c.ink, border: c.line, primary: c.accent } }}>
      <DataProvider>
        <AccountProvider>
        <Stack screenOptions={{ headerShadowVisible: false, headerTitleStyle: { fontFamily: font.heading, fontSize: 17 }, headerTintColor: c.ink, animation: "slide_from_right" }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false, title: "Explore" }} />
          <Stack.Screen name="event/[id]" options={{ title: "" }} />
          <Stack.Screen name="person/[id]" options={{ title: "" }} />
          <Stack.Screen name="chat/[id]" options={{ title: "" }} />
          <Stack.Screen name="profile" options={{ title: "Your profile" }} />
          <Stack.Screen name="looking" options={{ title: "Looking for a team" }} />
          <Stack.Screen name="signin" options={{ title: "" }} />
          <Stack.Screen name="signed-in" options={{ headerShown: false, animation: "none" }} />
        </Stack>
        <Snack />
        </AccountProvider>
      </DataProvider>
      <StatusBar style={c.dark ? "light" : "dark"} />
    </ThemeProvider>
  );
}
