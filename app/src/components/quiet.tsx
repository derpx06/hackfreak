/** Loading, empty and failed: always with the crew, and always with what to do next. */
import { useIsFocused } from "expo-router/react-navigation";
import { View } from "react-native";
import { Crew, type Mood } from "./crew";
import { Button, T } from "./ui";
import { useFrame } from "@/frame";
import { Enter } from "@/motion";
import { space } from "@/theme";

export function Quiet({ mood, title, text, action, onPress }: { mood: Mood; title: string; text?: string; action?: string; onPress?: () => void }) {
  const seen = useIsFocused();
  const { height, short } = useFrame();
  return (
    <View style={{ alignItems: "center", gap: space.md, paddingVertical: short ? space.sm : Math.max(space.xxl, height * 0.09), paddingHorizontal: space.xl }}>
      <Enter key={mood} style={{ paddingTop: space.xl, paddingBottom: space.sm }}><Crew mood={mood} size={short ? 110 : 176} paused={!seen} /></Enter>
      <Enter order={1}><T v="headline" style={{ textAlign: "center" }}>{title}</T></Enter>
      {text && <Enter order={2}><T tone="muted" style={{ textAlign: "center", maxWidth: 360 }}>{text}</T></Enter>}
      {action && onPress && <Enter order={3}><Button title={action} onPress={onPress} style={{ marginTop: space.sm }} /></Enter>}
    </View>
  );
}
