/** Up, down and comments under one hackathon. Everyone may read them; saying something needs an account. */
import { router } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import type { Talk as Said } from "../../../src/shapes.ts";
import { Crew } from "./crew";
import { Avatar, Field } from "./form";
import { say, sorry } from "./snack";
import { inside, useTeams } from "./teams";
import { Button, Icon, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { get } from "@/api";
import { useTally } from "@/data";
import { Pop } from "@/motion";
import { stamp } from "@web/chat.ts";
import { tick } from "@/touch";
import { radius, space, useColors } from "@/theme";

export function useTalk(event: string) {
  const { me, act, inside, known: read, reload } = useAccount();
  const { count } = useTally();
  const [said, setSaid] = useState<Said | null>(null);
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => get<Said>(`talk/${encodeURIComponent(event)}`).then((next) => (setSaid(next), setFailed(false)), () => setFailed(true)), [event]);
  useEffect(() => {
    load();
  }, [load, me?.id, me?.ready]);
  /** True when signed in; otherwise off to the way in. */
  const known = () => {
    if (me) return true;
    // signed in on this phone, but the account could not be read yet
    if (inside && !read) return sorry("No connection. Try again in a moment."), reload(), false;
    say("Sign in first. It takes two taps.");
    router.push("/signin");
    return false;
  };
  const doing = async (form: Record<string, unknown>, quietly = false) => {
    const a = await act({ event, ...form }, quietly);
    await load();
    count();
    return !!a?.fine;
  };
  const vote = (v: 1 | -1) => {
    if (!said || !known()) return;
    const next = said.mine === v ? 0 : v;
    // shown at once; the server's own count follows
    setSaid({ ...said, up: said.up + Number(next === 1) - Number(said.mine === 1), down: said.down + Number(next === -1) - Number(said.mine === -1), mine: next });
    doing({ do: "vote", v: next }, true);
  };
  return { said, failed, load, vote, doing, known };
}
type Hook = ReturnType<typeof useTalk>;

/** Up, down, and the way to the comments at the end of the page. */
export function Votes({ talk: { said, vote }, onComments }: { talk: Hook; onComments: () => void }) {
  const c = useColors();
  const n = said?.comments.length ?? 0;
  const side = (v: 1 | -1, n: number, label: string) => {
    const on = said?.mine === v;
    const ink = on ? (v === 1 ? c.good : c.urgent) : c.ink;
    return (
      <Tap onPress={() => (tick(), vote(v))} label={`${label}, ${n}`} state={{ selected: on }} style={{ flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.full, backgroundColor: on ? c.raised : "transparent" }}>
        <Pop when={on}>
          <View style={v === -1 && { transform: [{ rotate: "180deg" }] }}><Icon name="up" color={ink} /></View>
        </Pop>
        <T v="label" style={{ color: ink, fontVariant: ["tabular-nums"] }}>{n ? `${label} ${n}` : label}</T>
      </Tap>
    );
  };
  return (
    <View style={{ flexDirection: "row", padding: 4, borderRadius: radius.full, backgroundColor: c.card }}>
      {side(1, said?.up ?? 0, "Worth it")}
      <View style={{ width: 1, marginVertical: 12, backgroundColor: c.line }} />
      {side(-1, said?.down ?? 0, "Skip it")}
      <View style={{ width: 1, marginVertical: 12, backgroundColor: c.line }} />
      <Tap onPress={onComments} label={n ? `Go to comments, ${n}` : "Go to comments"} style={{ flex: 1, minHeight: 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, borderRadius: radius.full }}>
        <Icon name="chat" />
        <T v="label" numberOfLines={1} style={{ fontVariant: ["tabular-nums"] }}>{n || "Comment"}</T>
      </Tap>
    </View>
  );
}

const FIRST = 5;
export function Comments({ talk: { said, failed, load, doing, known } }: { talk: Hook }) {
  const c = useColors();
  const { me } = useAccount();
  const seen = useIsFocused();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const [open, setOpen] = useState("");
  const post = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    // what was typed stays until it is really up
    if (await doing({ do: "comment", text })) setText("");
    setBusy(false);
  };
  const list = said?.comments ?? [];
  return (
    <View style={{ gap: space.lg }}>
      {me ? (
        <View style={{ gap: space.md }}>
          <Field label="Add a comment" value={text} onChangeText={setText} multiline maxLength={500} placeholder="Been before? Know the organisers? Tell the others." note={`${me.ready ? "Your name is shown to people with a profile." : "You are shown as “A student”. With a profile, your name is shown instead."} Be kind, and leave out phone numbers, emails and links.`} />
          {text.trim() !== "" && <Button title={busy ? "Posting" : "Post"} onPress={post} />}
        </View>
      ) : (
        <Button quiet icon="chat" title="Sign in to comment" onPress={known} />
      )}
      {!said && failed && <Button quiet title="Comments could not be loaded. Try again" onPress={load} />}
      {said && !list.length && (
        <View style={{ alignItems: "center", gap: space.sm, paddingVertical: space.md }}>
          <Crew mood="chat" size={124} paused={!seen} />
          <T tone="muted">No comments yet. Ask the first question.</T>
        </View>
      )}
      {list.slice(0, all ? undefined : FIRST).map((m) => (
        <View key={m.id} style={{ flexDirection: "row", gap: space.md }}>
          <Avatar name={m.name} src={m.picture} size={38} />
          <View style={{ flex: 1, gap: 4 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
              <T v="label" numberOfLines={1} style={{ flexShrink: 1 }}>{m.mine ? "You" : m.name}</T>
              <T v="tiny" tone="muted">{stamp(m.at)}</T>
            </View>
            <T selectable>{m.text}</T>
            {me && (open === m.id ? (
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Button quiet title={m.mine ? "Yes, delete it" : "Yes, report it"} style={{ minHeight: 44 }} onPress={() => (setOpen(""), doing({ do: m.mine ? "uncomment" : "flag", id: m.id }))} />
                <Button quiet title="Cancel" style={{ minHeight: 44 }} onPress={() => setOpen("")} />
              </View>
            ) : (
              <Tap onPress={() => setOpen(m.id)} label={m.mine ? "Delete this comment" : `Report this comment by ${m.name}`} style={{ alignSelf: "flex-start", minHeight: 44, justifyContent: "center", paddingRight: space.lg, borderRadius: radius.sm }}>
                <T v="small" tone="muted">{m.mine ? "Delete" : "Report"}</T>
              </Tap>
            ))}
          </View>
        </View>
      ))}
      {!all && list.length > FIRST && <Button quiet title={`Show all ${list.length}`} onPress={() => setAll(true)} />}
    </View>
  );
}

/** The way into this hackathon's room in the community. */
export function RoomLink({ id }: { id: string }) {
  const c = useColors();
  return (
    <Tap role="link" onPress={() => router.push({ pathname: "/room", params: { event: id } })} label="Discussion. See who is going, ask, plan travel, share ideas" style={{ minHeight: 60, flexDirection: "row", gap: space.md, alignItems: "center", paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: c.card, boxShadow: c.low }}>
      <Icon name="community" color={c.ink} />
      <View style={{ flex: 1 }}>
        <T v="label">Discussion</T>
        <T v="small" tone="muted" numberOfLines={1}>Ask, plan travel, see who is going</T>
      </View>
      <Icon name="arrow" size={18} color={c.muted} />
    </Tap>
  );
}

/** The way to a team for this hackathon, and how many are already looking. */
export function TeamUp({ id }: { id: string }) {
  const c = useColors();
  const { me } = useAccount();
  const { found } = useTeams(id);
  const own = found?.teams.find(inside);
  const open = found?.teams.filter((t) => t.live && t.open && t.spots > 0 && !inside(t)).length ?? 0;
  const some = (n: number, one: string) => n > 0 && `${n} ${one}${n === 1 ? "" : "s"}`;
  const there = [some(found?.wanting ?? 0, "student"), some(open, "team")].filter(Boolean);
  const text = own ? own.building : there.length ? `${there.join(" and ")} looking` : me?.lookingFor.includes(id) ? "You are on the list" : "Meet others who want this one";
  return (
    <Tap role="link" onPress={() => router.push({ pathname: "/looking", params: { event: id, tab: own ? "teams" : "" } })} label={`${own ? "Your team" : "Find a team"}. ${text}`} style={{ minHeight: 60, flexDirection: "row", gap: space.md, alignItems: "center", paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: c.card, boxShadow: c.low }}>
      <Icon name="team" color={c.ink} />
      <View style={{ flex: 1 }}>
        <T v="label">{own ? "Your team" : "Find a team"}</T>
        <T v="small" tone="muted" numberOfLines={1}>{text}</T>
      </View>
      <Icon name="arrow" size={18} color={c.muted} />
    </Tap>
  );
}
