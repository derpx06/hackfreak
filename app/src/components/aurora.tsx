/**
 * What a whole screen sits on: soft light in the brand's three colours, over a heavy blur of the artwork
 * being looked at, so the page changes mood with it.
 */
import { Image } from "expo-image";
import { HeaderHeightContext } from "expo-router/react-navigation";
import { use, useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, RadialGradient, Rect, Stop } from "react-native-svg";
import { useFrame } from "@/frame";
import { useColors } from "@/theme";

const GLOWS = [["violet", "#7c5cff", "0%", "4%", 1], ["coral", "#ff4d74", "100%", "26%", 0.75], ["mint", "#21c08b", "12%", "68%", 0.5]] as const;

/** `bar`: the strip of it behind a page's title bar. The page itself then carries on where the bar ends. */
export function Aurora({ art, bar }: { art?: string | null; bar?: boolean }) {
  const c = useColors();
  // several screens are drawn at once, and a browser looks these names up across all of them
  const me = useId();
  // on Android a drawing keeps the size it was first drawn at, so a resized window gets a new one
  const { width, height } = useFrame();
  const above = use(HeaderHeightContext) ?? 0;
  const strength = c.dark ? 0.34 : 0.26;
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden" }]} pointerEvents="none">
      <View style={{ position: "absolute", left: 0, right: 0, top: bar ? 0 : -above, height }}>
      {art ? <Image source={art} style={[StyleSheet.absoluteFill, { opacity: c.dark ? 0.42 : 0.17 }]} contentFit="cover" blurRadius={90} transition={700} /> : null}
      <Svg key={`${width}x${height}`} style={StyleSheet.absoluteFill} width="100%" height="100%">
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
    </View>
  );
}
