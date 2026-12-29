/** One source for colour, type, space and shape. The website's palette, layered the Material way: surfaces, not outlines. */
import { Appearance, useColorScheme } from "react-native";
import { write } from "./store";

const light = {
  dark: false,
  bg: "#f5f3fc", card: "#ffffff", raised: "#eae7f7", line: "#dcd8ee",
  ink: "#171327", muted: "#5e597a",
  accent: "#5b3df0", accentInk: "#ffffff", soft: "#e6e0fe",
  urgent: "#c2154f", urgentFill: "#d81e50", good: "#0a6b47",
  veil: "rgba(255,255,255,0.45)",
  glass: "rgba(250,249,255,0.8)", edge: "rgba(23,19,39,0.09)",
  // depth: every surface is lit from above. `low` is for what lies on the page, `lift` for what floats over it
  low: "0 1px 2px rgba(38,24,94,0.07), 0 4px 12px rgba(38,24,94,0.07)",
  lift: "0 2px 4px rgba(38,24,94,0.08), 0 14px 30px rgba(38,24,94,0.16)",
  above: "0 -1px 2px rgba(38,24,94,0.05), 0 -10px 30px rgba(38,24,94,0.13)",
  rim: "rgba(255,255,255,0.95)",
  sheen: "linear-gradient(180deg, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0) 60%)",
};
const dark: typeof light = {
  dark: true,
  bg: "#0d0a18", card: "#1a1629", raised: "#26213a", line: "#342e4d",
  ink: "#f5f3ff", muted: "#aca7c6",
  accent: "#ad99ff", accentInk: "#170c48", soft: "#2f2560",
  urgent: "#ff8aab", urgentFill: "#d81e50", good: "#5fe0ac",
  veil: "rgba(10,8,20,0.5)",
  glass: "rgba(20,16,34,0.62)", edge: "rgba(255,255,255,0.11)",
  low: "0 1px 2px rgba(0,0,0,0.3), 0 6px 14px rgba(0,0,0,0.24), inset 0 1px 0 rgba(255,255,255,0.07)",
  lift: "0 2px 6px rgba(0,0,0,0.35), 0 18px 36px rgba(0,0,0,0.5)",
  above: "0 -2px 6px rgba(0,0,0,0.25), 0 -14px 34px rgba(0,0,0,0.42)",
  rim: "rgba(255,255,255,0.2)",
  sheen: "linear-gradient(180deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.02) 55%, rgba(255,255,255,0) 100%)",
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
/** The height of a phone's tab bar, without what the system keeps for itself below it. */
export const BAR = 66;
/** Width, in dp, from which the app lays itself out for a tablet. */
export const TABLET = 600;

/** How the app looks: as the phone does, or picked by hand. */
export type Look = "phone" | "light" | "dark";
export function setLook(look: Look) {
  write("theme", look);
  Appearance.setColorScheme?.(look === "phone" ? "unspecified" : look);
}
