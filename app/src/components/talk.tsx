/** Up, down and comments under one hackathon. Everyone may read them; saying something needs an account. */
import { router } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useCallback, useEffect, useState } from "react";
import { View } from "react-native";
import type { Talk as Said } from "../../../src/shapes.ts";
import { Crew } from "./crew";
import { Avatar, Field } from "./form";
import { say } from "./snack";
import { Button, Icon, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { get } from "@/api";
import { useTally } from "@/data";
import { Pop } from "@/motion";
import { stamp } from "@web/chat.ts";
import { tick } from "@/touch";
import { radius, space, useColors } from "@/theme";

export function useTalk(event: string) {
  const { me, act } = useAccount();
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

export function Votes({ talk: { said, vote } }: { talk: Hook }) {
  const c = useColors();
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
      {me?.ready ? (
        <View style={{ gap: space.md }}>
          <Field label="Add a comment" value={text} onChangeText={setText} multiline maxLength={500} placeholder="Been before? Know the organisers? Tell the others." note="Your name is shown. Be kind, and leave out phone numbers, emails and links." />
          {text.trim() !== "" && <Button title={busy ? "Posting" : "Post"} onPress={post} />}
        </View>
      ) : (
        <Button quiet icon="chat" title={me ? "Finish your profile to comment" : "Sign in to comment"} onPress={() => known() && router.push("/profile")} />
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

/** Put yourself on the list for this hackathon, and see who else is on it. */
export function TeamUp({ id, solo }: { id: string; solo: boolean }) {
  const c = useColors();
  const { me, act, reload } = useAccount();
  const on = !!me?.lookingFor.includes(id);
  if (solo) return null;
  const go = async () => {
    if (!me) return router.push("/signin");
    if (!me.ready) return router.push("/profile");
    await act({ do: on ? "unlook" : "look", event: id });
    await reload();
  };
  return (
    <View style={{ padding: space.lg, gap: space.md, borderRadius: radius.lg, backgroundColor: c.soft }}>
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
        <Icon name="team" color={c.accent} />
        <View style={{ flex: 1 }}>
          <T v="title">{on ? "You are on the list" : "Need a team for this one?"}</T>
          <T v="small" tone="muted">{on ? "Students who want this hackathon can find you." : "Meet students who want to go too."}</T>
        </View>
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <Button title="See who is looking" style={{ flexGrow: 1 }} onPress={() => (me && !me.ready ? router.push("/profile") : router.push({ pathname: "/looking", params: { event: id } }))} />
        <Button quiet title={on ? "Take me off" : "List me"} style={{ flexGrow: 1 }} onPress={go} />
      </View>
    </View>
  );
}
