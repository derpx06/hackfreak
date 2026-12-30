/** Students looking for a team, the teams, and the chats with them. */
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "@/account";
import { get, words } from "@/api";
import { Aurora } from "@/components/aurora";
import { PAD, PAGE, useFoot } from "@/components/event-list";
import { FindPeople, from, toPerson, type Brief } from "@/components/find-people";
import { Avatar } from "@/components/form";
import { Behind } from "@/components/glass";
import { Quiet } from "@/components/quiet";
import { SignIn } from "@/components/sign-in";
import { TeamList } from "@/components/teams";
import { FirstTime } from "@/components/first-time";
import { Button, Segments, T, Tap } from "@/components/ui";
import { stamp } from "@web/chat.ts";
import { radius, space, useColors } from "@/theme";

type Inbox = {
  requests: (Brief & { team: string; event: string; eventTitle: string; note: string })[];
  hellos: (Brief & { note: string; at: string })[];
  invites: (Brief & { team: string; event: string; eventTitle: string; building: string; note: string })[];
  chats: (Brief & { unread: number; last: { text: string; at: string; mine: boolean } | null })[];
};


function Messages() {
  const c = useColors();
  const foot = useFoot();
  const { act, reload } = useAccount();
  const [box, setBox] = useState<Inbox | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    try {
      setBox(await get<Inbox>("inbox"));
      setProblem(null);
    } catch (e) {
      setProblem(words(e));
    }
  }, []);
  useFocusEffect(useCallback(() => {
    load();
    // ponytail: asks again every 15 seconds while this is open; push messages when there are enough people to need them
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [load]));
  const answer = async (form: Record<string, unknown>, then?: () => void) => {
    const a = await act(form);
    await Promise.all([load(), reload()]);
    if (a?.fine) then?.();
  };

  if (!box) return problem ? <Quiet mood="offline" title="Messages could not be loaded" text={problem} action="Try again" onPress={load} /> : <Quiet mood="run" title="Opening your messages" />;
  const waiting = box.invites.length + box.requests.length + box.hellos.length;
  const ask = { padding: space.lg, gap: space.md, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low };
  const who = (p: Brief, line: string) => (
    <Tap flat role="link" onPress={() => toPerson(p.id)} label={`${p.name}. ${line}`} style={{ flexDirection: "row", gap: space.md, alignItems: "center", borderRadius: radius.md }}>
      <Avatar name={p.name} src={p.picture} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="title" numberOfLines={1}>{p.name}</T>
        <T v="small" tone="muted" numberOfLines={2}>{line}</T>
      </View>
    </Tap>
  );
  return (
    <ScrollView
      refreshControl={<RefreshControl refreshing={busy} onRefresh={() => (setBusy(true), load().finally(() => setBusy(false)))} colors={[c.accent]} progressBackgroundColor={c.card} />}
      contentContainerStyle={{ width: "100%", maxWidth: PAGE, alignSelf: "center", paddingHorizontal: PAD, paddingBottom: foot }}
    >
      <View style={{ maxWidth: 720, gap: space.md }}>
      {waiting > 0 && <T v="label" tone="muted" accessibilityRole="header">Waiting for your answer</T>}
      {box.invites.map((t) => (
        <View key={t.team} style={ask}>
          {who(t, `wants you on their team for ${t.eventTitle}`)}
          <T v="small">{t.note || t.building}</T>
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button quiet title="No thanks" style={{ flex: 1 }} onPress={() => answer({ do: "refuse", team: t.team })} />
            <Button title="Join" style={{ flex: 1 }} onPress={() => answer({ do: "join", team: t.team })} />
          </View>
        </View>
      ))}
      {box.requests.map((r) => (
        <View key={`${r.team}${r.id}`} style={ask}>
          {who(r, `wants to join your team for ${r.eventTitle}`)}
          {r.note !== "" && <T>{r.note}</T>}
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button quiet title="Decline" style={{ flex: 1 }} onPress={() => answer({ do: "decline", team: r.team, user: r.id })} />
            <Button title="Accept" style={{ flex: 1 }} onPress={() => answer({ do: "accept", team: r.team, user: r.id })} />
          </View>
        </View>
      ))}
      {box.hellos.map((h) => (
        <View key={h.id} style={ask}>
          {who(h, from(h) || "wants to say hi")}
          {h.note !== "" && <T>{h.note}</T>}
          <View style={{ flexDirection: "row", gap: space.sm }}>
            <Button quiet title="Decline" style={{ flex: 1 }} onPress={() => answer({ do: "no", user: h.id })} />
            <Button title="Accept" style={{ flex: 1 }} onPress={() => answer({ do: "yes", user: h.id }, () => router.push({ pathname: "/chat/[id]", params: { id: h.id } }))} />
          </View>
        </View>
      ))}
      {waiting > 0 && box.chats.length > 0 && <T v="label" tone="muted" accessibilityRole="header" style={{ paddingTop: space.md }}>Chats</T>}
      {box.chats.map((p) => (
        <Tap key={p.id} flat role="link" onPress={() => router.push({ pathname: "/chat/[id]", params: { id: p.id } })} label={`Chat with ${p.name}${p.unread ? `, ${p.unread} unread` : ""}`} style={{ flexDirection: "row", gap: space.md, alignItems: "center", padding: space.md, borderRadius: radius.lg, backgroundColor: c.card }}>
          <Avatar name={p.name} src={p.picture} size={52} />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
              <T v="title" numberOfLines={1} style={{ flex: 1 }}>{p.name}</T>
              {p.last && <T v="tiny" tone={p.unread ? "accent" : "muted"}>{stamp(p.last.at)}</T>}
            </View>
            <T v={p.unread ? "label" : "small"} tone={p.unread ? "ink" : "muted"} numberOfLines={1}>{p.last ? `${p.last.mine ? "You: " : ""}${p.last.text.replace(/\s+/g, " ")}` : "You are connected. Say hello."}</T>
          </View>
          {p.unread > 0 && <View style={{ minWidth: 24, height: 24, paddingHorizontal: 7, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: c.accent }}><T v="tiny" tone="accentInk">{p.unread}</T></View>}
        </Tap>
      ))}
      </View>
      {!box.requests.length && !box.invites.length && !box.hellos.length && !box.chats.length && <Quiet mood="chat" title="No messages yet" text="Say hi to someone. Once they accept, your chat is here." action="Find people" onPress={() => router.setParams({ tab: "" })} />}
    </ScrollView>
  );
}

export default function People() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { tab = "" } = useLocalSearchParams<{ tab?: string }>();
  const { me, known, failed, inbox } = useAccount();
  const talk = tab === "messages";

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Behind of="people">
        <Aurora />
        {!me ? (
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingTop: inset.top, paddingBottom: 110 }}>
            {!known && !failed ? <Quiet mood="run" title="One moment" /> : <SignIn />}
          </ScrollView>
        ) : (
          <>
            <View style={{ paddingTop: inset.top + space.lg, paddingBottom: space.md, paddingHorizontal: PAD, width: "100%", maxWidth: PAGE, alignSelf: "center", gap: space.md }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <T v="display" style={{ flex: 1 }} accessibilityRole="header">{talk ? "Messages" : tab === "teams" ? "Teams" : "Find teammates"}</T>
                <Tap onPress={() => router.push("/profile")} label="Your profile" style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.full }}>
                  <Avatar name={me.name} src={me.picture} size={40} />
                </Tap>
              </View>
              {me.ready && (
                <Segments at={tab} onPick={(key) => router.setParams({ tab: key })} of={[["", "Find people"], ["teams", "Teams"], ["messages", inbox ? `Messages (${inbox})` : "Messages"]]} />
              )}
            </View>
            {!me.ready ? (
              <FirstTime />
            ) : talk ? <Messages /> : tab === "teams" ? <TeamList /> : <FindPeople />}
          </>
        )}
      </Behind>
    </View>
  );
}
