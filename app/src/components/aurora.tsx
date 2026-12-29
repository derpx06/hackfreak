/**
 * What a whole screen sits on: soft light in the brand's three colours, over a heavy blur of the artwork
 * being looked at, so the page changes mood with it.
 */
import { Image } from "expo-image";
import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { useColors } from "@/theme";

const GLOWS = [["violet", "#7c5cff", "0%", "4%", 1], ["coral", "#ff4d74", "100%", "26%", 0.75], ["mint", "#21c08b", "12%", "68%", 0.5]] as const;

export function Aurora({ art }: { art?: string | null }) {
  const c = useColors();
  // several screens are drawn at once, and a browser looks these names up across all of them
  const me = useId();
  const strength = c.dark ? 0.34 : 0.26;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {art ? <Image source={art} style={[StyleSheet.absoluteFill, { opacity: c.dark ? 0.42 : 0.3 }]} contentFit="cover" blurRadius={90} transition={700} /> : null}
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          {GLOWS.map(([id, colour, cx, cy, share]) => (
            <RadialGradient key={id} id={`${me}${id}`} cx={cx} cy={cy} rx="85%" ry="42%" fx={cx} fy={cy} gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor={colour} stopOpacity={strength * share} />
              <Stop offset="1" stopColor={colour} stopOpacity={0} />
            </RadialGradient>
          ))}
          {/* the lower part settles into the page's own colour, so that writing stays clear */}
          <LinearGradient id={`${me}melt`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.35" stopColor={c.bg} stopOpacity={0} />
            <Stop offset="1" stopColor={c.bg} stopOpacity={0.85} />
          </LinearGradient>
        </Defs>
        {[...GLOWS.map(([id]) => id), "melt"].map((id) => <Rect key={id} width="100%" height="100%" fill={`url(#${me}${id})`} />)}
      </Svg>
    </View>
  );
}
