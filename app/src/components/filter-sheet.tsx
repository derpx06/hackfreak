/** Every filter in one sheet: a list of them first, then one to a screen, as on the website. */
import { useEffect, useMemo, useState } from "react";
import { FlatList, KeyboardAvoidingView, Modal, Pressable, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { applied, RADII, type Query, type view } from "@web/view.ts";
import { Button, Chip, Icon, IconButton, T, Tap } from "./ui";
import { useData } from "@/data";
import { tick } from "@/touch";
import { font, radius, space, TABLET, useColors } from "@/theme";

type Facets = ReturnType<typeof view>["facets"];
type Option = { label: string; on: boolean; count?: number; press: () => void; only?: boolean };
type Group = { legend?: string; find?: string; options: Option[] };
export type Section = "mode" | "city" | "state" | "distance" | "when" | "team" | "entry" | "topic" | "source" | "sort";
const SECTIONS: [Section, string, "globe" | "pin" | "map" | "locate" | "calendar" | "team" | "ticket" | "spark" | "layers" | "sort"][] = [
  ["mode", "Mode", "globe"], ["city", "City", "pin"], ["state", "State", "map"], ["distance", "Distance", "locate"], ["when", "Dates", "calendar"],
  ["team", "Team", "team"], ["entry", "Entry", "ticket"], ["topic", "Theme", "spark"], ["source", "Platform", "layers"], ["sort", "Sort", "sort"],
];
const SORTS = [["deadline", "Deadline, soonest first"], ["starts", "Start date"], ["new", "Newly added"], ["near", "Nearest to me"]] as const;

type Props = { open: Section | "list" | null; go: (to: Section | "list" | null) => void; facets: Facets; total: number; cities: string[]; nearMe: () => void; problem: string | null };

function groups(section: Section, query: Query, change: (p: Partial<Query>) => void, facets: Facets, cities: string[], nearMe: () => void, measureFrom: (near: string) => void): Group[] {
  const many = (key: "mode" | "city" | "state" | "source" | "topic", find?: string): Group => ({
    ...(find && { find }),
    options: facets[key].map((o) => ({ label: o.label, on: o.on, count: o.count, press: () => change({ [key]: o.on ? query[key].filter((v) => v !== o.value) : [...query[key], o.value] }) })),
  });
  const one = <K extends keyof Query>(key: K, legend: string, choices: (readonly [Query[K], string])[]): Group => ({
    legend,
    options: choices.map(([value, label]) => ({ label, only: true, on: query[key] === value, press: () => change({ [key]: value }) })),
  });
  const yes = (key: "world" | "fresh" | "prize" | "open", label: string): Option => ({ label, on: query[key], press: () => change({ [key]: !query[key] }) });
  switch (section) {
    case "mode":
      return [many("mode"), { legend: "Where to look", options: [yes("world", "Worldwide, not only India and online")] }];
    case "city":
      return [many("city", "Find a city")];
    case "state":
      return [many("state", "Find a state")];
    case "topic":
      return [{ ...many("topic"), legend: "Themes are read from the event's name." }];
    case "source":
      return [many("source", "Find a platform")];
    case "distance":
      return [
        one("within", "No further than", RADII.map((r) => [r, `${r} km`])),
        {
          legend: "Measure from",
          find: "Find a city",
          options: [
            { label: "Anywhere", only: true, on: !query.near, press: () => measureFrom("") },
            { label: "My location", only: true, on: query.near.includes(","), press: nearMe },
            ...cities.map((c) => ({ label: c, only: true, on: query.near === c, press: () => measureFrom(c) })),
          ],
        },
      ];
    case "when":
      return [
        one("closes", "Registration closes", [[0, "Any time"], [3, "Within 3 days"], [7, "Within a week"], [30, "Within a month"]]),
        one("starts", "Event starts", [[0, "Any time"], [7, "Within a week"], [30, "Within a month"], [90, "Within 3 months"]]),
        { legend: "New", options: [yes("fresh", "Added in the last 3 days")] },
      ];
    case "team":
      return [one("team", "How many of you are there?", [[0, "Any number"], [1, "Just me"], [2, "2"], [3, "3"], [4, "4"], [5, "5"], [6, "6"]])];
    case "entry":
      return [one("fee", "Entry", [["", "Free or paid"], ["free", "Free"], ["paid", "Paid"]]), { options: [yes("prize", "Has an announced prize"), yes("open", "Hide school-only events")] }];
    case "sort":
      return [{ legend: "Order by", options: SORTS.map(([value, label]) => ({ label, only: true, on: query.sort === value, press: () => (value === "near" && !query.near ? nearMe() : change({ sort: value })) })) }];
  }
}

/** The box or dot that says whether a choice is on, and whether others can be on with it. */
function Tick({ on, round }: { on: boolean; round: boolean }) {
  const c = useColors();
  return (
    <View style={{ width: 22, height: 22, borderRadius: round ? 11 : 6, borderWidth: 2, alignItems: "center", justifyContent: "center", borderColor: on ? c.accent : c.muted, backgroundColor: on && !round ? c.accent : "transparent" }}>
      {on && (round ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent }} /> : <Icon name="check" size={16} color={c.accentInk} />)}
    </View>
  );
}

export function FilterSheet({ open, go, facets, total, cities, nearMe, problem, measureFrom }: Props & { measureFrom: (near: string) => void }) {
  const c = useColors();
  const { width, height } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  const { query, change, clear, remove, platforms } = useData();
  const [find, setFind] = useState("");
  useEffect(() => setFind(""), [open]);
  const wide = width >= TABLET;
  const chosen = applied(query, platforms);
  const section = open && open !== "list" ? SECTIONS.find(([key]) => key === open)! : null;

  const rows = useMemo(() => {
    if (!open || open === "list") return [];
    return groups(open, query, change, facets, cities, nearMe, measureFrom).flatMap((g) => {
      const wanted = g.find && find ? g.options.filter((o) => o.label.toLowerCase().includes(find.toLowerCase())) : g.options;
      return [...(g.legend ? [{ legend: g.legend }] : []), ...wanted.map((option) => ({ option }))];
    });
  }, [open, query, change, facets, cities, nearMe, measureFrom, find]);
  const searchable = open && open !== "list" ? groups(open, query, change, facets, cities, nearMe, measureFrom).find((g) => g.find)?.find : undefined;

  const line = { minHeight: 56, flexDirection: "row" as const, alignItems: "center" as const, gap: space.lg, paddingHorizontal: space.xl };
  return (
    <Modal visible={open !== null} transparent animationType={wide ? "fade" : "slide"} onRequestClose={() => go(section ? "list" : null)} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, flexDirection: wide ? "row" : "column", justifyContent: "flex-end", backgroundColor: "rgba(10,8,24,0.45)" }}>
        <Pressable style={{ flex: 1 }} onPress={() => go(null)} accessibilityLabel="Close filters" />
        <View accessibilityViewIsModal style={[{ backgroundColor: c.card, paddingBottom: inset.bottom + space.md }, wide ? { width: 420, paddingTop: inset.top, borderTopLeftRadius: 28, borderBottomLeftRadius: 28 } : { height: height * 0.82, borderTopLeftRadius: 28, borderTopRightRadius: 28 }]}>
          {!wide && <View style={{ alignSelf: "center", width: 36, height: 4, borderRadius: 2, marginTop: space.md, backgroundColor: c.line }} />}
          <View style={{ flexDirection: "row", alignItems: "center", minHeight: 64, paddingHorizontal: space.sm }}>
            {section ? <IconButton name="back" label="Back to all filters" onPress={() => go("list")} /> : <View style={{ width: space.lg }} />}
            <T v="headline" style={{ flex: 1, paddingLeft: section ? space.xs : 0 }} accessibilityRole="header">{section ? section[1] : "Filters"}</T>
            <IconButton name="close" label="Close filters" onPress={() => go(null)} />
          </View>

          {open === "distance" && problem && <T v="small" tone="urgent" style={{ paddingHorizontal: space.xl, paddingBottom: space.sm }}>{problem}</T>}

          {section && searchable && (
            <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, marginHorizontal: space.lg, marginBottom: space.sm, paddingHorizontal: space.lg, borderRadius: radius.full, backgroundColor: c.raised }}>
              <Icon name="search" size={16} color={c.muted} />
              <TextInput value={find} onChangeText={setFind} placeholder={searchable} placeholderTextColor={c.muted} accessibilityLabel={searchable} style={{ flex: 1, minWidth: 0, minHeight: 52, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
            </View>
          )}

          {section ? (
            <FlatList
              style={{ flex: 1 }}
              data={rows}
              keyboardShouldPersistTaps="handled"
              keyExtractor={(_, i) => String(i)}
              renderItem={({ item }) =>
                "legend" in item ? (
                  <T v="small" tone="muted" style={{ paddingHorizontal: space.xl, paddingTop: space.xl, paddingBottom: space.sm }}>{item.legend}</T>
                ) : (
                  <Tap flat onPress={() => (tick(), item.option.press())} role={item.option.only ? "radio" : "checkbox"} state={{ checked: item.option.on }} style={line}>
                    <Tick on={item.option.on} round={!!item.option.only} />
                    <T v={item.option.on ? "label" : "body"} style={{ flex: 1 }}>{item.option.label}</T>
                    {item.option.count !== undefined && <T v="small" tone="muted">{item.option.count}</T>}
                  </Tap>
                )
              }
              ListEmptyComponent={<T tone="muted" style={{ padding: space.xl }}>Nothing to choose here.</T>}
            />
          ) : (
            <FlatList
              style={{ flex: 1 }}
              data={SECTIONS}
              keyExtractor={([key]) => key}
              ListHeaderComponent={
                chosen.length ? (
                  <View style={{ marginHorizontal: space.lg, marginBottom: space.sm, padding: space.lg, gap: space.md, borderRadius: radius.md, backgroundColor: c.raised }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
                      <T v="label">Applied</T>
                      <Tap onPress={clear} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: space.md, borderRadius: radius.sm }}><T v="label" tone="accent">Clear all</T></Tap>
                    </View>
                    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                      {chosen.map((a) => <Chip key={`${a.key}:${a.value ?? ""}`} title={a.label} remove onPress={() => remove(a)} />)}
                    </View>
                  </View>
                ) : undefined
              }
              renderItem={({ item: [key, title, icon] }) => {
                const said = key === "sort" ? SORTS.find(([v]) => v === query.sort)![1] : chosen.filter((a) => a.by === key || (key === "mode" && a.by === "world")).map((a) => a.label).join(", ");
                return (
                  <Tap flat onPress={() => go(key)} style={[line, { minHeight: 68 }]}>
                    <View style={{ width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: c.raised }}>
                      <Icon name={icon} color={c.accent} size={19} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T v="label">{title}</T>
                      {said ? <T v="small" tone="accent" numberOfLines={1}>{said}</T> : null}
                    </View>
                    <View style={{ transform: [{ rotate: "180deg" }] }}><Icon name="back" size={16} color={c.muted} /></View>
                  </Tap>
                );
              }}
            />
          )}
          <Button title={`Show ${total} ${total === 1 ? "hackathon" : "hackathons"}`} onPress={() => go(null)} style={{ marginHorizontal: space.lg, marginTop: space.md }} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
