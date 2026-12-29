/** Block and report, on every profile and chat. */
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Field } from "./form";
import { Button, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { shuffle } from "@/motion";
import { radius, space, useColors } from "@/theme";

export function Safety({ id, name, start = false }: { id: string; name: string; start?: boolean }) {
  const c = useColors();
  const { act, reload } = useAccount();
  const [shown, setShown] = useState(start);
  const [reason, setReason] = useState("");
  const go = async (form: Record<string, unknown>) => {
    const a = await act({ user: id, ...form });
    if (!a?.fine) return;
    await reload();
    router.dismissTo("/people");
  };
  if (!shown)
    return (
      <Tap onPress={() => (shuffle(), setShown(true))} style={{ alignSelf: "center", minHeight: 48, justifyContent: "center", paddingHorizontal: space.lg, borderRadius: radius.full }}>
        <T v="label" tone="muted">Block or report</T>
      </Tap>
    );
  return (
    <View style={{ padding: space.lg, gap: space.lg, borderRadius: radius.lg, backgroundColor: c.card }}>
      <View style={{ gap: space.md }}>
        <T v="small" tone="muted">Blocking hides you from each other and ends the chat.</T>
        <Button quiet title={`Block ${name}`} onPress={() => go({ do: "block" })} />
      </View>
      <View style={{ gap: space.md }}>
        <Field label="What happened?" value={reason} onChangeText={setReason} multiline maxLength={500} note="The person who runs Hackzy reads this, with your last 30 messages together. It also blocks them." />
        <Button danger title="Report and block" onPress={() => go({ do: "report", reason })} />
      </View>
    </View>
  );
}
