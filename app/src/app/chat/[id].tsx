/** One conversation. Newest at the bottom, where the thumb is. */
import { router, Stack, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useMemo, useRef, useState } from "react";
import { FlatList, KeyboardAvoidingView, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { day } from "@web/view.ts";
import type { brief } from "../../../../src/shapes.ts";
import { useAccount } from "@/account";
import { get, Refused, words } from "@/api";
import { Aurora } from "@/components/aurora";
import { Avatar } from "@/components/form";
import { Quiet } from "@/components/quiet";
import { Safety } from "@/components/safety";
import { SignIn } from "@/components/sign-in";
import { IconButton, T, Tap } from "@/components/ui";
import { Enter } from "@/motion";
import { stamp } from "@web/chat.ts";
import { font, radius, space, useColors } from "@/theme";

type Message = { id: string; text: string; at: string; mine: boolean };
type Thread = { them: ReturnType<typeof brief>; messages: Message[] };

export default function Chat() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, act, reload } = useAccount();
  const [thread, setThread] = useState<Thread | null>(null);
  const [problem, setProblem] = useState<{ gone: boolean; text: string } | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState<Message | null>(null);
  const [safety, setSafety] = useState(false);
  const had = useRef(0);

  const load = useCallback(async () => {
    try {
      const next = await get<Thread>(`chat/${encodeURIComponent(id)}`);
      setThread(next);
      setProblem(null);
      // reading them clears the count on the tab
      if (next.messages.length !== had.current) {
        had.current = next.messages.length;
        reload();
      }
    } catch (e) {
      const gone = e instanceof Refused && e.status === 404;
      if (gone) setThread(null);
      setProblem({ gone, text: words(e) });
    }
  }, [id, reload]);
  useFocusEffect(useCallback(() => {
    if (!me?.id) return;
    load();
    // ponytail: asks again every 4 seconds while a chat is open; a socket when there are enough chats to need one
    const t = setInterval(load, 4_000);
    return () => clearInterval(t);
  }, [me?.id, load]));

  const send = async () => {
    const said = text.trim();
    if (!said || sending) return;
    setText("");
    setSending({ id: "sending", text: said, at: new Date().toISOString(), mine: true });
    const a = await act({ do: "send", user: id, text: said }, true);
    // nothing typed is ever lost: a message that did not go comes back into the box
    if (!a?.fine) setText((now) => (now ? `${said}\n${now}` : said));
    else await load();
    setSending(null);
  };

  const list = useMemo(() => [...(thread?.messages ?? []), ...(sending ? [sending] : [])].reverse(), [thread, sending]);
  if (!me) return <ScrollView><SignIn /></ScrollView>;
  if (!thread) return !problem ? <Quiet mood="run" title="Opening the chat" /> : problem.gone ? <Quiet mood="lost" title="This chat is not open" text="You can message each other once one of you accepts." action="See messages" onPress={() => router.dismissTo({ pathname: "/people", params: { tab: "messages" } })} /> : <Quiet mood="lost" title="This chat could not be loaded" text={problem.text} action="Try again" onPress={load} />;
  const { them } = thread;

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen
        options={{
          title: them.name,
          headerTitle: () => (
            <Tap flat role="link" label={`${them.name}'s profile`} onPress={() => router.push({ pathname: "/person/[id]", params: { id: them.id } })} style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48, paddingRight: space.md }}>
              <Avatar name={them.name} src={them.picture} size={36} />
              <T v="title" numberOfLines={1} style={{ maxWidth: 200 }}>{them.name}</T>
            </Tap>
          ),
          headerRight: () => <IconButton name={safety ? "close" : "flag"} label={safety ? "Back to the chat" : "Block or report"} onPress={() => setSafety(!safety)} />,
        }}
      />
      <Aurora />
      {safety ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 720, alignSelf: "center", padding: space.lg }}><Safety id={them.id} name={them.name.split(" ")[0]!} start /></ScrollView>
      ) : (
        <>
          <FlatList
            style={{ flex: 1 }}
            inverted={list.length > 0}
            data={list}
            keyExtractor={(m) => m.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ width: "100%", maxWidth: 760, alignSelf: "center", padding: space.lg, gap: 4 }}
            ListEmptyComponent={<Quiet mood="wave" title={`Say hello to ${them.name.split(" ")[0]}`} text="Ask what they like building, or which hackathon they have in mind. Meet in public places, and never send money." />}
            renderItem={({ item: m, index: i }) => {
              // the list runs backwards: the one after is the older one
              const older = list[i + 1];
              const newer = list[i - 1];
              const fresh = !older || day(older.at) !== day(m.at);
              const last = !newer || newer.mine !== m.mine || Date.parse(newer.at) - Date.parse(m.at) > 300_000;
              return (
                <Enter from={i ? 0 : 10}>
                  {fresh && <T v="tiny" tone="muted" style={{ textAlign: "center", paddingVertical: space.md }}>{day(m.at)}</T>}
                  <View style={{ alignItems: m.mine ? "flex-end" : "flex-start", paddingBottom: last ? space.sm : 0 }}>
                    <View style={{ maxWidth: "82%", paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, borderBottomRightRadius: m.mine && last ? 6 : 20, borderBottomLeftRadius: !m.mine && last ? 6 : 20, backgroundColor: m.mine ? c.accent : c.card, opacity: m.id === "sending" ? 0.6 : 1 }}>
                      <T selectable tone={m.mine ? "accentInk" : "ink"}>{m.text}</T>
                    </View>
                    {last && <T v="tiny" tone="muted" style={{ paddingTop: 4, paddingHorizontal: 6 }}>{m.id === "sending" ? "Sending" : stamp(m.at)}</T>}
                  </View>
                </Enter>
              );
            }}
          />
          {problem && <T v="small" tone="urgent" style={{ textAlign: "center", padding: space.sm }}>{problem.text}</T>}
          <View style={{ paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: inset.bottom + space.sm, borderTopWidth: 1, borderColor: c.edge, alignItems: "center" }}>
            <View style={{ width: "100%", maxWidth: 736, flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
              <TextInput value={text} onChangeText={setText} multiline rows={1} maxLength={1000} placeholder="Message" placeholderTextColor={c.muted} accessibilityLabel={`Message ${them.name}`} style={{ flex: 1, minWidth: 0, minHeight: 48, maxHeight: 140, paddingHorizontal: space.lg, paddingTop: 12, paddingBottom: 12, borderRadius: 24, backgroundColor: c.card, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
              <IconButton name="up" label="Send" onPress={send} bg={text.trim() ? c.accent : c.raised} color={text.trim() ? c.accentInk : c.muted} state={{ disabled: !text.trim() }} />
            </View>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}
