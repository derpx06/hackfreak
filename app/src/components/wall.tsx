/** The posts of the community: all of them on the tab, or those of one hackathon in its room. */
import { router, useFocusEffect } from "expo-router";
import { useScrollToTop } from "expo-router/react-navigation";
import { useCallback, useRef, useState } from "react";
import { AppState, FlatList, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TOPICS, type Post, type RoomCard, type RoomInfo, type Topic } from "../../../src/shapes.ts";
import { PAD, useFoot } from "./event-list";
import { Avatar } from "./form";
import { PostCard } from "./post";
import { Quiet } from "./quiet";
import { KINDS, RoomHead, Rooms, starters, toWrite } from "./rooms";
import { Sheet } from "./sheet";
import { Button, Chip, Icon, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { get, words } from "@/api";
import { radius, space, useColors } from "@/theme";
import type { IconName } from "@web/icons.ts";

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
  const [sheet, setSheet] = useState(false);
  const list = useRef<FlatList<Post>>(null);
  useScrollToTop(list);
  const latest = useRef(0);
  const ask = `community?topic=${encodeURIComponent(topic)}&by=${by}&event=${encodeURIComponent(event)}`;
  const signed = !!me;
  const had = useRef(0);
  had.current = wall?.posts.length ?? 0;
  /** Coming back reads as many as were there, so the place in the list is kept. */
  const load = useCallback(async (keep = true) => {
    const turn = ++latest.current;
    try {
      const next = await get<Page>(ask);
      for (let more = 0; keep && more < 9 && next.next && next.posts.length < had.current && turn === latest.current; more++) {
        const page = await get<Page>(`${ask}&before=${encodeURIComponent(next.next)}`);
        next.posts.push(...page.posts.filter((p) => !next.posts.some((q) => q.id === p.id)));
        next.next = page.next;
      }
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
  const here = head.room?.event ?? null;
  const write = () => toWrite(here);
  // in a hackathon's own page: what people ask at this point; on the tab: the three most wanted
  const ready: [Topic, string][] = here ? starters(here) : [["Question", ""], ["Idea", ""], ["Travel", ""]];
  const narrowed = topic !== "" || by !== "";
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
  const choice = (key: string, title: string, on: boolean, icon: IconName | undefined, press: () => void) => (
    <Tap key={key} flat role="radio" label={title} state={{ checked: on }} onPress={() => (setSheet(false), !on && pick(press))} style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: on ? c.soft : undefined }}>
      {icon && <Icon name={icon} size={18} color={on ? c.accent : c.muted} />}
      <T v="label" style={{ flex: 1 }}>{title}</T>
      {on && <Icon name="check" size={18} color={c.accent} />}
    </Tap>
  );
  return (
        <>
          <FlatList
            ref={list}
            data={wall?.posts ?? []}
            keyExtractor={(p) => p.id}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ width: "100%", maxWidth: COLUMN + PAD * 2, alignSelf: "center", paddingTop: top + space.lg, paddingHorizontal: PAD, paddingBottom: foot, gap: space.md }}
            refreshControl={<RefreshControl refreshing={pulling} onRefresh={() => (setPulling(true), load(false).finally(() => setPulling(false)))} colors={[c.accent]} progressBackgroundColor={c.card} progressViewOffset={top} />}
            onEndReached={older}
            onEndReachedThreshold={0.6}
            ListHeaderComponent={
              <View style={{ gap: space.md, paddingBottom: space.xs }}>
                {!event && (
                  <View style={{ gap: 2 }}>
                    <T v="display" accessibilityRole="header">Community</T>
                    <T tone="muted">Ask, share and plan with students who go to hackathons.</T>
                  </View>
                )}
                {head.room && <RoomHead key={head.room.event.id} room={head.room} />}
                {(!event || here) && <View style={{ borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
                <Tap flat role="link" label="Write a post" onPress={write} style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md, borderRadius: radius.lg }}>
                  <Avatar name={me.ready ? me.name : "A student"} src={me.ready ? me.picture : null} size={38} />
                  <T tone="muted" style={{ flex: 1 }} numberOfLines={1}>{event ? "Ask or say something" : "What is on your mind?"}</T>
                  <View style={{ width: 38, height: 38, borderRadius: 19, alignItems: "center", justifyContent: "center", backgroundColor: c.ink }}><Icon name="plus" size={18} color={c.bg} /></View>
                </Tap>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.md }}>
                  {ready.map(([t, text]) => (
                    <Tap key={t + text} label={`Post: ${text || KINDS[t].verb}`} onPress={() => toWrite(here, t, text)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: c.soft }}>
                      <Icon name={KINDS[t].icon} size={15} color={c.accent} />
                      <T v="small">{text || KINDS[t].verb}</T>
                    </Tap>
                  ))}
                </ScrollView>
                </View>}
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
                {(narrowed || !!wall?.posts.length) && (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.xs }}>
                    <T v="title" accessibilityRole="header" style={{ flex: 1 }}>{topic ? KINDS[topic as Topic].many : event ? "Posts" : "Latest posts"}</T>
                    <Button small quiet icon="sliders" title="Filter" onPress={() => setSheet(true)} />
                  </View>
                )}
                {narrowed && (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                    {topic !== "" && <Chip title={KINDS[topic as Topic].many} remove onPress={() => pick(() => setTopic(""))} />}
                    {by !== "" && <Chip title="Best this month" remove onPress={() => pick(() => setBy(""))} />}
                  </View>
                )}
                {problem && wall && <T v="small" tone="urgent">{problem}</T>}
              </View>
            }
            ListEmptyComponent={
              problem ? <Quiet mood="offline" title="The community could not be loaded" text={problem} action="Try again" onPress={() => load()} />
              : !wall ? <Quiet mood="run" title="Getting the posts" />
              : <Quiet mood="chat" title={topic ? "Nothing here yet" : event ? "Start the talk" : "Be the first to post"} text={topic ? "Nobody has posted this yet." : event ? "Tap a ready question above. Everyone who opens this hackathon sees it." : "Ask anything about hackathons. Someone here has been to one."} action={topic ? "Show everything" : "Write a post"} onPress={topic ? () => pick(() => setTopic("")) : write} />
            }
            ListFooterComponent={wall?.next ? <Button quiet title={adding ? "Loading" : "Show older posts"} onPress={older} /> : <View />}
            renderItem={({ item }) => <PostCard post={item} changed={() => load()} room={event} />}
          />
          <Sheet open={sheet} onClose={() => setSheet(false)} onBack={() => setSheet(false)} label="Close" tall={680} head={<T v="headline" accessibilityRole="header" style={{ padding: space.xl, paddingBottom: space.md }}>What do you want to see?</T>}>
            <ScrollView contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.md }}>
              {choice("new", "Newest first", !by, "calendar", () => setBy(""))}
              {choice("top", "Best this month", by === "top", "star", () => setBy("top"))}
              <View style={{ height: 1, margin: space.md, backgroundColor: c.line }} />
              {choice("all", "Every kind of post", !topic, "layers", () => setTopic(""))}
              {TOPICS.map((t) => choice(t, KINDS[t].many, topic === t, KINDS[t].icon, () => setTopic(t)))}
            </ScrollView>
          </Sheet>
        </>
  );
}
