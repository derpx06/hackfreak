/** Students looking for a team, as cards. */
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { FlatList, RefreshControl, ScrollView, TextInput, View } from "react-native";
import { ROLES, type brief } from "../../../src/shapes.ts";
import { PAD, PAGE, useFoot, useRoom } from "./event-list";
import { Avatar } from "./form";
import { Quiet } from "./quiet";
import { Chip, Icon, IconButton, T, Tag, Tap } from "./ui";
import { useAccount } from "@/account";
import { get, words } from "@/api";
import { Enter } from "@/motion";
import { font, radius, space, useColors } from "@/theme";

export type Brief = ReturnType<typeof brief>;
type Found = Brief & { reasons: string[]; events: string[] };

export const from = (p: Brief) => [p.college, p.city].filter(Boolean).join(", ");
export const toPerson = (id: string) => router.push({ pathname: "/person/[id]", params: { id } });

function PersonCard({ p }: { p: Found }) {
  const c = useColors();
  return (
    <Tap flat role="link" onPress={() => toPerson(p.id)} label={[p.name, from(p), ...p.roles, ...p.reasons].filter(Boolean).join(". ")} style={{ flex: 1, padding: space.lg, gap: space.md, borderRadius: radius.lg, backgroundColor: c.card }}>
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
        <Avatar name={p.name} src={p.picture} size={52} />
        <View style={{ flex: 1, gap: 2 }}>
          <T v="title" numberOfLines={1}>{p.name}</T>
          {from(p) !== "" && <T v="small" tone="muted" numberOfLines={1}>{from(p)}</T>}
        </View>
        {p.has.linkedin && <Icon name="linkedin" size={18} color={c.muted} />}
      </View>
      {p.reasons.length > 0 && (
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <Icon name="spark" size={16} color={c.accent} />
          <T v="small" tone="accent" style={{ flex: 1 }} numberOfLines={2}>{p.reasons.join(". ")}</T>
        </View>
      )}
      {p.roles.length + p.skills.length > 0 && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {p.roles.slice(0, 3).map((r) => <Tag key={r} title={r} tone="accent" />)}
          {p.skills.slice(0, 4).map((s) => <Tag key={s} title={s} />)}
        </View>
      )}
      {p.events.length > 0 && <T v="small" tone="muted" numberOfLines={1}>Wants {p.events[0]}{p.events.length > 1 ? ` and ${p.events.length - 1} more` : ""}</T>}
    </Tap>
  );
}

/** Best fit first, narrowed by skill and role. With an `event`, only those who want that one. */
export function FindPeople({ event = "", top = 0 }: { event?: string; top?: number }) {
  const c = useColors();
  const foot = useFoot();
  const { inner, room, onLayout } = useRoom();
  const { me } = useAccount();
  const [role, setRole] = useState("");
  const [skill, setSkill] = useState("");
  const [people, setPeople] = useState<Found[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const q = new URLSearchParams({ event, role, skill });
      setPeople((await get<{ people: Found[] }>(`people?${q}`)).people);
      setProblem(null);
    } catch (e) {
      setProblem(words(e));
    }
  }, [event, role, skill]);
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
        data={people ?? []}
        numColumns={columns}
        keyExtractor={(p) => p.id}
        columnWrapperStyle={columns > 1 ? { gap: space.md } : undefined}
        contentContainerStyle={{ paddingTop: top, paddingHorizontal: Math.max(PAD, (room - PAGE) / 2 + PAD), paddingBottom: foot, gap: space.md }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={busy} onRefresh={() => (setBusy(true), load().finally(() => setBusy(false)))} colors={[c.accent]} progressBackgroundColor={c.card} />}
        ListHeaderComponent={
          <View style={{ gap: space.md, paddingBottom: space.xs }}>
            {me && !me.open && !me.lookingFor.length && (
              <Tap flat onPress={() => router.push("/profile")} style={{ flexDirection: "row", gap: space.md, alignItems: "center", padding: space.lg, borderRadius: radius.md, backgroundColor: c.soft }}>
                <Icon name="person" color={c.accent} />
                <T v="small" style={{ flex: 1 }}>You are not on this list, so nobody can find you yet. <T v="small" tone="accent">Show my profile</T></T>
              </Tap>
            )}
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, borderRadius: radius.full, backgroundColor: c.card }}>
              <Icon name="search" size={18} color={c.muted} />
              <TextInput value={skill} onChangeText={setSkill} maxLength={60} placeholder="Skill, like React or Python" placeholderTextColor={c.muted} accessibilityLabel="Search by skill" autoCapitalize="none" style={{ flex: 1, minWidth: 0, minHeight: 52, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
              {skill !== "" && <IconButton name="close" label="Clear" size={40} onPress={() => setSkill("")} />}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm, paddingHorizontal: PAD }} style={{ marginHorizontal: -PAD }}>
              {ROLES.map((r) => <Chip key={r} title={r} on={role === r} onPress={() => setRole(role === r ? "" : r)} />)}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          problem ? <Quiet mood="offline" title="People could not be loaded" text={problem} action="Try again" onPress={load} />
          : !people ? <Quiet mood="find" title="Looking around" />
          : role || skill ? <Quiet mood="lost" title="Nobody fits that yet" text="Try another skill or role." action="Clear" onPress={() => (setRole(""), setSkill(""))} />
          : <Quiet mood="sleep" title={event ? "Nobody is on this list yet" : "Nobody is looking yet"} text={event ? "Go back and tap List me, so the next person finds you." : "Switch your profile on and be the first one people find."} {...(!event && { action: "Open my profile", onPress: () => router.push("/profile") })} />
        }
        renderItem={({ item, index }) => <Enter order={Math.min(index, 6)} style={{ flex: 1, maxWidth: columns > 1 ? (inner - space.md * (columns - 1)) / columns : undefined }}><PersonCard p={item} /></Enter>}
      />
    </View>
  );
}
