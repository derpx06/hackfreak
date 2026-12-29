/** One source for colour, type, space and shape. The website's palette, layered the Material way: surfaces, not outlines. */
import { useColorScheme } from "react-native";

const light = {
  dark: false,
  bg: "#f5f3fc", card: "#ffffff", raised: "#eae7f7", line: "#dcd8ee",
  ink: "#171327", muted: "#5e597a",
  accent: "#5b3df0", accentInk: "#ffffff", soft: "#e6e0fe",
  urgent: "#c2154f", urgentFill: "#d81e50", good: "#0a6b47",
  veil: "rgba(255,255,255,0.45)",
  glass: "rgba(245,243,252,0.66)", edge: "rgba(23,19,39,0.09)",
};
const dark: typeof light = {
  dark: true,
  bg: "#0d0a18", card: "#1a1629", raised: "#26213a", line: "#342e4d",
  ink: "#f5f3ff", muted: "#aca7c6",
  accent: "#ad99ff", accentInk: "#170c48", soft: "#2f2560",
  urgent: "#ff8aab", urgentFill: "#d81e50", good: "#5fe0ac",
  veil: "rgba(10,8,20,0.5)",
  glass: "rgba(13,10,24,0.62)", edge: "rgba(255,255,255,0.11)",
};

/** The colour of a pass's day count says how soon it closes: [fill, writing]. */
export const stub = { now: ["#d81e50", "#ffffff"], soon: ["#ffb020", "#2a1700"], later: ["#5b3df0", "#ffffff"], free: ["#21c08b", "#04241a"] } as const;

export type Colors = typeof light;
export const useColors = (): Colors => (useColorScheme() === "dark" ? dark : light);

export const font = {
  display: "BricolageGrotesque_800ExtraBold",
  heading: "BricolageGrotesque_700Bold",
  body: "Inter_400Regular",
  medium: "Inter_500Medium",
  strong: "Inter_600SemiBold",
  bold: "Inter_700Bold",
};

/** Material's type roles. `line` is the line height. */
export const type = {
  display: { family: "display", size: 30, line: 36, track: -0.6 },
  headline: { family: "heading", size: 22, line: 28, track: -0.4 },
  title: { family: "heading", size: 17, line: 22, track: -0.2 },
  body: { family: "body", size: 15, line: 23, track: 0 },
  label: { family: "strong", size: 14, line: 20, track: 0 },
  small: { family: "medium", size: 13, line: 18, track: 0 },
  tiny: { family: "strong", size: 11, line: 14, track: 0.1 },
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 36 };
export const radius = { sm: 10, md: 16, lg: 22, full: 999 };
/** The floating tab bar of a phone: its height, and its gap from the bottom. */
export const BAR = { height: 66, gap: 12 };
/** Width, in dp, from which the app lays itself out for a tablet. */
export const TABLET = 600;
