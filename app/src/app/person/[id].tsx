/** One person: what they do, where to look them up, and the way to reach them. */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Linking, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { brief, GitHub } from "../../../../src/shapes.ts";
import { useAccount } from "@/account";
import { get, Refused, words } from "@/api";
import { Aurora } from "@/components/aurora";
import { open } from "@/components/event-card";
import { Avatar, Field } from "@/components/form";
import { Quiet } from "@/components/quiet";
import { Safety } from "@/components/safety";
import { SignIn } from "@/components/sign-in";
import { Button, Icon, T, Tag, Tap } from "@/components/ui";
import { useData } from "@/data";
import { Enter, shuffle } from "@/motion";
import { radius, space, useColors } from "@/theme";

type Profile = ReturnType<typeof brief> & { about: string | null; linkedin: string | null; github: GitHub | null; contact: string | null; self: boolean; lookingFor: string[]; chat: boolean; hello: "asked" | "asks" | null; note: string };

export default function Person() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me, act, reload } = useAccount();
  const { events } = useData();
  const [p, setP] = useState<Profile | null>(null);
  const [problem, setProblem] = useState<{ gone: boolean; text: string } | null>(null);
  const [note, setNote] = useState("");
  const [writing, setWriting] = useState(false);

  const load = useCallback(async () => {
    try {
      setP(await get<Profile>(`people/${encodeURIComponent(id)}`));
      setProblem(null);
    } catch (e) {
      setProblem({ gone: e instanceof Refused && e.status === 404, text: words(e) });
    }
  }, [id]);
  useEffect(() => {
    if (me) load();
  }, [me, load]);

  if (!me) return <ScrollView><SignIn /></ScrollView>;
  if (problem && !p) return problem.gone ? <Quiet mood="lost" title="This profile is not available" text="They may have stopped looking for a team, or closed their account." action="See who is looking" onPress={() => router.dismissTo("/people")} /> : <Quiet mood="lost" title="This profile could not be loaded" text={problem.text} action="Try again" onPress={load} />;
  if (!p) return <Quiet mood="run" title="Opening their profile" />;

  const reach = async (form: Record<string, unknown>) => {
    const a = await act({ user: p.id, ...form });
    shuffle();
    setWriting(false);
    await Promise.all([load(), reload()]);
    return a;
  };
  const chat = () => router.push({ pathname: "/chat/[id]", params: { id: p.id } });
  const wants = p.lookingFor.flatMap((x) => events.find((e) => e.id === x) ?? []);
  const panel = { padding: space.lg, gap: space.md, borderRadius: radius.lg, backgroundColor: c.card };
  const first = p.name.split(" ")[0];

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: "" }} />
      <Aurora art={p.picture} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 720, alignSelf: "center", padding: space.lg, paddingBottom: inset.bottom + space.xxl, gap: space.xl }}>
        <Enter style={{ alignItems: "center", gap: space.md }}>
          <Avatar name={p.name} src={p.picture} size={104} />
          <View style={{ alignItems: "center", gap: 2 }}>
            <T v="display" style={{ textAlign: "center" }} accessibilityRole="header">{p.name}</T>
            {(p.college || p.city) && <T tone="muted" style={{ textAlign: "center" }}>{[p.college, p.city].filter(Boolean).join(", ")}</T>}
          </View>
          {p.roles.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm }}>{p.roles.map((r) => <Tag key={r} title={r} tone="accent" />)}</View>}
        </Enter>

        <Enter order={1} style={{ gap: space.sm }}>
          {p.self ? <Button title="Edit your profile" onPress={() => router.push("/profile")} />
          : p.chat ? <Button icon="chat" title={`Message ${first}`} onPress={chat} />
          : p.hello === "asked" ? (
            <View style={panel}>
              <T v="label">You said hi. You can chat once {first} accepts.</T>
              <Button quiet title="Withdraw" onPress={() => reach({ do: "unhi" })} />
            </View>
          ) : p.hello === "asks" ? (
            <View style={panel}>
              <T v="label">{first} said hi{p.note ? ":" : "."}</T>
              {p.note !== "" && <T>{p.note}</T>}
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Button quiet title="Decline" style={{ flex: 1 }} onPress={() => reach({ do: "no" })} />
                <Button title="Accept" style={{ flex: 1 }} onPress={() => reach({ do: "yes" }).then((a) => a?.fine && chat())} />
              </View>
            </View>
          ) : writing ? (
            <View style={panel}>
              <Field label={`A line for ${first} (optional)`} value={note} onChangeText={setNote} maxLength={300} multiline autoFocus placeholder="What you are building, or what you want to build together" note="Links, emails and phone numbers are best kept for the chat." />
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Button quiet title="Cancel" style={{ flex: 1 }} onPress={() => (shuffle(), setWriting(false))} />
                <Button title="Send" style={{ flex: 1 }} onPress={() => reach({ do: "hi", note })} />
              </View>
            </View>
          ) : <Button icon="chat" title={`Say hi to ${first}`} onPress={() => (shuffle(), setWriting(true))} />}
          {(p.linkedin || p.github || p.contact) && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {p.linkedin && <Button quiet icon="linkedin" title="LinkedIn" style={{ flexGrow: 1 }} onPress={() => Linking.openURL(p.linkedin!)} />}
              {p.github && <Button quiet icon="globe" title="GitHub" style={{ flexGrow: 1 }} onPress={() => Linking.openURL(`https://github.com/${p.github!.login}`)} />}
              {p.contact && <Button quiet icon="person" title="Contact link" style={{ flexGrow: 1 }} onPress={() => Linking.openURL(p.contact!)} />}
            </View>
          )}
        </Enter>

        {(p.about || p.skills.length > 0) && (
          <Enter order={2} style={panel}>
            <T v="title" accessibilityRole="header">About</T>
            {p.about && <T selectable>{p.about}</T>}
            {p.skills.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{p.skills.map((s) => <Tag key={s} title={s} />)}</View>}
          </Enter>
        )}

        {wants.length > 0 && (
          <View style={panel}>
            <T v="title" accessibilityRole="header">Wants a team for</T>
            {wants.map((e) => (
              <Tap key={e.id} flat role="link" onPress={() => open(e.id)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.md }}>
                <Icon name="ticket" size={18} color={c.accent} />
                <T v="label" style={{ flex: 1 }} numberOfLines={2}>{e.title}</T>
              </Tap>
            ))}
          </View>
        )}

        {!!p.github?.repos.length && (
          <View style={panel}>
            <T v="title" accessibilityRole="header">On GitHub</T>
            {p.github.repos.map((r) => (
              <Tap key={r.url} flat role="link" onPress={() => Linking.openURL(r.url)} style={{ paddingVertical: space.sm, gap: 2 }}>
                <T v="label">{r.name}</T>
                <T v="small" tone="muted" numberOfLines={2}>{[r.description, r.language, r.stars ? `${r.stars} stars` : null].filter(Boolean).join(" · ")}</T>
              </Tap>
            ))}
          </View>
        )}

        {!p.self && <Safety id={p.id} name={first!} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
