/** A new post: one field and its formatting. Nothing is asked, and a half-written one waits for next time. */
import { router, Stack } from "expo-router";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import { Keyboard, KeyboardAvoidingView, Platform, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { bullets, carryOn, wrap, type Edit } from "../../../src/markup.ts";
import { useAccount } from "@/account";
import { Avatar } from "@/components/form";
import { PickEvent, type Picked } from "@/components/pick-event";
import { Inked } from "@/components/rich";
import { Sheet } from "@/components/sheet";
import { SignIn } from "@/components/sign-in";
import { Button, Chip, IconButton, T } from "@/components/ui";
import { read, write } from "@/store";
import { font, space, useColors } from "@/theme";

const MAX = 2000;
const web = Platform.OS === "web"; // the web build is only for our own checks, and cannot draw inside its field

export default function Write() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { me, act } = useAccount();
  const draft = `draft:${me?.id}`;
  const [text, setText] = useState(() => read(draft, ""));
  const [about, setAbout] = useState<Picked | null>(null);
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  const field = useRef<ComponentRef<typeof TextInput>>(null);
  const at = useRef({ start: text.length, end: text.length });
  // where the cursor goes after a button changed the text. Android moves it to the end while it draws the new text,
  // so it is put there once that is drawn, and where the field says it is does not count until then
  const [put, setPut] = useState<{ start: number; end: number } | null>(null);
  const moving = useRef<typeof put>(null);
  useEffect(() => {
    if (!put) return;
    const go = () => {
      if (moving.current !== put) return;
      if (web) (field.current as unknown as HTMLTextAreaElement | null)?.setSelectionRange(put.start, put.end);
      else field.current?.setSelection(put.start, put.end);
    };
    const frame = requestAnimationFrame(go);
    const timer = setTimeout(() => {
      go();
      if (moving.current === put) moving.current = null;
    }, 80);
    return () => (cancelAnimationFrame(frame), clearTimeout(timer));
  }, [put]);
  useEffect(() => write(draft, text), [draft, text]);
  if (!me) return <ScrollView style={{ backgroundColor: c.bg }}><SignIn /></ScrollView>;

  const typed = text.trim() !== "";
  const edit = (next: Edit) => {
    if (next.text.length > MAX) return;
    setText(next.text);
    at.current = { start: next.start, end: next.end };
    setPut((moving.current = at.current));
    field.current?.focus();
  };
  const send = async () => {
    if (busy || !typed) return;
    setBusy(true);
    const fine = (await act({ do: "post", text, ...(about && { event: about.id }) }))?.fine;
    setBusy(false);
    if (!fine) return;
    write(draft, "");
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace("/community");
  };
  const tool = (name: "bold" | "italic" | "list", label: string, change: (e: Edit) => Edit) => <IconButton key={name} name={name} label={label} size={48} color={c.ink} onPress={() => edit(change({ text, ...at.current }))} />;
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.card }}>
      <Stack.Screen options={{ headerRight: () => <Button small quiet={!typed} title={busy ? "Posting" : "Post"} onPress={send} style={{ minWidth: 84 }} /> }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, width: "100%", maxWidth: 680, alignSelf: "center", padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Avatar name={me.ready ? me.name : "A student"} src={me.ready ? me.picture : null} size={40} />
          <View style={{ flex: 1 }}>
            <T v="label" numberOfLines={1}>{me.ready ? me.name : "A student"}</T>
            {!me.ready && <T v="small" tone="muted">Your name is not shown.</T>}
          </View>
        </View>
        <TextInput
          ref={field}
          autoFocus
          multiline
          scrollEnabled={false}
          maxLength={MAX}
          {...(web && { value: text })}
          onChangeText={(next) => {
            moving.current = null;
            const more = carryOn(text, next);
            if (more) edit(more);
            else setText(next);
          }}
          onSelectionChange={({ nativeEvent: { selection } }) => {
            if (!moving.current) at.current = selection;
          }}
          placeholder="Ask or share anything"
          placeholderTextColor={c.muted}
          accessibilityLabel="Your post"
          style={{ flexGrow: 1, minHeight: 160, padding: 0, color: c.ink, fontFamily: font.body, fontSize: 17, lineHeight: 26, textAlignVertical: "top" }}
        >
          {web ? undefined : <Inked text={text} />}
        </TextInput>
        {about && <View style={{ flexDirection: "row" }}><Chip icon="ticket" title={about.title.length > 34 ? `${about.title.slice(0, 33).trim()}…` : about.title} remove onPress={() => setAbout(null)} /></View>}
      </ScrollView>
      <View style={{ paddingBottom: inset.bottom, borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card, alignItems: "center" }}>
        <View accessibilityRole="toolbar" style={{ width: "100%", maxWidth: 680, minHeight: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: space.sm }}>
          {tool("bold", "Bold", (e) => wrap(e, "*"))}
          {tool("italic", "Italic", (e) => wrap(e, "_"))}
          {tool("list", "List", bullets)}
          <IconButton name="ticket" label="Add a hackathon" size={48} color={about ? c.accent : c.ink} onPress={() => (Keyboard.dismiss(), setPicking(true))} />
          <View style={{ flex: 1 }} />
          {text.length > MAX - 200 && <T v="small" tone="muted" style={{ paddingRight: space.sm, fontVariant: ["tabular-nums"] }}>{MAX - text.length} left</T>}
        </View>
      </View>
      <Sheet open={picking} onClose={() => setPicking(false)} onBack={() => setPicking(false)} label="Close" tall={560} head={<T v="headline" accessibilityRole="header" style={{ padding: space.xl, paddingBottom: space.md }}>Add a hackathon</T>}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: space.xl, paddingBottom: space.lg }}>
          <PickEvent label="Which one is this about?" picked={null} onPick={(e) => (setAbout(e), setPicking(false))} />
        </ScrollView>
      </Sheet>
    </KeyboardAvoidingView>
  );
}
