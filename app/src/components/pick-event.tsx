/** Picking a hackathon: the saved ones and those closing next in India are there to tap, the rest is found by typing. */
import { useState } from "react";
import { View } from "react-native";
import { closes, nearIndia, search, spotlight } from "@web/view.ts";
import { Field } from "./form";
import { Poster } from "./poster";
import { Button, Icon, T, Tap } from "./ui";
import { useData } from "@/data";
import { radius, space, useColors } from "@/theme";

export type Picked = { id: string; title: string };

/** `fits`: which of the open ones may be picked. */
export function PickEvent({ label, picked, onPick, fits = () => true }: { label: string; picked: Picked | null; onPick: (e: Picked | null) => void; fits?: (e: ReturnType<typeof useData>["events"][number]) => boolean }) {
  const c = useColors();
  const { events, saved } = useData();
  const [find, setFind] = useState("");
  const typed = find.trim();
  const row = (e: Picked, on: boolean) => {
    const full = events.find((x) => x.id === e.id);
    return (
      <Tap key={e.id} flat role="radio" label={e.title} state={{ checked: on }} onPress={() => (onPick(on ? null : { id: e.id, title: e.title }), setFind(""))} style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.sm, borderRadius: radius.md, backgroundColor: on ? c.soft : c.card, boxShadow: on ? undefined : c.low }}>
        <Poster src={full?.poster ?? null} title={e.title} style={{ width: 64, height: 48, borderRadius: radius.sm }} />
        <View style={{ flex: 1, gap: 1 }}>
          <T v="label" numberOfLines={1}>{e.title}</T>
          {full && <T v="small" tone="muted" numberOfLines={1}>{[full.mode === "online" ? "Online" : full.city, full.registrationDeadline && closes(full.registrationDeadline)].filter(Boolean).join(" · ")}</T>}
        </View>
        <View style={{ paddingRight: space.sm }}><Icon name={on ? "check" : "arrow"} size={18} color={on ? c.accent : c.muted} /></View>
      </Tap>
    );
  };
  if (picked) return <View style={{ gap: space.sm }}><View style={{ flexDirection: "row", alignItems: "center" }}><T v="label" style={{ flex: 1 }}>{label}</T><Button quiet small title="Change" label="Pick another hackathon" onPress={() => onPick(null)} /></View>{row(picked, true)}</View>;
  const open = events.filter(fits);
  const offer = typed ? search(open, find) : [...new Set([...saved.flatMap((id) => open.find((e) => e.id === id) ?? []), ...spotlight(open.filter(nearIndia))])];
  return (
    <View style={{ gap: space.sm }}>
      <Field label={label} value={find} onChangeText={setFind} maxLength={80} placeholder="Search by name or city" autoCorrect={false} />
      {offer.slice(0, typed ? 6 : 4).map((e) => row(e, false))}
      {!offer.length && typed.length > 1 && <T v="small" tone="muted">No open hackathon by that name.</T>}
    </View>
  );
}
