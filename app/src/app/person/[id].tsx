/** One person: what they do, where to look them up, and the way to reach them. */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { KeyboardAvoidingView, Linking, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LINES, PAGES, type brief, type GitHub, type More } from "../../../../src/shapes.ts";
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
import { Enter } from "@/motion";
import { radius, space, useColors } from "@/theme";

type Profile = ReturnType<typeof brief> & More & { about: string | null; time: string | null; site: string | null; open: boolean; lacks?: string[]; linkedin: string | null; github: GitHub | null; contact: string | null; self: boolean; lookingFor: string[]; chat: boolean; hello: "asked" | "asks" | "declined" | null; note: string; yours: { team: string; event: string; eventTitle: string; state: "open" | "invited" | "asks"; note: string }[]; invites: { team: string; eventTitle: string; note: string }[] };

/** "a, b and c". Android's engine has no Intl.ListFormat, and a missing one closes the app. */
const and = (words: string[]) => [words.slice(0, -1).join(", "), ...words.slice(-1)].filter(Boolean).join(" and ");

const ICONS = { achievements: "trophy", projects: "spark", experience: "flag", certificates: "shield" } as const;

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
    setWriting(false);
    await Promise.all([load(), reload()]);
    return a;
  };
  const chat = () => router.push({ pathname: "/chat/[id]", params: { id: p.id } });
  const wants = p.lookingFor.flatMap((x) => events.find((e) => e.id === x) ?? []);
  const panel = { padding: space.lg, gap: space.md, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low };
  const first = p.name.split(" ")[0];
  const pages = PAGES.filter((x) => p.pages[x.key] && !(x.key === "github" && p.github));

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: "" }} />
      <Aurora />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 720, alignSelf: "center", padding: space.lg, paddingBottom: inset.bottom + space.xxl, gap: space.xl }}>
        <Enter style={{ alignItems: "center", gap: space.md }}>
          <Avatar name={p.name} src={p.picture} size={104} />
          <View style={{ alignItems: "center", gap: 2 }}>
            <T v="display" style={{ textAlign: "center" }} accessibilityRole="header">{p.name}</T>
            {p.headline && <T v="title" style={{ textAlign: "center", paddingBottom: 2 }}>{p.headline}</T>}
            {(p.college || p.course || p.year || p.city) && <T tone="muted" style={{ textAlign: "center" }}>{[p.college, p.course, p.year, p.city].filter(Boolean).join(", ")}</T>}
          </View>
          {p.roles.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space.sm }}>{p.roles.map((r) => <Tag key={r} title={r} tone="accent" />)}</View>}
        </Enter>

        <Enter order={1} style={{ gap: space.sm }}>
          {p.self ? (
            <View style={panel}>
              <T v="label">This is how others see you.{!p.open && !p.lookingFor.length ? " It is not published yet." : ""}</T>
              {!!p.lacks?.length && <T v="small" tone="muted">Add {and(p.lacks.slice(0, 3))} to stand out.</T>}
              <Button title="Edit your profile" onPress={() => router.push("/profile")} />
            </View>
          )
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
          ) : p.hello === "declined" ? <T tone="muted" style={{ textAlign: "center" }}>{first} declined your hello, so you cannot ask again.</T>
          : writing ? (
            <View style={panel}>
              <Field label={`A line for ${first} (optional)`} value={note} onChangeText={setNote} maxLength={300} multiline autoFocus placeholder="What you are building, or what you want to build together" note="Links, emails and phone numbers are best kept for the chat." />
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Button quiet title="Cancel" style={{ flex: 1 }} onPress={() => setWriting(false)} />
                <Button title="Send" style={{ flex: 1 }} onPress={() => reach({ do: "hi", note })} />
              </View>
            </View>
          ) : <Button icon="chat" title={`Say hi to ${first}`} onPress={() => setWriting(true)} />}
          {p.invites.map((t) => (
            <View key={t.team} style={panel}>
              <T v="label">{first} wants you on their team for {t.eventTitle}</T>
              {t.note !== "" && <T>{t.note}</T>}
              <View style={{ flexDirection: "row", gap: space.sm }}>
                <Button quiet title="No thanks" style={{ flex: 1 }} onPress={() => reach({ do: "refuse", team: t.team })} />
                <Button title="Join" style={{ flex: 1 }} onPress={() => reach({ do: "join", team: t.team })} />
              </View>
            </View>
          ))}
          {p.yours.map((t) => (
            <View key={t.team} style={panel}>
              <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
                <Icon name="team" color={c.ink} />
                <T v="label" style={{ flex: 1 }}>{t.state === "asks" ? `${first} wants to join your team for ${t.eventTitle}` : t.state === "invited" ? `Invited to your team for ${t.eventTitle}` : `Your team for ${t.eventTitle}`}</T>
              </View>
              {t.note !== "" && <T>{t.note}</T>}
              {t.state === "asks" ? (
                <View style={{ flexDirection: "row", gap: space.sm }}>
                  <Button quiet title="Decline" style={{ flex: 1 }} onPress={() => reach({ do: "decline", team: t.team })} />
                  <Button title="Accept" style={{ flex: 1 }} onPress={() => reach({ do: "accept", team: t.team })} />
                </View>
              ) : t.state === "invited" ? <Button quiet title="Withdraw the invite" onPress={() => reach({ do: "uninvite", team: t.team })} />
              : <Button quiet title={`Invite ${first}`} onPress={() => reach({ do: "invite", team: t.team })} />}
            </View>
          ))}
          {(p.linkedin || p.github || p.contact || p.site || pages.length > 0) && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {p.linkedin && <Button quiet icon="linkedin" title="LinkedIn" style={{ flexGrow: 1 }} onPress={() => Linking.openURL(p.linkedin!)} />}
              {p.github && <Button quiet icon="globe" title="GitHub" style={{ flexGrow: 1 }} onPress={() => Linking.openURL(`https://github.com/${p.github!.login}`)} />}
              {pages.map((x) => <Button key={x.key} quiet icon="link" title={x.name} style={{ flexGrow: 1 }} onPress={() => Linking.openURL(p.pages[x.key]!)} />)}
              {p.site && <Button quiet icon="link" title={new URL(p.site).hostname.replace(/^www\./, "")} style={{ flexGrow: 1 }} onPress={() => Linking.openURL(p.site!)} />}
              {p.contact && <Button quiet icon="person" title="Contact link" style={{ flexGrow: 1 }} onPress={() => Linking.openURL(p.contact!)} />}
            </View>
          )}
        </Enter>

        {(p.about || p.skills.length > 0 || p.interests.length > 0 || p.languages.length > 0) && (
          <Enter order={2} style={panel}>
            <T v="title" accessibilityRole="header">About</T>
            {p.about && <T selectable>{p.about}</T>}
            {p.skills.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{p.skills.map((s) => <Tag key={s} title={s} />)}</View>}
            {p.interests.length > 0 && <T tone="muted">Likes to work on {and(p.interests)}.</T>}
            {p.languages.length > 0 && <T tone="muted">Speaks {and(p.languages)}.</T>}
          </Enter>
        )}

        {(p.hacks || p.goal || p.time) && (
          <View style={panel}>
            <T v="title" accessibilityRole="header">At a hackathon</T>
            {([["flag", "So far", p.hacks], ["spark", "Goes", p.goal], ["calendar", "Can give", p.time]] as const).map(([icon, name, value]) => value && (
              <View key={name} style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
                <Icon name={icon} size={18} color={c.ink} />
                <T tone="muted" style={{ width: 76 }}>{name}</T>
                <T v="label" style={{ flex: 1 }}>{value}</T>
              </View>
            ))}
          </View>
        )}

        {LINES.filter((l) => p[l.key].length > 0).map((l, i) => (
          <View key={l.key} style={panel}>
            <T v="title" accessibilityRole="header">{l.name}</T>
            {p[l.key].map((a) => (
              <View key={a} style={{ flexDirection: "row", gap: space.md }}>
                <View style={{ paddingTop: 2 }}><Icon name={ICONS[l.key]} size={18} color={c.ink} /></View>
                <T style={{ flex: 1 }} selectable>{a}</T>
              </View>
            ))}
            {!i && !p.self && <T v="small" tone="muted">In their own words. Ask about it when you chat.</T>}
          </View>
        ))}

        {wants.length > 0 && (
          <View style={panel}>
            <T v="title" accessibilityRole="header">Wants a team for</T>
            {wants.map((e) => (
              <Tap key={e.id} flat role="link" onPress={() => open(e.id)} style={{ minHeight: 48, flexDirection: "row", alignItems: "center", gap: space.md }}>
                <Icon name="ticket" size={18} color={c.ink} />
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
