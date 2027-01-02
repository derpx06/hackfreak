/** Before finding teammates: one tick and one tap. Nothing to fill in. */
import { useIsFocused } from "expo-router/react-navigation";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Crew } from "./crew";
import { useFoot } from "./event-list";
import { Switch } from "./form";
import { sorry } from "./snack";
import { Button, T } from "./ui";
import { useAccount } from "@/account";
import { radius, space, useColors } from "@/theme";

export function FirstTime() {
  const c = useColors();
  const foot = useFoot();
  const seen = useIsFocused();
  const { me, save } = useAccount();
  const [adult, setAdult] = useState(false);
  const [open, setOpen] = useState(true);
  const [busy, setBusy] = useState(false);
  const start = async () => {
    if (busy) return;
    if (!adult) return sorry("Tick “I am 18 or older” first.");
    setBusy(true);
    const [wrong] = await save({ adult: "on", lookingFor: me!.lookingFor, ...(open && { open: "on" }) });
    setBusy(false);
    if (wrong) sorry(wrong);
  };
  return (
    <ScrollView contentContainerStyle={{ flexGrow: 1, width: "100%", maxWidth: 480, alignSelf: "center", justifyContent: "center", paddingHorizontal: space.lg, paddingBottom: foot, gap: space.xl }}>
      <View style={{ alignItems: "center", gap: space.md }}>
        <Crew mood="wave" size={140} paused={!seen} />
        <T v="headline" style={{ textAlign: "center" }}>Meet people to build with</T>
        <T tone="muted" style={{ textAlign: "center" }}>No form to fill in. You can add your skills later if you want.</T>
      </View>
      <View style={{ paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
        <Switch box title="I am 18 or older" note="Teams and chat are for adults. Everything else works without this." on={adult} onPress={() => setAdult(!adult)} />
        <Switch title="Let people find me" note="Shows your name and picture to signed-in students." on={open} onPress={() => setOpen(!open)} />
      </View>
      <View style={{ gap: space.md }}>
        <Button quiet={!adult} title={busy ? "One moment" : "Start"} onPress={start} />
        <T v="small" tone="muted" style={{ textAlign: "center" }}>From then on, your posts and comments show your name to others who did this too.</T>
      </View>
    </ScrollView>
  );
}
