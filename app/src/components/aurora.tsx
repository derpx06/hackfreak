/** What a whole screen sits on: the plain page, and over it a faint blur of the artwork being looked at. */
import { Image } from "expo-image";
import { useId } from "react";
import { StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { useFrame } from "@/frame";
import { useColors } from "@/theme";

export function Aurora({ art }: { art?: string | null }) {
  const c = useColors();
  // several screens are drawn at once, and a browser looks this name up across all of them
  const id = `${useId()}melt`;
  // on Android a drawing keeps the size it was first drawn at, so a resized window gets a new one
  const { width, height } = useFrame();
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: "hidden", backgroundColor: c.bg }]} pointerEvents="none">
      {art ? (
        <View style={{ position: "absolute", left: 0, right: 0, top: 0, height: height * 0.7 }}>
          <Image source={art} style={[StyleSheet.absoluteFill, { opacity: c.dark ? 0.26 : 0.06 }]} contentFit="cover" blurRadius={90} transition={700} />
          <Svg key={`${width}x${height}`} style={StyleSheet.absoluteFill} width="100%" height="100%">
            <Defs>
              <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={c.bg} stopOpacity={0} />
                <Stop offset="1" stopColor={c.bg} stopOpacity={1} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill={`url(#${id})`} />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}
