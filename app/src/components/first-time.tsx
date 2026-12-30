/** What finding a team takes, before anybody has a profile. */
import { router } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { ScrollView, View } from "react-native";
import { Crew } from "./crew";
import { useFoot } from "./event-list";
import { Button, T } from "./ui";
import { Enter } from "@/motion";
import { radius, space, useColors } from "@/theme";

const STEPS = [["Say what you do", "Tap a few skills. It takes under a minute."], ["Say hi to someone", "The best matches for you come first."], ["Chat, then team up", "You can talk as soon as they accept."]] as const;

export function FirstTime() {
  const c = useColors();
  const foot = useFoot();
  const seen = useIsFocused();
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, width: "100%", maxWidth: 440, alignSelf: "center", justifyContent: "center", paddingHorizontal: space.xl, paddingBottom: foot, gap: space.xl }}>
      <View style={{ alignItems: "center" }}><Crew mood="cheer" size={150} paused={!seen} /></View>
      <View style={{ gap: space.lg }}>
        {STEPS.map(([title, text], i) => (
          <Enter key={title} order={i} style={{ flexDirection: "row", alignItems: "center", gap: space.lg }}>
            <View style={{ width: 40, height: 40, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><T v="title" tone="accent">{i + 1}</T></View>
            <View style={{ flex: 1 }}>
              <T v="title">{title}</T>
              <T v="small" tone="muted">{text}</T>
            </View>
          </Enter>
        ))}
      </View>
      <Button title="Start" onPress={() => router.push("/profile")} />
    </ScrollView>
  );
}
