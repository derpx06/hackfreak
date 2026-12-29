/** Loading, empty and failed: always with the crew, and always with what to do next. */
import { View } from "react-native";
import { Crew, type Mood } from "./crew";
import { Button, T } from "./ui";
import { space } from "@/theme";

export function Quiet({ mood, title, text, action, onPress }: { mood: Mood; title: string; text?: string; action?: string; onPress?: () => void }) {
  return (
    <View style={{ alignItems: "center", gap: space.md, paddingVertical: space.xxl, paddingHorizontal: space.xl }}>
      <Crew mood={mood} />
      <T v="headline" style={{ textAlign: "center" }}>{title}</T>
      {text && <T tone="muted" style={{ textAlign: "center", maxWidth: 360 }}>{text}</T>}
      {action && onPress && <Button title={action} onPress={onPress} style={{ marginTop: space.sm }} />}
    </View>
  );
}
