/** Picking a hackathon: the saved ones and those closing next in India are there to tap, the rest is found by typing. */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { nearIndia, search, spotlight } from "@web/view.ts";
import type { HackBrief } from "../../../src/shapes.ts";
import { Field } from "./form";
import { Poster } from "./poster";
import { when } from "./rooms";
import { Button, Icon, T, Tap } from "./ui";
import { get } from "@/api";
import { useData } from "@/data";
import { radius, space, useColors } from "@/theme";

export type Picked = { id: string; title: string };

/** `begun`: only those that have started, also when they have left the list. `fits`: which of the open ones may be picked. */
export function PickEvent({ label, note, picked, onPick, begun, fits = () => true, most = 4 }: { label: string; note?: string; picked: Picked | null; onPick: (e: Picked | null) => void; begun?: boolean; fits?: (e: ReturnType<typeof useData>["events"][number]) => boolean; most?: number }) {
  const c = useColors();
  const { events, saved } = useData();
  const [find, setFind] = useState("");
  const [past, setPast] = useState<HackBrief[]>([]);
  const typed = find.trim();
  useEffect(() => {
    if (!begun || typed.length < 2) return setPast([]);
    let on = true; // an older search that answers late is dropped
    const wait = setTimeout(() => get<{ events: HackBrief[] }>(`community/past?q=${encodeURIComponent(typed)}`).then((a) => on && setPast(a.events), () => {}), 350);
    return () => ((on = false), clearTimeout(wait));
  }, [begun, typed]);
  const row = (e: Picked & Partial<HackBrief>, on: boolean) => {
    const full = events.find((x) => x.id === e.id) ?? (e.mode ? (e as HackBrief) : null);
    return (
      <Tap key={e.id} flat role="radio" label={e.title} state={{ checked: on }} onPress={() => (onPick(on ? null : { id: e.id, title: e.title }), setFind(""))} style={{ minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.sm, borderRadius: radius.md, backgroundColor: on ? c.soft : c.card, boxShadow: on ? undefined : c.low }}>
        <Poster src={full?.poster ?? null} title={e.title} style={{ width: 64, height: 48, borderRadius: radius.sm }} />
        <View style={{ flex: 1, gap: 1 }}>
          <T v="label" numberOfLines={1}>{e.title}</T>
          {full && <T v="small" tone="muted" numberOfLines={1}>{[full.mode === "online" ? "Online" : full.city, when(full)].filter(Boolean).join(" · ")}</T>}
        </View>
        <View style={{ paddingRight: space.sm }}><Icon name={on ? "check" : "arrow"} size={18} color={on ? c.accent : c.muted} /></View>
      </Tap>
    );
  };
  if (picked) return <View style={{ gap: space.sm }}><View style={{ flexDirection: "row", alignItems: "center" }}><T v="label" style={{ flex: 1 }}>{label}</T><Button quiet small title="Change" label="Pick another hackathon" onPress={() => onPick(null)} /></View>{row(picked, true)}</View>;
  const open = events.filter(fits);
  const offer: (Picked & Partial<HackBrief>)[] = begun ? past : typed ? search(open, find) : [...new Set([...saved.flatMap((id) => open.find((e) => e.id === id) ?? []), ...spotlight(open.filter(nearIndia))])];
  return (
    <View style={{ gap: space.sm }}>
      <Field label={label} {...(note && { note })} value={find} onChangeText={setFind} maxLength={80} placeholder={begun ? "Search ones that have started" : "Search by name or city"} autoCorrect={false} />
      {offer.slice(0, typed ? 6 : most).map((e) => row(e, false))}
      {!offer.length && typed.length > 1 && <T v="small" tone="muted">{begun ? "None by that name has started since we began keeping track." : "No open hackathon by that name."}</T>}
    </View>
  );
}
