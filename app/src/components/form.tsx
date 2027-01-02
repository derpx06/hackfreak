/** What a form is made of: a box to type in, a switch, and a face. */
import { Image } from "expo-image";
import { useState } from "react";
import { TextInput, View, type TextInputProps } from "react-native";
import { Button, IconButton, T, Tap, Icon } from "./ui";
import { Glide } from "@/motion";
import { tick } from "@/touch";
import { font, radius, space, useColors, TILES } from "@/theme";

/** The name over something to fill in, and whether it can be left out. */
export const Label = ({ text, need }: { text: string; need?: boolean | undefined }) => (
  <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: space.sm }}>
    <T v="label" style={{ flexShrink: 1 }}>{text}</T>
    {need && <T v="small" tone="muted">Required</T>}
  </View>
);

/** `need`: it has to be filled in. `error`: marks it, and a text says what to do. */
export function Field({ label, note, error, need, style, ...rest }: TextInputProps & { label: string; note?: string; error?: boolean | string; need?: boolean }) {
  const c = useColors();
  const [on, setOn] = useState(false);
  return (
    <View style={{ gap: space.sm }}>
      <Label text={label} need={need} />
      <TextInput
        accessibilityLabel={need ? `${label}, required` : label}
        placeholderTextColor={c.muted}
        {...rest}
        onFocus={() => setOn(true)}
        onBlur={() => setOn(false)}
        style={[{ minHeight: rest.multiline ? 104 : 52, paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: error ? c.urgent : on ? c.accent : c.line, backgroundColor: c.card, color: c.ink, fontFamily: font.body, fontSize: 16, textAlignVertical: rest.multiline ? "top" : "center" }, style]}
      />
      {typeof error === "string" ? <T v="small" tone="urgent" accessibilityRole="alert">{error}</T> : note && <T v="small" tone="muted">{note}</T>}
    </View>
  );
}

/** A list to fill in, one thing to a row. Kept as text with a line for each, which is how it is sent. */
export function Lines({ label, one, max, value, onChange, placeholder, error }: { label: string; one: string; max: number; value: string; onChange: (v: string) => void; placeholder: string; error?: boolean }) {
  const c = useColors();
  const rows = value.split("\n");
  const [added, setAdded] = useState(false);
  const put = (i: number, v: string) => onChange(rows.map((r, n) => (n === i ? v.replace(/\s*\n\s*/g, " ") : r)).join("\n"));
  return (
    <View style={{ gap: space.sm }}>
      <T v="label">{label}</T>
      {rows.map((r, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: space.xs }}>
          <TextInput
            accessibilityLabel={rows.length > 1 ? `${label} ${i + 1}` : label}
            value={r}
            onChangeText={(v) => put(i, v)}
            maxLength={160}
            multiline
            submitBehavior="blurAndSubmit"
            autoFocus={added && i === rows.length - 1}
            placeholder={i ? "" : placeholder}
            placeholderTextColor={c.muted}
            style={{ flex: 1, minHeight: 52, paddingHorizontal: space.lg, paddingVertical: space.md, borderRadius: radius.md, borderWidth: 1.5, borderColor: error ? c.urgent : c.line, backgroundColor: c.card, color: c.ink, fontFamily: font.body, fontSize: 16, textAlignVertical: "center" }}
          />
          {(rows.length > 1 || r !== "") && <IconButton name="close" label={`Remove ${one} ${i + 1}`} color={c.muted} onPress={() => onChange(rows.filter((_, n) => n !== i).join("\n"))} />}
        </View>
      ))}
      {rows.length < max && rows.at(-1)!.trim() !== "" && <Button quiet small icon="plus" title={`Add another ${one}`} style={{ alignSelf: "flex-start" }} onPress={() => (setAdded(true), onChange(`${value}\n`))} />}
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
        <Glide style={{ width: 52, height: 32, borderRadius: radius.full, padding: 3, backgroundColor: on ? c.accent : c.line }}>
          <Glide style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: "#ffffff", boxShadow: "0 2px 5px rgba(0,0,0,0.3)", transform: [{ translateX: on ? 20 : 0 }] }} />
        </Glide>
      )}
    </Tap>
  );
}

export function Avatar({ name, src, size = 48 }: { name: string; src: string | null; size?: number }) {
  const c = useColors();
  const [broken, setBroken] = useState(false);
  // nobody in particular: a face without initials, so that two of them do not look like the same person
  if (name === "A student") return <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: c.raised }}><Icon name="person" size={size * 0.52} color={c.muted} /></View>;
  const words = name.match(/[\p{L}\p{N}]+/gu) ?? ["?"];
  const hue = [...name].reduce((n, ch) => (n * 31 + ch.codePointAt(0)!) % TILES.length, 0);
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden", alignItems: "center", justifyContent: "center", backgroundColor: TILES[hue] }}>
      <T v="label" maxFontSizeMultiplier={1} style={{ color: "#ffffff", fontSize: size * 0.36, lineHeight: size * 0.5 }}>{([...words[0]!][0]! + (words[1] ? [...words[1]][0]! : "")).toUpperCase()}</T>
      {src && !broken && <Image source={src} style={{ position: "absolute", width: size, height: size }} contentFit="cover" onError={() => setBroken(true)} />}
    </View>
  );
}
