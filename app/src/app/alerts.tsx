/** Opened from Settings: which new hackathons ring this phone. The picks stay on it. */
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RADII, topicName, view } from "@web/view.ts";
import { matching, type Rules } from "@/alert-rules";
import { rules } from "@/alerts";
import { Aurora } from "@/components/aurora";
import { EventCard } from "@/components/event-card";
import { PAD } from "@/components/event-list";
import { sorry } from "@/components/snack";
import { Chip, Icon, T, Tap } from "@/components/ui";
import { cleared, useData } from "@/data";
import { Pop } from "@/motion";
import { locate } from "@/near-me";
import { write } from "@/store";
import { font, radius, space, useColors } from "@/theme";

function Group({ title, note, children }: { title: string; note?: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <View style={{ gap: 2 }}>
        <T v="title" accessibilityRole="header">{title}</T>
        {note && <T v="small" tone="muted">{note}</T>}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{children}</View>
    </View>
  );
}

export default function Alerts() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { events, platforms, saved, toggleSaved } = useData();
  const [r, setR] = useState<Rules>(rules);
  const [finding, setFinding] = useState(false);
  const [find, setFind] = useState("");
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const listAt = useRef(0);

  const change = (patch: Partial<Rules>) => {
    const next = { ...r, ...patch };
    setR(next);
    write("alerts", next);
  };
  const near = async () => {
    if (r.near) return change({ near: "" });
    setFinding(true);
    const at = await locate();
    setFinding(false);
    if (at) change({ near: at, city: [] });
    else sorry("Your location is not available. Pick a city instead.");
  };
  const toggle = (key: "city" | "topic", value: string) => change({ [key]: r[key].includes(value) ? r[key].filter((v) => v !== value) : [...r[key], value], ...(key === "city" && { near: "" }) });

  const facets = useMemo(() => view(events, cleared(), new Date(), platforms).facets, [events, platforms]);
  const found = useMemo(() => matching(events, r, platforms), [events, r, platforms]);
  const wanted = find.trim().toLowerCase();
  // what was picked stays in sight, also on a day when nothing open is there: else it could not be taken off
  const all = (of: typeof facets.city, picks: string[], name = (v: string) => v) => [...picks.filter((v) => !of.some((o) => o.value === v)).map((v) => ({ value: v, label: name(v) })), ...of];
  const topics = all(facets.topic, r.topic, topicName);
  const cities = all(facets.city, r.city).filter((o) => r.city.includes(o.value) || (wanted ? o.label.toLowerCase().includes(wanted) : true)).sort((a, b) => Number(r.city.includes(b.value)) - Number(r.city.includes(a.value))).slice(0, Math.max(8, r.city.length));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
    <Aurora />
    <ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 720, alignSelf: "center", paddingTop: space.md, paddingHorizontal: PAD, paddingBottom: inset.bottom + space.xxl, gap: space.xl }}>
            <Tap flat onPress={() => found.length && page.current?.scrollTo({ y: listAt.current - space.lg })} label={`${found.length} ${found.length === 1 ? "hackathon" : "hackathons"} open today ${found.length === 1 ? "fits" : "fit"}. See them`} style={{ flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.lg, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
              <Pop when={found.length}>
                <T v="display" tone="accent" style={{ minWidth: 44, textAlign: "center", fontVariant: ["tabular-nums"] }}>{found.length}</T>
              </Pop>
              <T v="small" style={{ flex: 1 }}>{found.length === 1 ? "hackathon open today fits" : "hackathons open today fit"} what you picked below.</T>
              {found.length > 0 && <T v="label" tone="accent">See them</T>}
            </Tap>

          <Group title="Where" note={r.near ? "In-person ones near you. Online ones have no place, so they are not narrowed." : undefined}>
            <Chip title="Online" icon="globe" on={r.online} onPress={() => change({ online: !r.online, ...(r.online && !r.offline && { offline: true }) })} />
            <Chip title="In person" icon="pin" on={r.offline} onPress={() => change({ offline: !r.offline, ...(r.offline && !r.online && { online: true }) })} />
            {r.offline && <Chip title={finding ? "Finding you" : "Near me"} icon="locate" on={!!r.near} onPress={near} />}
          </Group>

          {r.offline && !!r.near && (
            <Group title="How far you would go">
              {RADII.map((km) => <Chip key={km} title={`${km} km`} on={r.within === km} onPress={() => change({ within: km })} />)}
            </Group>
          )}

          {r.offline && !r.near && (facets.city.length > 0 || r.city.length > 0) && (
            <Group title="Cities" note={r.city.length ? "Only in-person ones in these cities." : "Any city. Pick some to narrow it."}>
              <View style={{ width: "100%", flexDirection: "row", alignItems: "center", gap: space.sm, paddingHorizontal: space.lg, borderRadius: radius.full, backgroundColor: c.card }}>
                <Icon name="search" size={16} color={c.muted} />
                <TextInput value={find} onChangeText={setFind} placeholder="Find a city" placeholderTextColor={c.muted} accessibilityLabel="Find a city" style={{ flex: 1, minWidth: 0, minHeight: 48, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
              </View>
              {cities.map((o) => <Chip key={o.value} title={o.label} on={r.city.includes(o.value)} onPress={() => toggle("city", o.value)} />)}
              {!cities.length && <T v="small" tone="muted">No city like that has one open now.</T>}
            </Group>
          )}

          <Group title="Entry and prize">
            <Chip title="Free or paid" on={!r.fee} onPress={() => change({ fee: "" })} />
            <Chip title="Free only" icon="ticket" on={r.fee === "free"} onPress={() => change({ fee: "free" })} />
            <Chip title="Paid only" on={r.fee === "paid"} onPress={() => change({ fee: "paid" })} />
            <Chip title="Has a prize" icon="trophy" on={r.prize} onPress={() => change({ prize: !r.prize })} />
          </Group>

          {topics.length > 0 && (
            <Group title="Themes" note={r.topic.length ? "Only names that mention one of these." : "Any theme."}>
              {topics.map((o) => <Chip key={o.value} title={o.label} on={r.topic.includes(o.value)} onPress={() => toggle("topic", o.value)} />)}
            </Group>
          )}

          {found.length > 0 && (
            <View onLayout={(x) => { listAt.current = x.nativeEvent.layout.y; }} style={{ gap: space.md }}>
              <T v="title" accessibilityRole="header">Open now</T>
              <View style={{ gap: space.sm }}>
                {found.slice(0, 5).map((e) => <EventCard key={e.id} e={e} row saved={saved.includes(e.id)} onSave={toggleSaved} />)}
              </View>
            </View>
          )}
          <T v="small" tone="muted">Listings are refreshed twice a day, and a phone that is saving battery may check later.</T>
    </ScrollView>
    </View>
  );
}
