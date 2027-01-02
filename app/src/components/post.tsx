/** One thing somebody wrote in the community: a post in the list, on its own page, or a reply under it. */
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { bare } from "../../../src/markup.ts";
import type { Post } from "../../../src/shapes.ts";
import { toPerson } from "./find-people";
import { Avatar } from "./form";
import { Rich } from "./rich";
import { Button, Icon, IconButton, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { Pop } from "@/motion";
import { ago } from "@web/chat.ts";
import { tick } from "@/touch";
import { radius, space, useColors } from "@/theme";

/** A plain row: the page around it draws the surface. `kind`: how much of it to show. `changed` is called once it is deleted, reported or its writer blocked. */
export function PostCard({ post: p, kind = "list", changed }: { post: Post; kind?: "list" | "page" | "reply"; changed: () => void }) {
  const c = useColors();
  const { act, reload } = useAccount();
  const [like, setLike] = useState({ on: p.liked, n: p.likes });
  const [more, setMore] = useState(false);
  useEffect(() => setLike({ on: p.liked, n: p.likes }), [p.liked, p.likes]);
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
    if (kind !== "reply") await reload(); // a word about a reply to it goes with it
    changed();
  };
  const toPost = () => router.push({ pathname: "/post/[id]", params: { id: p.id } });
  const own = p.user ? () => toPerson(p.user!) : null;
  const tool = { minWidth: 48, minHeight: 44, flexDirection: "row", alignItems: "center", gap: 6, paddingRight: space.lg, borderRadius: radius.full } as const;
  const face = <Avatar name={p.name} src={p.picture} size={40} />;
  return (
    <View style={{ flexDirection: "row", gap: space.md, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: 2 }}>
      {own ? <Tap onPress={own} role="link" label={`${p.name}'s profile`} style={{ width: 40, height: 44, borderRadius: 20 }}>{face}</Tap> : face}
      <View style={{ flex: 1 }}>
        <View style={{ minHeight: 24, flexDirection: "row", alignItems: "center", gap: 6 }}>
          <T v="label" numberOfLines={1} style={{ flexShrink: 1 }}>{p.mine ? "You" : p.name}</T>
          <T v="small" tone="muted">{ago(p.at)}</T>
        </View>
        {kind === "list"
          ? <Tap flat role="link" label={`Read the post: ${bare(p.text).slice(0, 80)}`} onPress={toPost} style={{ paddingBottom: 2 }}><Rich text={p.text} lines={8} /></Tap>
          : <Rich text={p.text} {...(kind === "page" && { style: { fontSize: 16, lineHeight: 25 } })} />}
        {p.event && (
          <Tap role="link" label={`See ${p.event.title}`} onPress={() => router.push({ pathname: "/event/[id]", params: { id: p.event!.id } })} style={{ alignSelf: "flex-start", maxWidth: "100%", minHeight: 44, justifyContent: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: c.raised }}>
              <Icon name="ticket" size={14} color={c.muted} />
              <T v="small" style={{ flexShrink: 1 }} numberOfLines={1}>{p.event.title}</T>
            </View>
          </Tap>
        )}
        {more ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingVertical: space.sm }}>
            {p.mine ? <Button small danger title="Delete" onPress={() => end("unpost")} /> : (
              <>
                <Button small quiet icon="flag" title="Report" onPress={() => end("flagpost")} />
                <Button small quiet title="Block" label="Block this person" onPress={() => end("blockauthor")} />
              </>
            )}
            <Button small quiet title="Cancel" onPress={() => setMore(false)} />
          </View>
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Tap onPress={press} label={`${like.on ? "Unlike" : "Like"}, ${like.n}`} state={{ selected: like.on }} style={tool}>
              <Pop when={like.on}><Icon name="heart" size={19} color={like.on ? c.urgentFill : c.muted} fill={like.on ? c.urgentFill : "none"} /></Pop>
              {like.n > 0 && <T v="small" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{like.n}</T>}
            </Tap>
            {kind === "list" && (
              <Tap role="link" onPress={toPost} label={`Reply, ${p.replies} so far`} style={tool}>
                <Icon name="chat" size={19} color={c.muted} />
                <T v="small" tone="muted" style={{ fontVariant: ["tabular-nums"] }}>{p.replies || "Reply"}</T>
              </Tap>
            )}
            <View style={{ flex: 1 }} />
            <IconButton name="more" label={p.mine ? "Delete this post" : "Report or block"} color={c.muted} size={44} style={{ marginRight: -space.md }} onPress={() => setMore(true)} />
          </View>
        )}
      </View>
    </View>
  );
}
