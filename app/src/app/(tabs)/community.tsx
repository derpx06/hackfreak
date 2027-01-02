/** The community: a way to write, and what everybody wrote. Anyone signed in may post, with a profile or without. */
import { router, useFocusEffect } from "expo-router";
import { useScrollToTop } from "expo-router/react-navigation";
import { useCallback, useRef, useState } from "react";
import { AppState, FlatList, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Post } from "../../../../src/shapes.ts";
import { useAccount } from "@/account";
import { get, words } from "@/api";
import { PAD, useFoot } from "@/components/event-list";
import { Avatar } from "@/components/form";
import { Behind } from "@/components/glass";
import { Nudge } from "@/components/nudge";
import { PostCard } from "@/components/post";
import { Quiet } from "@/components/quiet";
import { SignIn } from "@/components/sign-in";
import { Button, Icon, T, Tap } from "@/components/ui";
import { radius, space, useColors } from "@/theme";

const COLUMN = 680;
type Page = { posts: Post[]; next: string | null };

/** Looks like a field, and opens the page to write on. */
function Composer() {
  const c = useColors();
  const { me } = useAccount();
  return (
    <Tap flat label="Write a post" onPress={() => router.push("/write")} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: 8, paddingRight: 8, borderRadius: radius.full, backgroundColor: c.raised }}>
      <Avatar name={me!.ready ? me!.name : "A student"} src={me!.ready ? me!.picture : null} size={40} />
      <T tone="muted" style={{ flex: 1, fontSize: 16 }}>Ask or share anything</T>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><Icon name="plus" size={18} color={c.bg} /></View>
    </Tap>
  );
}

function Feed() {
  const c = useColors();
  const top = useSafeAreaInsets().top;
  const foot = useFoot();
  const { answers, reload } = useAccount();
  const [page, setPage] = useState<Page | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const [adding, setAdding] = useState(false);
  const list = useRef<FlatList<Post>>(null);
  useScrollToTop(list);
  const latest = useRef(0);
  const had = useRef(0);
  had.current = page?.posts.length ?? 0;
  const before = (next: string) => get<Page>(`community?before=${encodeURIComponent(next)}`);
  /** Coming back reads as many as were there, so the place in the list is kept. */
  const load = useCallback(async (keep = true) => {
    const turn = ++latest.current;
    try {
      const now = await get<Page>("community");
      for (let more = 0; keep && more < 9 && now.next && now.posts.length < had.current && turn === latest.current; more++) {
        const older = await before(now.next);
        now.posts.push(...older.posts.filter((p) => !now.posts.some((q) => q.id === p.id)));
        now.next = older.next;
      }
      if (turn !== latest.current) return; // an older question answered late
      setPage(now);
      setProblem(null);
    } catch (e) {
      if (turn === latest.current) setProblem(words(e));
    }
  }, []);
  useFocusEffect(useCallback(() => {
    load();
    reload(); // also asks whether somebody replied
    // coming back to the app reads the account by itself, but not the posts
    const back = AppState.addEventListener("change", (s) => s === "active" && load());
    return () => back.remove();
  }, [load, reload]));
  const older = async () => {
    if (adding || !page?.next) return;
    const turn = latest.current;
    setAdding(true);
    try {
      const next = await before(page.next);
      if (turn === latest.current) setPage((now) => now && { posts: [...now.posts, ...next.posts.filter((p) => !now.posts.some((q) => q.id === p.id))], next: next.next });
    } catch {
      // the button below stays, to try again
    }
    setAdding(false);
  };
  return (
    <FlatList
      ref={list}
      data={page?.posts ?? []}
      keyExtractor={(p) => p.id}
      contentContainerStyle={{ width: "100%", maxWidth: COLUMN, alignSelf: "center", paddingTop: top + space.lg, paddingBottom: foot }}
      refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => (setPulling(true), load(false).finally(() => setPulling(false)))} colors={[c.accent]} progressBackgroundColor={c.card} progressViewOffset={top} />}
      onEndReached={older}
      onEndReachedThreshold={0.6}
      ListHeaderComponent={
        <View style={{ gap: space.md, paddingHorizontal: PAD, paddingBottom: space.md, borderBottomWidth: 1, borderColor: c.line }}>
          <T v="display" accessibilityRole="header">Community</T>
          <Composer />
          <Nudge />
          {answers.slice(0, 3).map((a) => (
            <Tap key={a.post} role="link" label={`New reply to your post: ${a.text}`} onPress={() => router.push(`/post/${a.post}`)} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: c.soft }}>
              <Icon name="chat" size={18} color={c.accent} />
              <View style={{ flex: 1 }}>
                <T v="label">New reply to your post</T>
                <T v="small" tone="muted" numberOfLines={1}>{a.text}</T>
              </View>
              <Icon name="arrow" size={16} color={c.muted} />
            </Tap>
          ))}
          {problem && page && <T v="small" tone="urgent">{problem}</T>}
        </View>
      }
      ListEmptyComponent={
        problem ? <Quiet mood="offline" title="The community could not be loaded" text={problem} action="Try again" onPress={() => load()} />
        : !page ? <Quiet mood="run" title="Getting the posts" />
        : <Quiet mood="chat" title="Be the first to post" text="Ask about a hackathon, find people to travel with, or show what you built." />
      }
      ListFooterComponent={page?.next ? <View style={{ padding: PAD }}><Button quiet title={adding ? "Loading" : "Show older posts"} onPress={older} /></View> : <View />}
      ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: c.line }} />}
      renderItem={({ item }) => <PostCard post={item} changed={() => load()} />}
    />
  );
}

export default function Community() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { me, known, failed } = useAccount();
  return (
    <View style={{ flex: 1, backgroundColor: c.card }}>
      <Behind of="community">
        {me ? <Feed key={me.id} /> : (
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingTop: inset.top, paddingBottom: 110 }}>
            {!known && !failed ? <Quiet mood="run" title="One moment" /> : <SignIn />}
          </ScrollView>
        )}
      </Behind>
    </View>
  );
}
