/** What a form is made of: a box to type in, a switch, and a face. */
import { Image } from "expo-image";
import { useState } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { T, Tap, Icon } from "./ui";
import { tick } from "@/touch";
import { font, radius, space, useColors } from "@/theme";

export function Field({ label, note, error, style, ...rest }: TextInputProps & { label: string; note?: string; error?: boolean }) {
  const c = useColors();
  const [on, setOn] = useState(false);
  return (
    <View style={{ gap: space.sm }}>
      <T v="label">{label}</T>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={c.muted}
        {...rest}
        onFocus={() => setOn(true)}
        onBlur={() => setOn(false)}
        style={[{ minHeight: rest.multiline ? 104 : 52, paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: error ? c.urgent : on ? c.accent : c.line, backgroundColor: c.card, color: c.ink, fontFamily: font.body, fontSize: 16, textAlignVertical: rest.multiline ? "top" : "center" }, style]}
      />
      {note && <T v="small" tone="muted">{note}</T>}
    </View>
  );
}

/** A whole row that switches something on or off. */
export function Switch({ title, note, on, onPress, box }: { title: string; note?: string; on: boolean; onPress: () => void; box?: boolean }) {
  const c = useColors();
  return (
    <Tap flat role={box ? "checkbox" : "switch"} label={title} state={{ checked: on }} onPress={() => (tick(), onPress())} style={{ flexDirection: "row", alignItems: "center", gap: space.lg, minHeight: 56, paddingVertical: space.sm }}>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label">{title}</T>
        {note && <T v="small" tone="muted">{note}</T>}
      </View>
      {box ? (
        <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, alignItems: "center", justifyContent: "center", borderColor: on ? c.accent : c.muted, backgroundColor: on ? c.accent : "transparent" }}>{on && <Icon name="check" size={17} color={c.accentInk} />}</View>
      ) : (
        <View style={{ width: 52, height: 32, borderRadius: radius.full, padding: 4, borderWidth: 2, borderColor: on ? c.accent : c.muted, backgroundColor: on ? c.accent : "transparent", alignItems: on ? "flex-end" : "flex-start", justifyContent: "center" }}>
          <View style={{ width: on ? 22 : 16, height: on ? 22 : 16, borderRadius: 11, backgroundColor: on ? c.accentInk : c.muted }} />
        </View>
      )}
    </Tap>
  );
}

const TILES = ["#4a2fd0", "#b3245a", "#0f7a58", "#1d5fbf", "#9a4a0c", "#6d2bb0", "#0c6f86", "#8f2d2d"];
export function Avatar({ name, src, size = 48 }: { name: string; src: string | null; size?: number }) {
  const [broken, setBroken] = useState(false);
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? ["?"];
  const hue = [...name].reduce((n, ch) => (n * 31 + ch.codePointAt(0)!) % TILES.length, 0);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: TILES[hue] }}>
      <T v="label" maxFontSizeMultiplier={1} style={{ color: "#ffffff", fontSize: size * 0.36, lineHeight: size * 0.5 }}>{([...words[0]!][0]! + (words[1] ? [...words[1]][0]! : "")).toUpperCase()}</T>
      {src && !broken && <Image source={src} style={{ position: "absolute", width: size, height: size }} contentFit="cover" onError={() => setBroken(true)} />}
    </View>
  );
}
