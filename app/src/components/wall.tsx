/** The posts of the community: all of them on the tab, or those of one hackathon in its room. */
import { router, useFocusEffect } from "expo-router";
import { useScrollToTop } from "expo-router/react-navigation";
import { useCallback, useRef, useState } from "react";
import { AppState, FlatList, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TOPICS, type Post, type RoomCard, type RoomInfo } from "../../../src/shapes.ts";
import { PAD, useFoot } from "./event-list";
import { Avatar } from "./form";
import { PostCard } from "./post";
import { Quiet } from "./quiet";
import { KINDS, RoomHead, Rooms } from "./rooms";
import { Button, Chip, Icon, Segments, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { get, words } from "@/api";
import { radius, space, useColors } from "@/theme";

type Page = { posts: Post[]; next: string | null; rooms: RoomCard[]; room: RoomInfo | null };
const COLUMN = 680;

export function Wall({ event = "", top = 0 }: { event?: string; top?: number }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const bar = useFoot();
  const foot = event ? inset.bottom + space.xl : bar;
  const { me, answers, reload } = useAccount();
  const [topic, setTopic] = useState("");
  const [by, setBy] = useState("");
  const [wall, setWall] = useState<Page | null>(null);
  // the rooms stay where they are while another kind of post is fetched, so nothing jumps under the thumb
  const [head, setHead] = useState<Pick<Page, "rooms" | "room">>({ rooms: [], room: null });
  const [problem, setProblem] = useState<string | null>(null);
  const [pulling, setPulling] = useState(false);
  const [adding, setAdding] = useState(false);
  const list = useRef<FlatList<Post>>(null);
  useScrollToTop(list);
  const latest = useRef(0);
  const ask = `community?topic=${encodeURIComponent(topic)}&by=${by}&event=${encodeURIComponent(event)}`;
  const signed = !!me;
  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const next = await get<Page>(ask);
      if (turn !== latest.current) return; // an older question answered late
      setWall(next);
      setHead(next);
      setProblem(null);
    } catch (e) {
      if (turn === latest.current) setProblem(words(e));
    }
  }, [ask]);
  useFocusEffect(useCallback(() => {
    if (!signed) return;
    load();
    // coming back to the app reads the account by itself, but not the posts
    const back = AppState.addEventListener("change", (s) => s === "active" && load());
    return () => back.remove();
  }, [load, signed]));
  // looking at the community also asks whether somebody replied
  useFocusEffect(useCallback(() => {
    if (signed) reload();
  }, [signed, reload]));
  const pick = (what: () => void) => (setWall(null), setProblem(null), what());
  const write = () => router.push({ pathname: "/write", params: { event, title: head.room?.event.title ?? "" } });
  const older = async () => {
    if (adding || !wall?.next) return;
    const turn = latest.current;
    setAdding(true);
    try {
      const next = await get<Page>(`${ask}&before=${encodeURIComponent(wall.next)}`);
      if (turn === latest.current) setWall((now) => now && { ...now, posts: [...now.posts, ...next.posts.filter((p) => !now.posts.some((q) => q.id === p.id))], next: next.next });
    } catch {
      // the button below stays, to try again
    }
    setAdding(false);
  };

  if (!me) return null;
  return (
          <FlatList
            ref={list}
            data={wall?.posts ?? []}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ width: "100%", maxWidth: COLUMN + PAD * 2, alignSelf: "center", paddingTop: top + space.lg, paddingHorizontal: PAD, paddingBottom: foot, gap: space.md }}
            refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => (setPulling(true), load().finally(() => setPulling(false)))} colors={[c.accent]} progressBackgroundColor={c.card} progressViewOffset={top} />}
            onEndReached={older}
            onEndReachedThreshold={0.6}
            ListHeaderComponent={
              <View style={{ gap: space.md, paddingBottom: space.xs }}>
                {!event && (
                  <View style={{ gap: 2 }}>
                    <T v="display" accessibilityRole="header">Community</T>
                    <T tone="muted">Every hackathon has a room. Meet who is going, ask, plan, and tell how it was.</T>
                  </View>
                )}
                {head.room && <RoomHead key={head.room.event.id} room={head.room} />}
                <Tap role="link" label="Write a post" onPress={write} style={{ minHeight: 60, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
                  <Avatar name={me.ready ? me.name : "A student"} src={me.ready ? me.picture : null} size={38} />
                  <T tone="muted" style={{ flex: 1 }} numberOfLines={1}>{event ? "Ask or tell this room something" : "Ask, share an idea, review one"}</T>
                  <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><Icon name="plus" size={18} color={c.bg} /></View>
                </Tap>
                {!event && answers.slice(0, 3).map((a) => (
                  <Tap key={a.post} role="link" label={`New reply to your post: ${a.text}`} onPress={() => router.push(`/post/${a.post}`)} style={{ minHeight: 56, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: c.soft }}>
                    <Icon name="chat" size={18} color={c.accent} />
                    <View style={{ flex: 1 }}>
                      <T v="label">New reply to your post</T>
                      <T v="small" tone="muted" numberOfLines={1}>{a.text}</T>
                    </View>
                    <Icon name="arrow" size={16} color={c.muted} />
                  </Tap>
                ))}
                {!event && (wall || head.rooms.length > 0) && <Rooms of={head.rooms} />}
                {!event && <T v="title" accessibilityRole="header" style={{ marginTop: space.xs }}>From all rooms</T>}
                {!event && <Segments at={by} onPick={(key) => key !== by && pick(() => setBy(key))} of={[["", "New"], ["top", "Best this month"]]} />}
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: PAD, paddingVertical: space.xs }}>
                  {(["", ...TOPICS] as const).map((t) => <Chip key={t} title={t ? KINDS[t].many : "Everything"} icon={t ? KINDS[t].icon : undefined} on={topic === t} onPress={() => topic !== t && pick(() => setTopic(t))} />)}
                </ScrollView>
                {problem && wall && <T v="small" tone="urgent">{problem}</T>}
              </View>
            }
            ListEmptyComponent={
              problem ? <Quiet mood="offline" title="The community could not be loaded" text={problem} action="Try again" onPress={load} />
              : !wall ? <Quiet mood="run" title="Getting the posts" />
              : <Quiet mood="chat" title={topic ? "Nothing here yet" : event ? "This room is quiet" : "Be the first to post"} text={event ? "Tap one of the ready questions above, or write your own. Everyone who opens this hackathon sees it." : "Walk into a hackathon's room above, or write something here."} action="Write a post" onPress={write} />
            }
            ListFooterComponent={wall?.next ? <Button quiet title={adding ? "Loading" : "Show older posts"} onPress={older} /> : <View />}
            renderItem={({ item }) => <PostCard post={item} changed={load} room={event} />}
          />
  );
}
