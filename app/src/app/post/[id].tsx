/** One community post, what was said under it, and a box to answer. */
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState, type ComponentRef } from "react";
import { KeyboardAvoidingView, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Post } from "../../../../src/shapes.ts";
import { useAccount } from "@/account";
import { get, Refused, words } from "@/api";
import { Aurora } from "@/components/aurora";
import { PostCard } from "@/components/post";
import { Quiet } from "@/components/quiet";
import { IconButton, T } from "@/components/ui";
import { Enter } from "@/motion";
import { font, space, useColors } from "@/theme";

type Thread = { post: Post; replies: Post[] };

export default function PostPage() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, act, opened } = useAccount();
  const [found, setFound] = useState<Thread | null>(null);
  const [problem, setProblem] = useState<{ gone: boolean; text: string } | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [pulling, setPulling] = useState(false);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const said = useRef(false); // a reply of yours has just gone up: it is the last one, so show the end
  const load = useCallback(async () => {
    try {
      setFound(await get<Thread>(`community/${encodeURIComponent(id)}`));
      setProblem(null);
    } catch (e) {
      setProblem({ gone: e instanceof Refused && e.status === 404, text: words(e) });
    }
  }, [id]);
  useEffect(() => {
    load();
  }, [load]);
  const last = found?.post.mine ? found.replies.reduce((at, r) => (r.at > at ? r.at : at), "") : "";
  useEffect(() => {
    if (last) opened(id, last);
  }, [id, last]);
  const back = () => (router.canGoBack() ? router.back() : router.replace("/community"));
  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    if ((await act({ do: "reply", id, text }, true))?.fine) {
      setText("");
      said.current = true;
      await load();
    }
    setBusy(false);
  };
  if (problem?.gone) return <Quiet mood="lost" title="This post is no longer there" text="It was deleted, or it is hidden from you." action="Back to the community" onPress={back} />;
  if (!found) return problem ? <Quiet mood="offline" title="This post could not be loaded" text={problem.text} action="Try again" onPress={load} /> : <Quiet mood="run" title="Opening the post" />;
  const ready = !!text.trim() && !busy;
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Aurora />
      <ScrollView ref={page} onContentSizeChange={() => said.current && ((said.current = false), page.current?.scrollToEnd())} keyboardShouldPersistTaps="handled" refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => (setPulling(true), load().finally(() => setPulling(false)))} colors={[c.accent]} progressBackgroundColor={c.card} />} contentContainerStyle={{ width: "100%", maxWidth: 712, alignSelf: "center", padding: space.lg, gap: space.md }}>
        <PostCard post={found.post} kind="page" changed={back} />
        <T v="label" tone="muted" accessibilityRole="header" style={{ paddingTop: space.sm, paddingHorizontal: space.xs }}>{found.replies.length ? `${found.replies.length} ${found.replies.length === 1 ? "reply" : "replies"}` : "No replies yet. Say something useful."}</T>
        {found.replies.map((r) => <Enter key={r.id} from={6}><PostCard post={r} kind="reply" asked={found.post.mine && found.post.topic === "Question"} best={r.id === found.post.best} changed={load} /></Enter>)}
        {problem && <T v="small" tone="urgent">{problem.text}</T>}
      </ScrollView>
      <View style={{ paddingHorizontal: space.md, paddingTop: space.sm, paddingBottom: inset.bottom + space.sm, borderTopWidth: 1, borderColor: c.edge, alignItems: "center", gap: 6 }}>
        <View style={{ width: "100%", maxWidth: 688, flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
          <TextInput value={text} onChangeText={setText} multiline rows={1} maxLength={1000} placeholder={me?.ready ? "Write a reply" : "Reply as “A student”"} placeholderTextColor={c.muted} accessibilityLabel="Your reply" style={{ flex: 1, minWidth: 0, minHeight: 48, maxHeight: 140, paddingHorizontal: space.lg, paddingTop: 12, paddingBottom: 12, borderRadius: 24, backgroundColor: c.card, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
          <IconButton name="up" label="Send" onPress={send} bg={ready ? c.accent : c.raised} color={ready ? c.accentInk : c.muted} state={{ disabled: !ready }} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
