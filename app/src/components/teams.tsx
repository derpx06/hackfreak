/** Teams: who is on one, who wants to be, and every button on it. The rules are the server's. */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { KeyboardAvoidingView, RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { Card, Person } from "../../../src/shapes.ts";
import { open } from "./event-card";
import { PAD, PAGE, useFoot, useRoom } from "./event-list";
import { toPerson } from "./find-people";
import { Avatar, Field } from "./form";
import { Quiet } from "./quiet";
import { Button, IconButton, T, Tag, Tap } from "./ui";
import { useAccount } from "@/account";
import { get, words } from "@/api";
import { Enter } from "@/motion";
import { radius, space, useColors } from "@/theme";

export type Teams = { teams: Card[]; wanting: number; room: number };
export const inside = (t: Card) => t.you === "owner" || t.you === "member";

/** The teams for one hackathon, or all that are looking and all of your own. Read again whenever the page comes back. */
export function useTeams(event = "") {
  const { me } = useAccount();
  const [found, setFound] = useState<Teams | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setFound(await get<Teams>(`teams${event && `?event=${encodeURIComponent(event)}`}`));
      setProblem(null);
    } catch (e) {
      setProblem(words(e));
    }
    // who is asking decides what is shown
  }, [event, me?.id]);
  useFocusEffect(useCallback(() => void load(), [load]));
  return { found, problem, load };
}

export const startTeam = (event = "") => router.push({ pathname: "/start-team", params: { event } });

/** Asks once more before something that cannot be undone. */
function Sure({ title, yes, onPress }: { title: string; yes: string; onPress: () => void }) {
  const [asked, setAsked] = useState(false);
  return asked ? (
    <View style={{ flexDirection: "row", gap: space.sm, flexGrow: 1 }}>
      <Button quiet small title="Keep" style={{ flex: 1 }} onPress={() => setAsked(false)} />
      <Button danger small title={yes} style={{ flex: 1 }} onPress={() => (setAsked(false), onPress())} />
    </View>
  ) : <Button quiet small title={title} style={{ flexGrow: 1 }} onPress={() => setAsked(true)} />;
}

export function TeamCard({ t, named, taken, reload }: { t: Card; named?: boolean; taken?: boolean; reload: () => Promise<unknown> }) {
  const c = useColors();
  const { me, act, reload: account } = useAccount();
  // one line until it is touched, or somebody is waiting for an answer
  const [wide, setWide] = useState(t.requests.length > 0 || t.you === "invited");
  const [writing, setWriting] = useState(false);
  const [out, setOut] = useState(""); // the member about to be removed
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (what: string, more: Record<string, unknown> = {}) => {
    if (busy) return;
    setBusy(true);
    const a = await act({ do: what, team: t.id, ...more });
    if (a?.fine) setWriting(false);
    await Promise.all([reload(), account()]);
    setBusy(false);
  };
  const seats = !t.live ? "Closed" : t.spots < 1 ? "Full" : !t.open ? "Paused" : `${t.spots} ${t.spots === 1 ? "spot" : "spots"} open`;
  const line = [named && t.eventTitle, t.wanted.length > 0 && `Needs ${t.wanted.join(", ")}`, !t.you && t.spots > 0 && seats].filter(Boolean).join(". ");
  const joinable = t.live && t.open && t.spots > 0 && !taken && !t.you;
  // a name leads to a profile only where the server would open it
  const reachable = !!me?.ready && (inside(t) || t.you === "invited" || (t.live && t.open && t.spots > 0));
  const yours = t.you === "owner";

  const row = (p: Person, line: string, end?: React.ReactNode) => (
    <View key={p.id} style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <Tap flat role="link" onPress={() => reachable && toPerson(p.id)} label={`${p.name}. ${line}`} style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 44, borderRadius: radius.md }}>
        <Avatar name={p.name} src={p.picture} size={36} />
        <View style={{ flex: 1, gap: 1 }}>
          <T v="label" numberOfLines={1}>{p.id === me?.id ? "You" : p.name}</T>
          {line !== "" && <T v="small" tone="muted" numberOfLines={1}>{line}</T>}
        </View>
      </Tap>
      {end}
    </View>
  );
  const does = (p: Person) => p.roles.slice(0, 2).join(", ") || p.skills.slice(0, 3).join(", ") || p.college || "";
  const part = (title: string, rows: React.ReactNode) => (
    <View style={{ gap: space.sm, paddingTop: space.md, borderTopWidth: 1, borderColor: c.line }}>
      <T v="small" tone="muted">{title}</T>
      {rows}
    </View>
  );

  return (
    <View style={{ flex: 1, padding: space.md, gap: space.md, borderRadius: radius.md, backgroundColor: c.card, boxShadow: c.low }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Tap flat onPress={() => setWide(!wide)} label={`${t.building}. ${seats}. ${line}`} state={{ expanded: wide }} style={{ flex: 1, minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.md, borderRadius: radius.sm }}>
          {/* opened, everybody is named below */}
          {!wide && <View style={{ flexDirection: "row" }}>
            {(t.members.length ? t.members : t.owner ? [t.owner] : []).slice(0, 3).map((p, i) => <View key={p.id} style={{ marginLeft: i ? -14 : 0, borderRadius: radius.full, borderWidth: 2, borderColor: c.card }}><Avatar name={p.name} src={p.picture} size={34} /></View>)}
          </View>}
          <View style={{ flex: 1, gap: 1 }}>
            <T v="label" numberOfLines={wide ? undefined : 1}>{t.building}</T>
            <T v="small" tone="muted" numberOfLines={wide ? undefined : 1}>{line}</T>
          </View>
        </Tap>
        {joinable && !writing
          ? <Button small title="Ask to join" onPress={() => (!me ? router.push("/signin") : !me.ready ? router.push("/profile") : setWriting(true))} />
          : <Tag title={seats} tone={t.live && t.open && t.spots > 0 ? "good" : "muted"} />}
      </View>

      {wide && named && t.live && <Button quiet small icon="ticket" title="Open the hackathon" onPress={() => open(t.event)} />}
      {wide && (t.members.length > 0
        ? part("On the team", t.members.map((p) => row(p, p.id === t.owner?.id ? "Started the team" : does(p), p.id !== me?.id && (out === p.id ? (
            <>
              <Button quiet small title="Keep" onPress={() => setOut("")} />
              <Button danger small title="Remove" label={`Yes, remove ${p.name}`} onPress={() => (setOut(""), go("remove", { user: p.id }))} />
            </>
          ) : (
            <>
              <IconButton name="chat" label={`Message ${p.name}`} color={c.ink} bg={c.soft} size={44} onPress={() => router.push({ pathname: "/chat/[id]", params: { id: p.id } })} />
              {yours && <IconButton name="close" label={`Remove ${p.name}`} color={c.muted} size={44} onPress={() => setOut(p.id)} />}
            </>
          )))))
        : t.owner && part("Started by", row(t.owner, does(t.owner))))}

      {t.requests.length > 0 && part("Want to join", t.requests.map((p) => (
        <View key={p.id} style={{ gap: space.sm }}>
          {row(p, does(p))}
          {p.note !== "" && <T v="small">{p.note}</T>}
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button quiet title="Decline" style={{ flex: 1 }} onPress={() => go("decline", { user: p.id })} />
            {t.live && t.spots > 0 && <Button title="Accept" style={{ flex: 1 }} onPress={() => go("accept", { user: p.id })} />}
          </View>
        </View>
      )))}
      {wide && t.invited.length > 0 && part("Invited, no answer yet", t.invited.map((p) => row(p, does(p), <IconButton name="close" label={`Withdraw the invite to ${p.name}`} color={c.muted} size={44} onPress={() => go("uninvite", { user: p.id })} />)))}

      {t.you === "invited" && (
        <View style={{ gap: space.sm }}>
          <T v="label">You are invited to this team.</T>
          {t.invite !== "" && <T v="small">{t.invite}</T>}
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button quiet title="No thanks" style={{ flex: 1 }} onPress={() => go("refuse")} />
            <Button title="Join" style={{ flex: 1 }} onPress={() => go("join")} />
          </View>
        </View>
      )}
      {t.you === "asked" && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <T v="small" tone="muted" style={{ flex: 1 }}>You asked to join.</T>
          <Button quiet small title="Withdraw" onPress={() => go("cancel")} />
        </View>
      )}
      {t.you === "declined" && <T v="small" tone="muted">This team did not take you on.</T>}
      {wide && yours && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {t.live && t.spots > 0 && <Button small title="Find people" style={{ flexGrow: 1 }} onPress={() => router.push({ pathname: "/looking", params: { event: t.event } })} />}
          {t.live && <Button quiet small title={t.open ? "Pause" : "Reopen"} label={t.open ? "Pause requests" : "Take requests"} style={{ flexGrow: 1 }} onPress={() => go(t.open ? "close" : "open")} />}
          <Sure title="Delete" yes="Delete team" onPress={() => go("delete")} />
        </View>
      )}
      {wide && t.you === "member" && <Sure title="Leave team" yes="Leave" onPress={() => go("leave")} />}

      {joinable && (writing ? (
        <View style={{ gap: space.md }}>
          <Field label="Why you? (optional)" value={note} onChangeText={setNote} maxLength={300} multiline autoFocus placeholder="What you can do, and when you are free" />
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button quiet title="Cancel" style={{ flex: 1 }} onPress={() => setWriting(false)} />
            <Button title="Send" style={{ flex: 1 }} onPress={() => go("request", { note })} />
          </View>
        </View>
      ) : null)}
    </View>
  );
}

/** A page of teams: yours first, then those that look for people. */
export function TeamList({ event = "", top = 0, foot: gap, changed }: { event?: string; top?: number; foot?: number; changed?: () => Promise<unknown> }) {
  const inset = useSafeAreaInsets();
  const c = useColors();
  const foot = useFoot();
  const { inner, onLayout } = useRoom();
  const { found, problem, load } = useTeams(event);
  const [busy, setBusy] = useState(false);
  const mine = found?.teams.filter((t) => t.you && t.you !== "declined") ?? [];
  const others = found?.teams.filter((t) => !t.you) ?? [];
  // they cannot be asked again, so they do not stand among those that can
  const no = found?.teams.filter((t) => t.you === "declined" && t.live) ?? [];
  const on = new Set(mine.filter(inside).map((t) => t.event));
  const columns = inner >= 760 ? 2 : 1; // one line each, so there is room for many
  const group = (title: string, teams: Card[]) => teams.length > 0 && (
    <View style={{ gap: space.md }}>
      <T v="label" tone="muted" accessibilityRole="header">{title}</T>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md, alignItems: "flex-start" }}>
        {teams.map((t, i) => <Enter key={t.id} order={Math.min(i, 6)} style={{ width: (inner - space.md * (columns - 1)) / columns }}><TeamCard t={t} named={!event} taken={on.has(t.event)} reload={() => Promise.all([load(), changed?.()])} /></Enter>)}
      </View>
    </View>
  );
  return (
    // a hackathon's own page has a bar above it, which this cannot measure
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={event ? inset.top + 56 : 0} style={{ flex: 1 }}>
    <ScrollView
      onLayout={onLayout}
      keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={busy} onRefresh={() => (setBusy(true), load().finally(() => setBusy(false)))} colors={[c.accent]} progressBackgroundColor={c.card} />}
      contentContainerStyle={{ width: "100%", maxWidth: PAGE, alignSelf: "center", paddingTop: top, paddingHorizontal: PAD, paddingBottom: gap ?? foot, gap: space.lg }}
    >
      {!found ? (problem ? <Quiet mood="offline" title="Teams could not be loaded" text={problem} action="Try again" onPress={load} /> : <Quiet mood="find" title="Looking for teams" />)
      : !mine.length && !others.length && !no.length ? (
        event ? <Quiet mood="cheer" title="Be the first team here" text="Say what you want to build. People who want this hackathon can then ask to join." action="Start a team" onPress={() => startTeam(event)} />
        : <Quiet mood="cheer" title="Be the first to start a team" text="Pick a hackathon, say who you need, and people ask to join." action="Start a team" onPress={() => startTeam()} />
      ) : (
        <>
          {group(mine.length === 1 ? "Your team" : "Your teams", mine)}
          {!event && <Button small quiet icon="plus" title="Start a team" onPress={() => startTeam()} />}
          {group("Teams you can join", others)}
          {group("Did not take you on", no)}
        </>
      )}
    </ScrollView>
    </KeyboardAvoidingView>
  );
}
