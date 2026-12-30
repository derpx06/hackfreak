/** Students looking for a team, as cards. */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState, type ReactElement } from "react";
import { FlatList, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ROLES, type brief, type Card } from "../../../src/shapes.ts";
import { PAD, PAGE, useFoot, useRoom } from "./event-list";
import { Avatar } from "./form";
import { Quiet } from "./quiet";
import { Button, Chip, Icon, IconButton, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { get, words } from "@/api";
import { useData } from "@/data";
import { Enter } from "@/motion";
import { font, radius, space, useColors } from "@/theme";

export type Brief = ReturnType<typeof brief>;
type Found = Brief & { reasons: string[]; events: string[]; km: number | null };

export const from = (p: Brief) => [p.college, p.year, p.city].filter(Boolean).join(", ");
export const toPerson = (id: string) => router.push({ pathname: "/person/[id]", params: { id } });

/** One person in three short lines: who, what they do, why they fit. The rest is on their profile, one tap away. */
function PersonCard({ p, far, invite }: { p: Found; far: boolean; invite?: { state: "" | "invited" | "asked"; send: () => void } }) {
  const c = useColors();
  // "near me" is worth a distance on every card; otherwise the reasons say it
  const place = far && p.km !== null ? p.km < 1 ? "in your city" : `${p.km} km away` : [p.college, p.city].filter(Boolean).join(", ");
  const does = [...new Set([...p.roles, ...p.skills])].slice(0, 5).join(", ");
  const why = p.reasons[0] ?? p.best;
  return (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", borderRadius: radius.md, backgroundColor: c.card, boxShadow: c.low }}>
      <Tap flat role="link" onPress={() => toPerson(p.id)} label={[p.name, from(p), ...p.roles, ...p.reasons].filter(Boolean).join(". ")} style={{ flex: 1, flexDirection: "row", gap: space.md, alignItems: "center", padding: space.md, borderRadius: radius.md }}>
        <Avatar name={p.name} src={p.picture} size={44} />
        <View style={{ flex: 1, gap: 1 }}>
          <T v="label" numberOfLines={1}>{p.name}{place !== "" && <T v="small" tone="muted">{`  ${place}`}</T>}</T>
          {does !== "" && <T v="small" tone="muted" numberOfLines={1}>{does}</T>}
          {why && <T v="small" tone="accent" numberOfLines={2}>{why}</T>}
        </View>
      </Tap>
      {invite && <Button small quiet={!!invite.state} title={invite.state === "invited" ? "Invited" : invite.state === "asked" ? "Asked you" : "Invite"} label={`${invite.state === "invited" ? "Invited" : invite.state === "asked" ? "Asked to join you:" : "Invite"} ${p.name}`} style={{ marginRight: space.md }} onPress={() => (invite.state ? toPerson(p.id) : invite.send())} />}
    </View>
  );
}

/** Best fit first, narrowed by skill and role. With an `event`, those who want that one or any; with a `team`, each can be invited to it. */
export function FindPeople({ event = "", lead, team, invited }: { event?: string; lead?: ReactElement; team?: Card; invited?: () => Promise<unknown> }) {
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
  const [skill, setSkill] = useState("");
  const [by, setBy] = useState<"" | "near" | "gaps">("");
  // each of these needs something of yours to compare with
  const needs = by === "near" && !me?.city ? "city" : by === "gaps" && !me?.roles.length ? "roles" : null;
  const [people, setPeople] = useState<Found[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ event, role, skill, by });
      setPeople((await get<{ people: Found[] }>(`people?${q}`)).people);
      setProblem(null);
    } catch (e) {
      setProblem(words(e));
    }
  }, [event, role, skill, by]);
  // typing waits for a pause before asking the server
  // and coming back to the list reads it again: someone may have been blocked, or have left
  useFocusEffect(useCallback(() => {
    const t = setTimeout(load, skill ? 350 : 0);
    return () => clearTimeout(t);
  }, [load, skill]));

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
        contentContainerStyle={{ paddingHorizontal: Math.max(PAD, (room - PAGE) / 2 + PAD), paddingBottom: foot, gap: space.sm }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={busy} onRefresh={() => (setBusy(true), load().finally(() => setBusy(false)))} colors={[c.accent]} progressBackgroundColor={c.card} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, paddingBottom: space.xs }}>
            {lead}
            {!lead && me && !me.open && !me.lookingFor.some((id) => events.some((e) => e.id === id)) && (
              <Tap flat onPress={() => router.push("/profile")} style={{ flexDirection: "row", gap: space.md, alignItems: "center", padding: space.md, borderRadius: radius.md, backgroundColor: c.soft }}>
                <Icon name="person" color={c.ink} />
                <T v="small" style={{ flex: 1 }}>Your profile is not published, so nobody can find you yet. <T v="small" tone="accent">Publish it</T></T>
              </Tap>
            )}
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, borderRadius: radius.full, backgroundColor: c.card, boxShadow: c.low }}>
              <Icon name="search" size={18} color={c.muted} />
              <TextInput value={skill} onChangeText={setSkill} maxLength={60} placeholder="Skill, like React or Python" placeholderTextColor={c.muted} accessibilityLabel="Search by skill" autoCapitalize="none" style={{ flex: 1, minWidth: 0, minHeight: 48, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
              {skill !== "" && <IconButton name="close" label="Clear" size={40} onPress={() => setSkill("")} />}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: PAD }} style={{ marginHorizontal: -PAD }}>
              {([["", "Best fit", "spark"], ["near", "Near me", "locate"], ["gaps", "Fills my gaps", "team"]] as const).map(([key, name, icon]) => <Chip key={key} title={name} icon={icon} on={by === key} onPress={() => setBy(key)} />)}
              <View style={{ width: 1, marginVertical: space.sm, backgroundColor: c.line }} />
              {ROLES.map((r) => <Chip key={r} title={r} on={role === r} onPress={() => setRole(role === r ? "" : r)} />)}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          problem ? <Quiet mood="offline" title="People could not be loaded" text={problem} action="Try again" onPress={load} />
          : !people ? <Quiet mood="find" title="Looking around" />
          : needs ? <Quiet mood="find" title={needs === "city" ? "Which city are you in?" : "What do you do on a team?"} text={needs === "city" ? "Add it to your profile, and the nearest people come first. Only the city is used, never where you are." : "Pick your roles, and people who do the rest come first."} action="Open my profile" onPress={() => router.push("/profile")} />
          : by === "near" ? <Quiet mood="lost" title="Nobody near you yet" text="No one here has added a city we can measure from." action="See everyone" onPress={() => (setBy(""), setRole(""), setSkill(""))} />
          : by === "gaps" ? <Quiet mood="lost" title="Nobody fills your gaps yet" text="Everyone here does what you already do." action="See everyone" onPress={() => (setBy(""), setRole(""), setSkill(""))} />
          : role || skill ? <Quiet mood="lost" title="Nobody fits that yet" text="Try another skill or role." action="Clear" onPress={() => (setRole(""), setSkill(""))} />
          : <Quiet mood="sleep" title={event ? "Nobody is on this list yet" : "Nobody is looking yet"} text={event ? team ? "Come back later, or look for a skill you need." : "Switch on “List me here”, so the next person finds you." : "Publish your profile and be the first one people find."} {...(!event && { action: "Open my profile", onPress: () => router.push("/profile") })} />
        }
        renderItem={({ item, index }) => <Enter order={Math.min(index, 6)} style={{ flex: 1, maxWidth: columns > 1 ? (inner - space.md * (columns - 1)) / columns : undefined }}><PersonCard p={item} far={by === "near"} {...(team && { invite: { state: team.invited.some((x) => x.id === item.id) ? "invited" : team.requests.some((x) => x.id === item.id) ? "asked" : "", send: () => invite(item.id) } })} /></Enter>}
      />
    </View>
  );
}
