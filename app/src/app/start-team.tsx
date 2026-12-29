/** Starting a team for one hackathon: what it builds, whom it needs, how many. */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ROLES } from "../../../src/shapes.ts";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { Field } from "@/components/form";
import { Button, Chip, T } from "@/components/ui";
import { useData } from "@/data";
import { space, useColors } from "@/theme";

export default function StartTeam() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { event = "" } = useLocalSearchParams<{ event?: string }>();
  const e = useData().events.find((x) => x.id === event);
  const { act } = useAccount();
  const [building, setBuilding] = useState("");
  const [wanted, setWanted] = useState<string[]>([]);
  const [skills, setSkills] = useState("");
  const [busy, setBusy] = useState(false);
  const most = Math.min(e?.teamMax ? e.teamMax - 1 : 9, 9);
  const [spots, setSpots] = useState(Math.min(most, 3));
  const short = building.trim().length < 10;
  const send = async () => {
    if (busy) return;
    setBusy(true);
    const a = await act({ do: "create", event, building, wanted: [...wanted, skills].filter(Boolean).join(", "), spots });
    setBusy(false);
    // on to the people who could fill those spots
    if (a?.fine) router.dismissTo({ pathname: "/looking", params: { event, tab: "" } });
  };
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Aurora />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: space.lg, gap: space.xl }}>
        {e && <T tone="muted">For {e.title}</T>}
        <Field label="What do you want to build?" value={building} onChangeText={setBuilding} multiline maxLength={300} placeholder="A bus tracker for our campus, with live crowding" note="A sentence is enough. People decide on this, so be specific." />
        <View style={{ gap: space.md }}>
          <T v="label">Who do you need?</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{ROLES.map((r) => <Chip key={r} title={r} on={wanted.includes(r)} onPress={() => setWanted(wanted.includes(r) ? wanted.filter((x) => x !== r) : [...wanted, r])} />)}</View>
        </View>
        <Field label="Skills (optional)" value={skills} onChangeText={setSkills} maxLength={200} placeholder="React, Figma" note="People with these are shown to you first." autoCapitalize="none" />
        <View style={{ gap: space.md }}>
          <T v="label">How many more people?</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{Array.from({ length: most }, (_, i) => <Chip key={i} title={String(i + 1)} on={spots === i + 1} onPress={() => setSpots(i + 1)} />)}</View>
          {e?.teamMax && <T v="small" tone="muted">This hackathon allows teams of up to {e.teamMax}.</T>}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: inset.bottom + space.md, borderTopWidth: 1, borderColor: c.edge, alignItems: "center" }}>
        <Button quiet={short} title={busy ? "Starting" : short ? "Say what you want to build first" : "Start the team"} onPress={() => !short && send()} style={{ width: "100%", maxWidth: 608 }} />
      </View>
    </KeyboardAvoidingView>
  );
}
