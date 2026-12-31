/** A pass that can be opened and saved; in list view, only its stub. */
import { router } from "expo-router";
import { memo } from "react";
import { View } from "react-native";
import type { Hackathon, SourceConfig } from "../../../src/schema.ts";
import { count, Days, Opinion, Pass, whereWhen } from "./pass";
import { Icon, T, Tap } from "./ui";
import { Pop } from "@/motion";
import { radius, space, useColors } from "@/theme";

export const open = (id: string) => router.push({ pathname: "/event/[id]", params: { id } });

/** The bookmark over a picture: its own dark disc, so it shows on any artwork. */
export function SaveButton({ on, title, onPress, bare }: { on: boolean; title: string; onPress: () => void; bare?: boolean }) {
  const c = useColors();
  return (
    <Tap onPress={onPress} label={`${on ? "Remove" : "Save"} ${title}`} state={{ selected: on }} style={{ width: 48, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.full }}>
      <View style={{ width: 36, height: 36, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: bare ? "transparent" : on ? "#5746c6" : "rgba(14,14,16,0.62)", borderWidth: bare ? 0 : 1, borderColor: "rgba(255,255,255,0.28)" }}>
        <Pop when={on}>
          <Icon name="save" size={19} color={bare ? (on ? c.accent : c.muted) : "#ffffff"} fill={on ? (bare ? c.accent : "#ffffff") : "none"} />
        </Pop>
      </View>
    </Tap>
  );
}

type Props = { e: Hackathon; away?: number | undefined; fresh?: boolean; row?: boolean; level?: boolean; saved: boolean; onSave: (id: string) => void; platforms?: SourceConfig };

export const EventCard = memo(function EventCard({ e, away, fresh, row, saved, onSave }: Props) {
  const c = useColors();
  const label = `${e.title}. ${count(e).said}. ${whereWhen(e, away)}`;

  if (row)
    return (
      <View style={{ flexDirection: "row", alignItems: "center", borderRadius: radius.md, backgroundColor: c.card, boxShadow: c.low }}>
        <Tap flat onPress={() => open(e.id)} role="link" label={label} style={{ flex: 1, flexDirection: "row", gap: space.md, padding: space.sm, alignItems: "center", borderRadius: radius.md }}>
          <Days e={e} size={64} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="label" numberOfLines={2}>{e.title}</T>
            <T v="small" tone="muted" numberOfLines={1}>{whereWhen(e, away)}</T>
            <Opinion id={e.id} />
          </View>
        </Tap>
        <SaveButton bare on={saved} title={e.title} onPress={() => onSave(e.id)} />
      </View>
    );

  return (
    <View>
      <Tap onPress={() => open(e.id)} role="link" flat label={label} style={{ borderRadius: radius.lg }}>
        <Pass e={e} away={away} fresh={fresh} />
      </Tap>
      <View style={{ position: "absolute", top: 4, right: 4 }}>
        <SaveButton on={saved} title={e.title} onPress={() => onSave(e.id)} />
      </View>
    </View>
  );
});
