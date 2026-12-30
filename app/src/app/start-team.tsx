/** Starting a team for one hackathon: what it builds, whom it needs, how many. */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ROLES } from "../../../src/shapes.ts";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { Field } from "@/components/form";
import { PickEvent, type Picked } from "@/components/pick-event";
import { Quiet } from "@/components/quiet";
import { SignIn } from "@/components/sign-in";
import { Button, Chip, T } from "@/components/ui";
import { useData } from "@/data";
import { useLeave } from "@/leave";
import { space, useColors } from "@/theme";

const UNSURE = "No idea yet. Let us find one together.";

export default function StartTeam() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const from = useLocalSearchParams<{ event?: string }>().event ?? "";
  const { events, ready } = useData();
  // from a hackathon it is known; from the Teams page it is picked here
  const [picked, setPicked] = useState<Picked | null>(null);
  const event = from || (picked?.id ?? "");
  const e = events.find((x) => x.id === event);
  const { me, act } = useAccount();
  const [building, setBuilding] = useState("");
  const [wanted, setWanted] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const most = Math.min(e?.teamMax ? e.teamMax - 1 : 9, 9);
  const [chosen, setSpots] = useState(3);
  const spots = Math.min(most, chosen);
  // what still stands between this and starting it, on the button itself
  const missing = !event ? "Pick the hackathon first" : building.trim().length < 10 ? "Say what you want to build" : "";
  const leave = useLeave(!!building.trim(), "Leave this team?");
  const send = async () => {
    if (busy || missing) return;
    setBusy(true);
    const a = await act({ do: "create", event, building, wanted: wanted.join(", "), spots });
    setBusy(false);
    // on to the people who could fill those spots
    if (a?.fine) leave(() => router.dismissTo({ pathname: "/looking", params: { event, tab: "" } }));
  };
  // opened from a link, or while the hackathon closed: say so before anything is typed
  if (!me) return <ScrollView style={{ backgroundColor: c.bg }}><SignIn /></ScrollView>;
  if (!me.ready) return <Quiet mood="wave" title="First, say what you do" text="Tap a few skills, and people know who they are joining. It takes under a minute." action="Start" onPress={() => router.replace("/profile")} />;
  if (!ready) return <Quiet mood="find" title="Finding this hackathon" />;
  if ((from && !e) || most < 1) return <Quiet mood="lost" title={e ? "This one is for solo participants" : "This hackathon has closed"} text={e ? "Everyone enters it on their own." : "Its registration has ended, so no new team can start."} action="See open hackathons" onPress={() => router.dismissTo("/")} />;
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Aurora />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: space.lg, gap: space.xl }}>
        {from ? <T tone="muted">For {e!.title}</T> : <PickEvent label="Which hackathon?" picked={picked} onPick={setPicked} fits={(x) => x.teamMax !== 1} />}
        <Field label="What do you want to build?" value={building} onChangeText={setBuilding} multiline maxLength={300} placeholder="A bus tracker for our campus, with live crowding" />
        {!building.trim() && <View style={{ flexDirection: "row", marginTop: -space.md }}><Chip icon="spark" title="No idea yet" onPress={() => setBuilding(UNSURE)} /></View>}
        <View style={{ gap: space.md }}>
          <T v="label">Who do you need?</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{ROLES.map((r) => <Chip key={r} title={r} on={wanted.includes(r)} onPress={() => setWanted(wanted.includes(r) ? wanted.filter((x) => x !== r) : [...wanted, r])} />)}</View>
        </View>
        <View style={{ gap: space.md }}>
          <T v="label">How many more people?</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{Array.from({ length: most }, (_, i) => <Chip key={i} title={String(i + 1)} on={spots === i + 1} onPress={() => setSpots(i + 1)} />)}</View>
          {e?.teamMax && <T v="small" tone="muted">This hackathon allows teams of up to {e.teamMax}.</T>}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: inset.bottom + space.md, borderTopWidth: 1, borderColor: c.edge, alignItems: "center" }}>
        <Button quiet={!!missing} title={busy ? "Starting" : missing || "Start the team"} onPress={send} style={{ width: "100%", maxWidth: 608 }} />
      </View>
    </KeyboardAvoidingView>
  );
}
