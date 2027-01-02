/** A post's text with its bold, italic, lists and project links. */
import { Linking, View, type StyleProp, type TextStyle } from "react-native";
import { spans } from "../../../src/markup.ts";
import { sorry } from "./snack";
import { T } from "./ui";
import { font, useColors } from "@/theme";

const look = (s: { bold?: boolean; italic?: boolean }): TextStyle => ({ ...(s.bold && { fontFamily: font.bold }), ...(s.italic && { fontStyle: "italic" }) });
const inherit = { fontSize: undefined, lineHeight: undefined, letterSpacing: undefined, color: undefined } as const;

function Line({ text }: { text: string }) {
  const c = useColors();
  return spans(text).filter((s) => !s.sign).map((s, i) => (
    <T key={i} {...(s.link && { accessibilityRole: "link" as const, onPress: () => Linking.openURL(s.link!).catch(() => sorry("This link could not be opened.")) })} style={[inherit, look(s), s.link ? { color: c.accent, textDecorationLine: "underline" } : undefined]}>{s.text}</T>
  ));
}

/** `lines`: cut after so many, as one run of text. Whole, each point of a list keeps its own edge. */
export function Rich({ text, lines, style }: { text: string; lines?: number; style?: StyleProp<TextStyle> }) {
  if (lines) return <T numberOfLines={lines} style={style}><Line text={text.replace(/^- /gm, "•  ")} /></T>;
  const blocks: string[] = [];
  for (const line of text.split("\n")) {
    const last = blocks.at(-1);
    if (last === undefined || line.startsWith("- ") || last.startsWith("- ")) blocks.push(line);
    else blocks[blocks.length - 1] = `${last}\n${line}`;
  }
  return (
    <View style={{ gap: 4 }}>
      {blocks.map((b, i) => b.startsWith("- ") ? (
        <View key={i} style={{ flexDirection: "row", gap: 10, paddingLeft: 4 }}>
          <T style={style}>•</T>
          <T selectable style={[style, { flex: 1 }]}><Line text={b.slice(2)} /></T>
        </View>
      ) : <T key={i} selectable style={style}><Line text={b.trim()} /></T>)}
    </View>
  );
}

/** The same while it is written: every character stays, and the signs step back. */
export function Inked({ text }: { text: string }) {
  const c = useColors();
  return spans(text).map((s, i) => <T key={i} style={[{ fontSize: 17, lineHeight: 26 }, look(s), s.sign ? { color: c.muted } : s.link ? { color: c.accent } : undefined]}>{s.text}</T>);
}
