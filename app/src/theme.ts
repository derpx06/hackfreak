/** One source for colour, type, space and shape. The website's palette, layered the Material way: surfaces, not outlines. */
import { useSyncExternalStore } from "react";
import { Appearance, useColorScheme } from "react-native";
import { write } from "./store";

// Greys with no tint, and one violet kept for what is chosen or can be followed: the posters bring the colour.
const light = {
  dark: false,
  bg: "#f6f6f7", card: "#ffffff", raised: "#ededf0", line: "#dfdfe4",
  ink: "#17171b", muted: "#5d5d67",
  accent: "#5746c6", accentInk: "#ffffff", soft: "#ecebf4",
  urgent: "#b3263f", urgentFill: "#c8324c", good: "#1c6b4c",
  veil: "rgba(255,255,255,0.45)",
  glass: "rgba(250,250,251,0.82)", edge: "rgba(20,20,28,0.08)",
  // depth: every surface is lit from above. `low` is for what lies on the page, `lift` for what floats over it
  low: "0 1px 2px rgba(20,20,28,0.05), 0 3px 10px rgba(20,20,28,0.05)",
  lift: "0 2px 4px rgba(20,20,28,0.06), 0 14px 30px rgba(20,20,28,0.13)",
  above: "0 -1px 2px rgba(20,20,28,0.04), 0 -10px 30px rgba(20,20,28,0.09)",
  rim: "rgba(255,255,255,0.95)",
  sheen: "linear-gradient(180deg, rgba(255,255,255,0.35) 0%, rgba(255,255,255,0) 60%)",
};
const dark: typeof light = {
  dark: true,
  bg: "#101012", card: "#1a1a1d", raised: "#26262a", line: "#323237",
  ink: "#f4f4f6", muted: "#a5a5ae",
  accent: "#b9b0f0", accentInk: "#1b163d", soft: "#2b2a35",
  urgent: "#f29aa6", urgentFill: "#c8324c", good: "#8fcfb0",
  veil: "rgba(10,10,12,0.5)",
  glass: "rgba(20,20,23,0.68)", edge: "rgba(255,255,255,0.09)",
  low: "0 1px 2px rgba(0,0,0,0.25), 0 4px 12px rgba(0,0,0,0.18), inset 0 1px 0 rgba(255,255,255,0.05)",
  lift: "0 2px 6px rgba(0,0,0,0.3), 0 18px 36px rgba(0,0,0,0.45)",
  above: "0 -2px 6px rgba(0,0,0,0.2), 0 -14px 34px rgba(0,0,0,0.35)",
  rim: "rgba(255,255,255,0.12)",
  sheen: "linear-gradient(180deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0) 60%)",
};

/** Behind white initials, for people and hackathons with no picture. */
export const TILES = ["#57536f", "#74505b", "#4a665b", "#4c617c", "#75603f", "#66546f", "#47656d", "#724f4b"];

export type Colors = typeof light;
/** How the app looks: as the phone does, or picked by hand. */
export type Look = "phone" | "light" | "dark";
let picked: Look = "phone";
const watching = new Set<() => void>();
const watch = (f: () => void) => (watching.add(f), () => void watching.delete(f));

export function useColors(): Colors {
  const phone = useColorScheme();
  const look = useSyncExternalStore(watch, () => picked, () => picked);
  // a look picked by hand is never asked of the system: Android tells the phone's own when it makes the window again
  return (look === "phone" ? phone : look) === "dark" ? dark : light;
}

export function setLook(look: Look) {
  picked = look;
  write("theme", look);
  Appearance.setColorScheme?.(look === "phone" ? "unspecified" : look);
  watching.forEach((f) => f());
}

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
