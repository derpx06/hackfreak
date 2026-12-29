/** Rules for which new hackathons ring this phone. They stay on it. */
import { useMemo, useState } from "react";
import { Linking, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RADII, view } from "@web/view.ts";
import { matching, type Rules } from "@/alert-rules";
import { keepWatch, markSeen, mayRing, rules, tryOut } from "@/alerts";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { EventCard } from "@/components/event-card";
import { PAD, useFoot } from "@/components/event-list";
import { Switch } from "@/components/form";
import { Behind } from "@/components/glass";
import { say } from "@/components/snack";
import { Button, Chip, Icon, T } from "@/components/ui";
import { cleared, useData } from "@/data";
import { Pop, shuffle } from "@/motion";
import { locate } from "@/near-me";
import { write } from "@/store";
import { font, radius, space, stub, useColors } from "@/theme";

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
  const foot = useFoot();
  const { events, platforms, saved, toggleSaved } = useData();
  const { me } = useAccount();
  const [r, setR] = useState<Rules>(rules);
  const [refused, setRefused] = useState(false);
  const [finding, setFinding] = useState(false);
  const [find, setFind] = useState("");

  const change = (patch: Partial<Rules>) => {
    shuffle();
    const next = { ...r, ...patch };
    setR(next);
    write("alerts", next);
  };
  const turn = async () => {
    if (r.on) {
      change({ on: false });
      return keepWatch(!!me);
    }
    if (!(await mayRing(true))) return setRefused(true);
    setRefused(false);
    // what is open today is on the list already: ring for what comes next
    markSeen(events);
    change({ on: true });
    await keepWatch(true);
    say("Alerts are on");
  };
  const near = async () => {
    if (r.near) return change({ near: "" });
    setFinding(true);
    const at = await locate();
    setFinding(false);
    if (at) change({ near: at, city: [] });
    else say("Your location is not available. Pick a city instead.");
  };
  const toggle = (key: "city" | "topic", value: string) => change({ [key]: r[key].includes(value) ? r[key].filter((v) => v !== value) : [...r[key], value], ...(key === "city" && { near: "" }) });

  const facets = useMemo(() => view(events, cleared(), new Date(), platforms).facets, [events, platforms]);
  const found = useMemo(() => matching(events, r, platforms), [events, r, platforms]);
  const wanted = find.trim().toLowerCase();
  const cities = facets.city.filter((o) => r.city.includes(o.value) || (wanted ? o.label.toLowerCase().includes(wanted) : true)).sort((a, b) => Number(r.city.includes(b.value)) - Number(r.city.includes(a.value))).slice(0, Math.max(8, r.city.length));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Behind of="alerts">
        <Aurora />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 720, alignSelf: "center", paddingTop: inset.top + space.lg, paddingHorizontal: PAD, paddingBottom: foot, gap: space.xl }}>
          <View style={{ gap: space.xs }}>
            <T v="display" accessibilityRole="header">Alerts</T>
            <T tone="muted">Be told when a hackathon you would go to opens.</T>
          </View>

          <View style={{ padding: space.lg, borderRadius: radius.lg, backgroundColor: c.card, gap: space.md }}>
            <Switch title={r.on ? "Alerts are on" : "Turn on alerts"} note="New ones are looked for every hour or so, also while the app is closed." on={r.on} onPress={turn} />
            {refused && (
              <View style={{ gap: space.md }}>
                <T v="small" tone="urgent">Notifications are switched off for Hackzy on this phone.</T>
                <Button quiet title="Open settings" onPress={() => Linking.openSettings()} />
              </View>
            )}
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.lg, padding: space.md, borderRadius: radius.md, backgroundColor: c.raised }}>
              <Pop when={found.length}>
                <T v="display" tone="accent" style={{ minWidth: 44, textAlign: "center", fontVariant: ["tabular-nums"] }}>{found.length}</T>
              </Pop>
              <T v="small" style={{ flex: 1 }}>{found.length === 1 ? "hackathon open today fits" : "hackathons open today fit"} what you picked below.</T>
            </View>
            {r.on && <Button quiet icon="bell" title="Send me a test alert" onPress={() => mayRing(true).then((yes) => (yes ? tryOut(found) : setRefused(true)))} />}
          </View>

          <Group title="Where" note={r.near ? "In-person ones near you. Online ones have no place, so they are not narrowed." : undefined}>
            <Chip title="Online" icon="globe" on={r.online} onPress={() => change({ online: !r.online, ...(r.online && !r.offline && { offline: true }) })} />
            <Chip title="In person" icon="pin" on={r.offline} onPress={() => change({ offline: !r.offline, ...(r.offline && !r.online && { online: true }) })} />
            {r.offline && <Chip title={finding ? "Finding you" : "Near me"} icon="locate" tint={stub.free} on={!!r.near} onPress={near} />}
          </Group>

          {r.offline && !!r.near && (
            <Group title="How far you would go">
              {RADII.map((km) => <Chip key={km} title={`${km} km`} on={r.within === km} onPress={() => change({ within: km })} />)}
            </Group>
          )}

          {r.offline && !r.near && facets.city.length > 0 && (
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
            <Chip title="Free only" icon="ticket" tint={stub.free} on={r.fee === "free"} onPress={() => change({ fee: "free" })} />
            <Chip title="Paid only" on={r.fee === "paid"} onPress={() => change({ fee: "paid" })} />
            <Chip title="Has a prize" icon="trophy" tint={stub.soon} on={r.prize} onPress={() => change({ prize: !r.prize })} />
          </Group>

          {facets.topic.length > 0 && (
            <Group title="Themes" note={r.topic.length ? "Only names that mention one of these." : "Any theme."}>
              {facets.topic.map((o) => <Chip key={o.value} title={o.label} on={r.topic.includes(o.value)} onPress={() => toggle("topic", o.value)} />)}
            </Group>
          )}

          <View style={{ paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.lg, backgroundColor: c.card }}>
            <Switch title="Quiet at night" note="Nothing between 10 pm and 8 am. It waits for the morning." on={r.quiet} onPress={() => change({ quiet: !r.quiet })} />
          </View>

          {found.length > 0 && (
            <View style={{ gap: space.md }}>
              <T v="title" accessibilityRole="header">Open now</T>
              <View style={{ gap: space.sm }}>
                {found.slice(0, 5).map((e) => <EventCard key={e.id} e={e} row saved={saved.includes(e.id)} onSave={toggleSaved} />)}
              </View>
            </View>
          )}
          <T v="small" tone="muted">Listings are refreshed twice a day, and a phone that is saving battery may check later.</T>
        </ScrollView>
      </Behind>
    </View>
  );
}
