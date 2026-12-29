/**
 * The event's own artwork. A banner-shaped picture fills the frame; anything else is shown whole over a dimmed,
 * blurred copy of itself; with no picture, a coloured tile with the initials.
 */
import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { T } from "./ui";
import { useColors } from "@/theme";

const TILES = ["#4a2fd0", "#b3245a", "#0f7a58", "#1d5fbf", "#9a4a0c", "#6d2bb0", "#0c6f86", "#8f2d2d"];

export function Poster({ src, title, style, big }: { src: string | null; title: string; style?: StyleProp<ViewStyle>; big?: boolean }) {
  const c = useColors();
  // the shape is known only once it has arrived
  const [ratio, setRatio] = useState<number | null>(null);
  const [broken, setBroken] = useState(false);
  const words = title.match(/[\p{L}\p{N}]+/gu) ?? ["?"];
  const initials = ([...words[0]!][0]! + (words[1] ? [...words[1]][0]! : "")).toUpperCase();
  const hue = [...title].reduce((n, ch) => (n * 31 + ch.codePointAt(0)!) % TILES.length, 0);
  const banner = ratio !== null && ratio > 1.55 && ratio < 2.3;

  if (!src || broken)
    return (
      <View style={[{ alignItems: "center", justifyContent: "center", backgroundColor: TILES[hue] }, style]}>
        <T v={big ? "display" : "title"} style={{ color: "#ffffff" }}>{initials}</T>
      </View>
    );
  return (
    <View style={[{ overflow: "hidden", backgroundColor: c.raised }, style]}>
      {ratio !== null && !banner && (
        <>
          <Image source={src} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={30} />
          <View style={[StyleSheet.absoluteFill, { backgroundColor: c.veil }]} />
        </>
      )}
      <Image source={src} style={StyleSheet.absoluteFill} contentFit={banner ? "cover" : "contain"} transition={180} recyclingKey={src} onLoad={(e) => setRatio(e.source.width / e.source.height)} onError={() => setBroken(true)} />
    </View>
  );
}
