/** Students looking for a team, as cards. */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useRef, useState, type ReactElement } from "react";
import { FlatList, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ROLES, type brief, type Card } from "../../../src/shapes.ts";
import { PAD, PAGE, useFoot, useRoom } from "./event-list";
import { Avatar } from "./form";
import { Hello } from "./hello";
import { Quiet } from "./quiet";
import { Sheet } from "./sheet";
import { Button, Chip, Icon, IconButton, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { get, words } from "@/api";
import { useData } from "@/data";
import { Enter } from "@/motion";
import { font, radius, space, useColors } from "@/theme";

export type Brief = ReturnType<typeof brief>;
type Found = Brief & { reasons: string[]; events: string[]; km: number | null; hello: "chat" | "asked" | "asks" | "declined" | null };

export const from = (p: Brief) => [p.college, p.year, p.city].filter(Boolean).join(", ");
export const toPerson = (id: string) => router.push({ pathname: "/person/[id]", params: { id } });

/** Who they are, why they fit, and one button that says what to do next. The rest is on their profile, one tap away. */
function PersonCard({ p, far, act }: { p: Found; far: boolean; act: { title: string; quiet?: boolean; label: string; press: () => void } | null }) {
  const c = useColors();
  // "nearest" is worth a distance on every card; otherwise the reasons say it
  const place = far && p.km !== null ? p.km < 1 ? "In your city" : `${p.km} km away` : [p.college, p.city].filter(Boolean).join(", ");
  const does = [...new Set([...p.roles, ...p.skills])].slice(0, 4).join(", ");
  const why = p.reasons[0] ?? p.best;
  return (
    <View style={{ flex: 1, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <Tap flat role="link" onPress={() => toPerson(p.id)} label={[p.name, from(p), ...p.roles, ...p.reasons].filter(Boolean).join(". ")} style={{ flex: 1, flexDirection: "row", gap: space.md, alignItems: "center", padding: space.md, borderRadius: radius.lg }}>
          <Avatar name={p.name} src={p.picture} size={52} />
          <View style={{ flex: 1, gap: 1 }}>
            <T v="title" numberOfLines={1}>{p.name}</T>
            {does !== "" && <T v="small" numberOfLines={1}>{does}</T>}
            {place !== "" && <T v="small" tone="muted" numberOfLines={1}>{place}</T>}
          </View>
        </Tap>
        {act && <Button small quiet={act.quiet} title={act.title} label={act.label} style={{ marginRight: space.md }} onPress={act.press} />}
      </View>
      {why && (
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginHorizontal: space.md, marginBottom: space.md, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.sm, backgroundColor: c.soft }}>
          <Icon name="spark" size={14} color={c.accent} />
          <T v="small" style={{ flex: 1 }} numberOfLines={2}>{why}</T>
        </View>
      )}
    </View>
  );
}

const ORDER = [["", "Best match for you", "Same hackathons, and skills your team is missing"], ["near", "Nearest first", "Measured from the city on your profile"], ["gaps", "Can do what I can't", "For a team that covers everything"]] as const;

/** Best match first, narrowed by typing or by role. With an `event`, those who want that one or any; with a `team`, each can be invited to it. `quiet`: no word about an unpublished profile. */
export function FindPeople({ event = "", lead, quiet, team, invited }: { event?: string; lead?: ReactElement; quiet?: boolean; team?: Card; invited?: () => Promise<unknown> }) {
  const c = useColors();
  const foot = useFoot();
  const { inner, room, onLayout } = useRoom();
  const { me, act } = useAccount();
  const { events } = useData();
  const invite = async (user: string) => {
    await act({ do: "invite", team: team!.id, user });
    await invited?.();
  };
  const [role, setRole] = useState("");
  const [typed, setTyped] = useState("");
  const [sheet, setSheet] = useState(false);
  const [greet, setGreet] = useState<Found | null>(null);
  const about = events.find((e) => e.id === event)?.title;
  const [by, setBy] = useState<"" | "near" | "gaps">("");
  // each of these needs something of yours to compare with
  const needs = by === "near" && !me?.city ? "city" : by === "gaps" && !me?.roles.length ? "roles" : null;
  const [people, setPeople] = useState<Found[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const latest = useRef(0);
  const load = useCallback(async () => {
    const turn = ++latest.current;
    try {
      const q = new URLSearchParams({ event, role, q: typed, by });
      const { people } = await get<{ people: Found[] }>(`people?${q}`);
      if (turn !== latest.current) return; // an older question answered late
      setPeople(people);
      setProblem(null);
    } catch (e) {
      if (turn === latest.current) setProblem(words(e));
    }
  }, [event, role, typed, by]);
  // typing waits for a pause before asking the server
  // and coming back to the list reads it again: someone may have been blocked, or have left
  useFocusEffect(useCallback(() => {
    const t = setTimeout(load, typed ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, typed]));

  const clear = () => (setBy(""), setRole(""), setTyped(""));
  const next = (p: Found) => {
    const chat = () => router.push({ pathname: "/chat/[id]", params: { id: p.id } });
    if (team) return team.invited.some((x) => x.id === p.id) ? { title: "Invited", quiet: true, label: `Invited ${p.name}`, press: () => toPerson(p.id) }
      : team.requests.some((x) => x.id === p.id) ? { title: "Answer", label: `${p.name} asked to join you. Answer`, press: () => toPerson(p.id) }
      : { title: "Invite", label: `Invite ${p.name}`, press: () => void invite(p.id) };
    return p.hello === "chat" ? { title: "Chat", quiet: true, label: `Chat with ${p.name}`, press: chat }
      : p.hello === "asked" ? { title: "Sent", quiet: true, label: `You said hi to ${p.name}`, press: () => toPerson(p.id) }
      : p.hello === "asks" ? { title: "Answer", label: `${p.name} said hi. Answer`, press: () => toPerson(p.id) }
      : p.hello === "declined" ? null
      : { title: "Say hi", label: `Say hi to ${p.name}`, press: () => setGreet(p) };
  };

  const columns = inner >= 920 ? 3 : inner >= 560 ? 2 : 1;
  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <FlatList
        key={columns}
        data={needs ? [] : people?.filter((p) => !team?.members.some((x) => x.id === p.id)) ?? []}
        extraData={team}
        numColumns={columns}
        keyExtractor={(p) => p.id}
        columnWrapperStyle={columns > 1 ? { gap: space.md } : undefined}
        contentContainerStyle={{ paddingHorizontal: Math.max(PAD, (room - PAGE) / 2 + PAD), paddingBottom: foot, gap: space.md }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={busy} onRefresh={() => (setBusy(true), load().finally(() => setBusy(false)))} colors={[c.accent]} progressBackgroundColor={c.card} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, paddingBottom: space.xs }}>
            {lead}
            {!quiet && me && !me.open && !me.lookingFor.some((id) => events.some((e) => e.id === id)) && (
              <Tap flat onPress={() => router.push("/profile")} style={{ flexDirection: "row", gap: space.md, alignItems: "center", padding: space.md, borderRadius: radius.md, backgroundColor: c.soft }}>
                <Icon name="person" color={c.ink} />
                <T v="small" style={{ flex: 1 }}>Your profile is not published, so nobody can find you yet. <T v="small" tone="accent">Publish it</T></T>
              </Tap>
            )}
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingLeft: space.lg, paddingRight: space.xs, borderRadius: radius.full, backgroundColor: c.card, boxShadow: c.low }}>
              <Icon name="search" size={18} color={c.muted} />
              <TextInput value={typed} onChangeText={setTyped} maxLength={60} placeholder="Name, skill, college or city" placeholderTextColor={c.muted} accessibilityLabel="Search people by name, skill, college or city" autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minWidth: 0, minHeight: 48, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
              {typed !== "" && <IconButton name="close" label="Clear" size={40} onPress={() => setTyped("")} />}
              <IconButton name="sliders" label={`Who comes first: ${ORDER.find(([k]) => k === by)![1]}`} bg={by ? c.soft : undefined} size={44} onPress={() => setSheet(true)} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: PAD, paddingVertical: space.xs }} style={{ marginHorizontal: -PAD }}>
              {by !== "" && <Chip title={ORDER.find(([k]) => k === by)![1]} remove onPress={() => setBy("")} />}
              <Chip title="Everyone" on={!role} onPress={() => setRole("")} />
              {ROLES.map((r) => <Chip key={r} title={r} on={role === r} onPress={() => setRole(role === r ? "" : r)} />)}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          problem ? <Quiet mood="offline" title="People could not be loaded" text={problem} action="Try again" onPress={load} />
          : !people ? <Quiet mood="find" title="Looking around" />
          : needs ? <Quiet mood="find" title={needs === "city" ? "Which city are you in?" : "What do you do on a team?"} text={needs === "city" ? "Add it to your profile, and the nearest people come first. Only the city is used, never where you are." : "Pick your roles, and people who do the rest come first."} action="Open my profile" onPress={() => router.push("/profile")} />
          : by === "near" ? <Quiet mood="lost" title="Nobody near you yet" text="No one here has added a city we can measure from." action="See everyone" onPress={clear} />
          : by === "gaps" ? <Quiet mood="lost" title="Nobody like that yet" text="Everyone here does what you already do." action="See everyone" onPress={clear} />
          : role || typed ? <Quiet mood="lost" title="Nobody fits that yet" text="Try another word or role." action="See everyone" onPress={clear} />
          : <Quiet mood="sleep" title={event ? "Nobody is on this list yet" : "Nobody is looking yet"} text={event ? team ? "People you can invite show up here as they join." : "Tap “Join a team” above, and the next team that looks will find you." : "Students show up here as soon as they join."} />
        }
        renderItem={({ item, index }) => <Enter order={Math.min(index, 6)} style={{ flex: 1, maxWidth: columns > 1 ? (inner - space.md * (columns - 1)) / columns : undefined }}><PersonCard p={item} far={by === "near"} act={next(item)} /></Enter>}
      />
      <Hello to={greet} about={about} onClose={() => setGreet(null)} sent={load} />
      <Sheet open={sheet} onClose={() => setSheet(false)} onBack={() => setSheet(false)} label="Close" tall={310} head={<T v="headline" accessibilityRole="header" style={{ padding: space.xl, paddingBottom: space.md }}>Who comes first?</T>}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: space.md, paddingBottom: space.md }}>
          {ORDER.map(([key, name, note]) => (
            <Tap key={key} flat role="radio" label={name} state={{ checked: by === key }} onPress={() => (setBy(key), setSheet(false))} style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: by === key ? c.soft : undefined }}>
              <View style={{ flex: 1 }}>
                <T v="label">{name}</T>
                <T v="small" tone="muted">{note}</T>
              </View>
              {by === key && <Icon name="check" size={18} color={c.accent} />}
            </Tap>
          ))}
        </ScrollView>
      </Sheet>
    </View>
  );
}
