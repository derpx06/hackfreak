/** One thing somebody wrote in the community: a post in the list, on its own page, or a reply under it. */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Linking, View } from "react-native";
import type { Post, Topic } from "../../../src/shapes.ts";
import { KINDS, Rated, toRoom } from "./rooms";
import { toPerson } from "./find-people";
import { Avatar } from "./form";
import { Button, Icon, IconButton, T, Tag, Tap } from "./ui";
import { useAccount } from "@/account";
import { Pop } from "@/motion";
import { stamp } from "@web/chat.ts";
import { tick } from "@/touch";
import { radius, space, useColors } from "@/theme";

/** `kind`: how much of it to show. `room`: the hackathon whose room this is, which then need not be named. `changed` is called once it is deleted, reported, picked as the best answer or its writer blocked. `asked`: the question is yours, so you pick. */
export function PostCard({ post: p, kind = "list", room = "", asked, best, changed }: { post: Post; kind?: "list" | "page" | "reply"; room?: string; asked?: boolean; best?: boolean; changed: () => void }) {
  const c = useColors();
  const { act, reload } = useAccount();
  const [like, setLike] = useState({ on: p.liked, n: p.likes });
  const [more, setMore] = useState(false);
  useEffect(() => setLike({ on: p.liked, n: p.likes }), [p.liked, p.likes]);
  const reply = kind === "reply";
  const about = KINDS[p.topic as Topic] ?? KINDS.Question;
  // a heart will do under a reply; a post says what agreeing with it means
  const [mark, word] = reply ? (["heart", "Like"] as const) : [about.mark, about.like];
  const press = async () => {
    const was = like;
    const on = !was.on;
    tick();
    setLike({ on, n: was.n + (on ? 1 : -1) }); // shown at once, and taken back if it did not arrive
    if (!(await act({ do: "like", id: p.id, on }, true))?.fine) setLike(was);
  };
  const end = async (what: string) => {
    setMore(false);
    if (!(await act({ do: what, id: p.id }))?.fine) return;
    if (what === "blockauthor") await reload();
    changed();
  };
  const face = (
    <>
      <Avatar name={p.name} src={p.picture} size={reply ? 34 : 42} />
      <View style={{ flex: 1, gap: 1 }}>
        <T v="label" numberOfLines={1}>{p.mine ? "You" : p.name}</T>
        <T v="small" tone="muted" numberOfLines={1}>{[stamp(p.at), !reply && p.from].filter(Boolean).join(" · ")}</T>
      </View>
    </>
  );
  const row = { flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44 } as const;
  const toPost = () => router.push({ pathname: "/post/[id]", params: { id: p.id } });
  const foot = { minHeight: 44, flexDirection: "row", alignItems: "center", gap: 7, paddingHorizontal: space.md, borderRadius: radius.full } as const;
  return (
    <View style={{ gap: space.sm, padding: space.lg, paddingBottom: space.sm, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
      {p.event && p.event.id !== room && (
        <Tap flat role="link" label={`Talk about ${p.event.title}`} onPress={() => toRoom(p.event!.id)} style={{ minHeight: 44, marginTop: -space.sm, flexDirection: "row", alignItems: "center", gap: space.sm, borderBottomWidth: 1, borderColor: c.line }}>
          <Icon name="ticket" size={16} color={c.accent} />
          <T v="small" tone="accent" style={{ flex: 1 }} numberOfLines={1}>{p.event.title}</T>
          <Icon name="arrow" size={14} color={c.accent} />
        </Tap>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        {p.user ? <Tap flat role="link" label={`${p.name}'s profile`} onPress={() => toPerson(p.user!)} style={row}>{face}</Tap> : <View style={row}>{face}</View>}
        {best ? <Tag icon="check" title="Best answer" tone="good" /> : !reply && (p.best ? <Tag icon="check" title="Answered" tone="good" /> : <Tag icon={about.icon} title={p.topic} />)}
      </View>
      {kind === "list"
        ? <Tap flat role="link" label={`Read the post: ${p.text.slice(0, 80)}`} onPress={toPost} style={{ minHeight: 44, justifyContent: "center", paddingVertical: space.xs }}><T numberOfLines={7}>{p.text}</T></Tap>
        : <T selectable style={!reply && { fontSize: 16, lineHeight: 25 }}>{p.text}</T>}
      {p.scores && <View style={{ padding: space.md, borderRadius: radius.md, backgroundColor: c.raised }}><Rated scores={p.scores} /></View>}
      {p.tech.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>{p.topic === "Idea" && <T v="small" tone="muted">Looking for</T>}{p.tech.map((t) => <Tag key={t} title={t} />)}</View>}
      {p.link && (
        <Tap role="link" label={`See it on ${new URL(p.link).hostname}`} onPress={() => Linking.openURL(p.link!)} style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: c.soft }}>
          <Icon name="link" size={16} color={c.accent} />
          <T v="small" tone="accent" style={{ flex: 1 }} numberOfLines={1}>{p.link.replace(/^https:\/\/(www\.)?|\/$/g, "")}</T>
        </Tap>
      )}
      {more ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingVertical: space.sm }}>
          {p.mine ? <Button small danger title="Delete" onPress={() => end("unpost")} /> : (
            <>
              <Button small quiet icon="flag" title="Report" onPress={() => end("flagpost")} />
              <Button small quiet title="Block this person" onPress={() => end("blockauthor")} />
            </>
          )}
          <Button small quiet title="Cancel" onPress={() => setMore(false)} />
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", marginHorizontal: -space.sm }}>
          <Tap onPress={press} label={`${like.on ? `Take back: ${word}` : word}, ${like.n}`} state={{ selected: like.on }} style={foot}>
            <Pop when={like.on}><Icon name={mark} size={18} color={like.on ? c.accent : c.muted} fill={like.on && mark === "heart" ? c.accent : "none"} /></Pop>
            <T v="small" tone={like.on ? "accent" : "muted"} style={{ fontVariant: ["tabular-nums"] }}>{word}{like.n > 0 && ` · ${like.n}`}</T>
          </Tap>
          {kind === "list" && (
            <Tap role="link" onPress={toPost} label={`Reply, ${p.replies} so far`} style={foot}>
              <Icon name="chat" size={18} color={c.muted} />
              <T v="small" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{p.replies || "Reply"}</T>
            </Tap>
          )}
          {asked && !p.mine && (
            <Tap onPress={() => end("best")} label={best ? "No longer the best answer" : "Mark as the best answer"} state={{ selected: !!best }} style={foot}>
              <Icon name="check" size={18} color={best ? c.good : c.muted} />
              <T v="small" tone={best ? "good" : "muted"}>{best ? "This helped" : "Did this help?"}</T>
            </Tap>
          )}
          <View style={{ flex: 1 }} />
          <IconButton name="more" label={p.mine ? "Delete this post" : "Report or block"} color={c.muted} size={44} onPress={() => setMore(true)} />
        </View>
      )}
    </View>
  );
}
