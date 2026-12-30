/** Saying hi to somebody: a line is there already, so it takes two taps. */
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { Avatar, Field } from "./form";
import { Sheet } from "./sheet";
import { Button, Chip, IconButton, T } from "./ui";
import { useAccount } from "@/account";
import { space } from "@/theme";

export type Them = { id: string; name: string; picture: string | null; roles: string[] };

/** `about`: the hackathon both are looking at. `sent` is called once it is on its way, or was already answered. */
export function Hello({ to, about, onClose, sent }: { to: Them | null; about?: string | undefined; onClose: () => void; sent: () => unknown }) {
  // the last one stays drawn while the sheet slides away
  const [them, setThem] = useState(to);
  if (to && to.id !== them?.id) setThem(to);
  return (
    <Sheet open={!!to} onClose={onClose} onBack={onClose} label="Close" tall={470} head={them && (
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: space.xl, paddingRight: space.sm, paddingVertical: space.md }}>
        <Avatar name={them.name} src={them.picture} size={44} />
        <View style={{ flex: 1 }}>
          <T v="title" numberOfLines={1} accessibilityRole="header">Say hi to {them.name.split(" ")[0]}</T>
          <T v="small" tone="muted">You can chat once they accept.</T>
        </View>
        <IconButton name="close" label="Close" onPress={onClose} />
      </View>
    )}>
      {them && <Note key={them.id} them={them} about={about} onClose={onClose} sent={sent} />}
    </Sheet>
  );
}

function Note({ them, about, onClose, sent }: { them: Them; about?: string | undefined; onClose: () => void; sent: () => unknown }) {
  const { act } = useAccount();
  const lines = [about ? `Hi! Want to team up for ${about}?` : "Hi! Want to team up for a hackathon?", them.roles[0] ? `Hi! I need someone who does ${them.roles[0]}. Are you free?` : "Hi! What are you building next?", "Hi! I liked your profile. Which hackathon are you looking at?"];
  const [note, setNote] = useState(lines[0]!);
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (busy) return;
    setBusy(true);
    const a = await act({ do: "hi", user: them.id, note });
    setBusy(false);
    // what was typed stays when it could not be sent
    if (!a) return;
    onClose();
    await sent();
  };
  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.lg, gap: space.lg }}>
      <Field label="Your message" value={note} onChangeText={setNote} maxLength={300} multiline />
      <ScrollView horizontal keyboardShouldPersistTaps="handled" showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.xl, paddingVertical: space.xs }}>
        {lines.map((l, i) => <Chip key={l} title={["Team up?", them.roles[0] ? `Need ${them.roles[0]}` : "What next?", "Which hackathon?"][i]!} on={note === l} onPress={() => setNote(l)} />)}
      </ScrollView>
      <Button icon="send" title={busy ? "Sending" : "Send"} onPress={send} />
    </ScrollView>
  );
}
