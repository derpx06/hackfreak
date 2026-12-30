/** The way in: one account for finding teammates, chat, votes and comments. */
import { useIsFocused } from "expo-router/react-navigation";
import { useState } from "react";
import { Linking, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Crew } from "./crew";
import { Quiet } from "./quiet";
import { Button, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { SITE } from "@/api";
import { radius, space, useColors } from "@/theme";

const Google = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24">
    <Path fill="#4285F4" d="M23 12.3c0-.8-.1-1.600-.2-2.300H12v4.400h6.200a5.300 5.300 0 0 1-2.300 3.500v2.900h3.700c2.200-2 3.400-5 3.400-8.500Z" />
    <Path fill="#34A853" d="M12 23.500c3.100 0 5.700-1 7.600-2.800l-3.700-2.900c-1 .7-2.300 1.100-3.900 1.100-3 0-5.500-2-6.400-4.700H1.800v3A11.500 11.500 0 0 0 12 23.500Z" />
    <Path fill="#FBBC05" d="M5.600 14.200a6.900 6.900 0 0 1 0-4.400v-3H1.800a11.500 11.500 0 0 0 0 10.400l3.800-3Z" />
    <Path fill="#EA4335" d="M12 5.100c1.700 0 3.200.6 4.400 1.700l3.300-3.300A11.500 11.500 0 0 0 1.800 6.800l3.800 3C6.500 7.100 9 5.100 12 5.100Z" />
  </Svg>
);
const GitHub = ({ color }: { color: string }) => (
  <Svg width={20} height={20} viewBox="0 0 16 16">
    <Path fill={color} d="M8 0C3.580 0 0 3.580 0 8c0 3.540 2.290 6.530 5.470 7.590.4.070.55-.170.55-.380 0-.190-.010-.820-.010-1.490-2.010.370-2.530-.490-2.690-.940-.090-.230-.480-.940-.820-1.130-.280-.150-.680-.520-.010-.530.630-.010 1.080.580 1.230.820.720 1.210 1.870.870 2.330.660.070-.520.280-.870.510-1.070-1.780-.200-3.640-.890-3.640-3.950 0-.870.310-1.590.820-2.150-.080-.200-.360-1.020.080-2.120 0 0 .670-.210 2.200.820.640-.180 1.320-.270 2-.270s1.360.090 2 .270c1.530-1.040 2.200-.820 2.200-.820.440 1.100.160 1.920.080 2.120.510.560.820 1.270.820 2.150 0 3.070-1.870 3.750-3.650 3.950.290.250.540.730.540 1.480 0 1.070-.010 1.930-.010 2.200 0 .210.150.460.550.380A8 8 0 0 0 16 8c0-4.420-3.580-8-8-8Z" />
  </Svg>
);

/** The website's own pages: Google Play asks for them inside the app too. */
export const Small = () => (
  <View style={{ flexDirection: "row", justifyContent: "center", gap: space.sm }}>
    {(["Privacy", "Terms"] as const).map((name) => (
      <Tap key={name} role="link" label={name} onPress={() => Linking.openURL(`${SITE}/${name.toLowerCase()}`)} style={{ minHeight: 48, paddingHorizontal: space.lg, justifyContent: "center", borderRadius: radius.full }}>
        <T v="label" tone="muted">{name}</T>
      </Tap>
    ))}
  </View>
);

export function SignIn({ title = "Find your team", text = "Sign in to meet students looking for a hackathon team, chat with them, vote and comment." }: { title?: string; text?: string }) {
  const c = useColors();
  const seen = useIsFocused();
  const { ways, known, inside, failed, reload, signIn } = useAccount();
  const [busy, setBusy] = useState(false);
  const go = async (way: "google" | "github") => {
    if (busy) return;
    setBusy(true);
    await signIn(way);
    setBusy(false);
  };
  const button = (way: "google" | "github", name: string, mark: React.ReactNode, fill: string, ink: string) => (
    <Tap onPress={() => go(way)} label={`Continue with ${name}`} state={{ busy }} style={{ minHeight: 54, flexDirection: "row", gap: space.md, alignItems: "center", justifyContent: "center", borderRadius: radius.full, backgroundColor: fill, borderWidth: 1, borderColor: c.line }}>
      {mark}
      <T v="label" style={{ color: ink, fontSize: 15 }}>Continue with {name}</T>
    </Tap>
  );
  // already signed in on this phone: only the connection is missing
  if (inside && !known && failed) return <Quiet mood="offline" title="Your account could not be loaded" text="Check your connection. You are still signed in." action="Try again" onPress={reload} />;
  return (
    <View style={{ width: "100%", maxWidth: 420, alignSelf: "center", padding: space.xl, gap: space.lg }}>
      <View style={{ alignItems: "center", gap: space.md }}>
        <Crew mood="wave" size={180} paused={!seen} />
        <T v="display" style={{ textAlign: "center" }} accessibilityRole="header">{title}</T>
        <T tone="muted" style={{ textAlign: "center" }}>{text}</T>
      </View>
      {!known && !failed && <View style={{ height: 124, alignItems: "center", justifyContent: "center" }}><T tone="muted">One moment</T></View>}
      {ways.google && button("google", "Google", <Google />, "#ffffff", "#1f1f1f")}
      {ways.github && button("github", "GitHub", <GitHub color={c.dark ? "#101012" : "#ffffff"} />, c.ink, c.bg)}
      {!ways.google && !ways.github &&
        (known && !failed ? (
          <T v="small" tone="muted" style={{ textAlign: "center" }}>Sign in is not open yet. You can still browse, save and get alerts.</T>
        ) : failed ? (
          <Button quiet title="No connection. Try again" onPress={reload} />
        ) : null)}
      {(ways.google || ways.github) && <T v="small" tone="muted" style={{ textAlign: "center" }}>We read your name and picture, never your email or contacts. Others see you only once you publish a profile. By signing in you accept the terms and privacy policy.</T>}
      <Small />
    </View>
  );
}
