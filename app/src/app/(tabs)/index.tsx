import { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Appearance, ScrollView, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { applied, daysLeft, lastMinute, moment, QUICK, spotlight, view, type Query } from "@web/view.ts";
import { EventList, PAD, PAGE, useRoom } from "@/components/event-list";
import { Aurora } from "@/components/aurora";
import { Crew } from "@/components/crew";
import { Deck } from "@/components/deck";
import { open } from "@/components/event-card";
import { Behind, Glass } from "@/components/glass";
import { FilterSheet, type Section } from "@/components/filter-sheet";
import { count, Days } from "@/components/pass";
import { Quiet } from "@/components/quiet";
import { Chip, Icon, IconButton, Mark, T, Tap } from "@/components/ui";
import { useData } from "@/data";
import { ease, Pop, shuffle, Spin } from "@/motion";
import { useNearMe } from "@/near-me";
import { write } from "@/store";
import { font, radius, space, stub, TABLET, useColors } from "@/theme";

// each one-tap filter has its own colour and sign
const STICKERS: Record<string, { icon: "globe" | "calendar" | "ticket" | "team"; tint: readonly [string, string] }> = {
  mode: { icon: "globe", tint: stub.later }, closes: { icon: "calendar", tint: stub.now }, fee: { icon: "ticket", tint: stub.free }, team: { icon: "team", tint: stub.soon },
};

export default function Explore() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { room, inner, onLayout } = useRoom();
  const data = useData();
  const { events, platforms, query, change, clear, saved, rows } = data;
  const near = useNearMe();
  const [sheet, setSheet] = useState<Section | "list" | null>(null);
  const [typing, setTyping] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [art, setArt] = useState<string | null>(null);
  // the list starts below the header at its full height, and slides under it from there
  const [top, setTop] = useState(0);
  const thumb = useRef(new Animated.Value(rows ? 1 : 0)).current;
  useEffect(() => {
    ease(thumb, rows ? 1 : 0).start();
  }, [rows, thumb]);

  const result = useMemo(() => view(events, query, new Date(), platforms, Number.MAX_SAFE_INTEGER), [events, query, platforms]);
  const cities = useMemo(() => [...new Set(result.open.filter((e) => e.lat !== null && e.city).map((e) => e.city!))].sort(), [result.open]);
  const chosen = applied(query, platforms);
  const picked = chosen.filter((a) => a.key !== "q").length;
  const browsing = chosen.length === 0 && query.sort === "deadline";
  const spot = useMemo(() => spotlight(result.scope).slice(0, 10), [result.scope]);
  const week = result.scope.filter((e) => (daysLeft(lastMinute(e.registrationDeadline)) ?? Infinity) <= 7).length;
  const wide = room >= TABLET;
  // on a phone the name makes way for the list once it is being read; two thresholds, so it cannot flicker
  const scroll = (y: number) => {
    const next = y > 120 ? true : y < 10 ? false : scrolled;
    if (next === scrolled || typing) return;
    shuffle();
    setScrolled(next);
  };

  const nearMe = async () => {
    if (!(await near.find())) setSheet("distance");
  };
  // a one-tap filter goes on, or comes off if it is on already
  const quick = QUICK.map(([key, value, label]) => {
    const on = key === "mode" ? query.mode.includes(value) : key === "fee" ? query.fee === value : String(query[key as "closes" | "team"]) === value;
    const patch: Partial<Query> = key === "mode" ? { mode: on ? query.mode.filter((m) => m !== value) : [...query.mode, value] } : key === "fee" ? { fee: on ? "" : value } : { [key]: on ? 0 : Number(value) };
    return { label, on, press: () => change(patch), ...(STICKERS[key] ?? STICKERS.mode!) };
  });
  const flip = () => {
    const next = c.dark ? "light" : "dark";
    write("theme", next);
    Appearance.setColorScheme(next);
  };

  const search = (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", height: 56, paddingLeft: space.lg, paddingRight: space.xs, gap: space.sm, borderRadius: radius.full, backgroundColor: c.card, borderWidth: 1.5, borderColor: typing ? c.accent : c.line }}>
      <Icon name="search" size={18} color={typing ? c.accent : c.muted} />
      <TextInput value={query.q} onChangeText={(q) => change({ q: q.slice(0, 100) })} placeholder={room < 350 ? "Search" : "Search hackathons"} placeholderTextColor={c.muted} accessibilityLabel="Search by name, city or organiser" returnKeyType="search" onFocus={() => { shuffle(); setTyping(true); }} onBlur={() => { shuffle(); setTyping(false); }} style={{ flex: 1, minWidth: 0, height: 52, padding: 0, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
      {query.q !== "" && <IconButton name="close" label="Clear the search" color={c.muted} size={40} onPress={() => change({ q: "" })} />}
      <Tap onPress={nearMe} label="Near me" state={{ busy: near.finding, selected: result.located }} style={{ height: 44, minWidth: 44, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", paddingHorizontal: wide ? 14 : 0, borderRadius: radius.full, backgroundColor: result.located ? c.accent : "transparent" }}>
        <Spin on={near.finding}>
          <Icon name="locate" color={result.located ? c.accentInk : c.accent} />
        </Spin>
        {wide && <T v="label" style={{ color: result.located ? c.accentInk : c.accent }}>{near.finding ? "Finding you" : "Near me"}</T>}
      </Tap>
      <View>
        <IconButton name="sliders" label={picked ? `Filters, ${picked} applied` : "Filters"} bg={picked ? c.soft : undefined} size={48} onPress={() => setSheet("list")} />
        {picked > 0 && (
          <View pointerEvents="none" style={{ position: "absolute", top: 2, right: 2 }}>
            <Pop when={picked}>
              <View style={{ minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, alignItems: "center", justifyContent: "center", backgroundColor: c.accent }}>
                <T v="tiny" style={{ color: c.accentInk, lineHeight: 13 }}>{picked}</T>
              </View>
            </Pop>
          </View>
        )}
      </View>
    </View>
  );
  const brand = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Mark size={28} />
      <T v="headline">Hackzy</T>
    </View>
  );
  const theme = (
    <Pop when={c.dark} turn>
      <IconButton name={c.dark ? "sun" : "moon"} label={c.dark ? "Use the light theme" : "Use the dark theme"} color={c.muted} onPress={flip} />
    </Pop>
  );

  // beside the deck on a wide screen, the next few in line
  const beside = inner >= 760;
  const deck = beside ? Math.min(420, inner * 0.52) : Math.min(inner, 420);
  const header = (
    <View style={{ gap: space.xl, marginBottom: space.xs }}>
      {(near.problem || (data.failed && events.length > 0) || chosen.length > 0 || result.located) && (
        <View style={{ gap: space.sm }}>
          {near.problem && <T v="small" tone="urgent">{near.problem}</T>}
          {data.failed && events.length > 0 && <T v="small" tone="muted">No connection. Showing the list{data.updatedAt ? ` of ${moment(data.updatedAt)}` : " saved on this phone"}. Pull down to try again.</T>}
          {chosen.length > 0 && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, alignItems: "center" }}>
              {chosen.map((a) => <Chip key={`${a.key}:${a.value ?? ""}`} title={a.label} remove onPress={() => data.remove(a)} />)}
              <Tap onPress={clear} style={{ minHeight: 40, justifyContent: "center", paddingHorizontal: space.sm, borderRadius: radius.sm }}><T v="label" tone="accent">Clear all</T></Tap>
            </View>
          )}
          {result.located && (
            <T v="small" tone="muted">Online events are not tied to a place, so they are left out. Distances are approximate.{result.unplaced > 0 ? ` ${result.unplaced} in-person ${result.unplaced === 1 ? "event has" : "events have"} no known location.` : ""}</T>
          )}
        </View>
      )}
      {browsing && spot.length >= 3 && (
        <View style={{ gap: space.md }}>
          <View style={{ flexDirection: "row", gap: space.xl, justifyContent: beside ? "flex-start" : "center" }}>
            <Deck events={spot} width={deck} saved={saved} onSave={data.toggleSaved} onShow={setArt} />
            {beside && (
              <View style={{ flex: 1, gap: space.sm }}>
                {spot.slice(1, 5).map((e) => (
                  <Tap key={e.id} flat onPress={() => open(e.id)} role="link" label={`${e.title}. ${count(e).said}`} style={{ flexDirection: "row", gap: space.md, alignItems: "center", padding: space.sm, borderRadius: radius.md, backgroundColor: c.card }}>
                    <Days e={e} size={60} />
                    <View style={{ flex: 1 }}>
                      <T v="label" numberOfLines={2}>{e.title}</T>
                      <T v="small" tone="muted" numberOfLines={1}>{count(e).said}</T>
                    </View>
                  </Tap>
                ))}
              </View>
            )}
          </View>
        </View>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <T v="headline" accessibilityRole="header">{result.total} {result.total === 1 ? "hackathon" : "hackathons"}</T>
          <T v="small" tone="muted">{result.located ? `Within ${query.within} km of you` : query.world ? "Open worldwide" : "Open in India or online"}</T>
        </View>
        <View style={{ flexDirection: "row", padding: 4, borderRadius: radius.full, backgroundColor: c.raised }}>
          <Animated.View style={{ position: "absolute", top: 4, left: 4, width: 44, height: 40, borderRadius: radius.full, backgroundColor: c.card, transform: [{ translateX: thumb.interpolate({ inputRange: [0, 1], outputRange: [0, 44] }) }] }} />
          {([["grid", false, "Grid"], ["list", true, "List"]] as const).map(([icon, value, label]) => (
            <Tap key={icon} onPress={() => data.showRows(value)} label={label} state={{ selected: rows === value }} style={{ width: 44, height: 40, borderRadius: radius.full, alignItems: "center", justifyContent: "center" }}>
              <Icon name={icon} size={18} color={rows === value ? c.accent : c.muted} />
            </Tap>
          ))}
        </View>
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }} onLayout={onLayout}>
      <Behind of="explore">
        <Aurora art={browsing ? art : null} />
        {!data.ready ? (
          <View style={{ paddingTop: top }}>
            {data.failed ? <Quiet mood="lost" title="Cannot reach Hackzy" text="Check your connection, then try again." action="Try again" onPress={data.refresh} /> : <Quiet mood="run" title="Finding hackathons" />}
          </View>
        ) : (
          <EventList
            top={top}
            events={result.events}
            distance={result.located ? result.distance : undefined}
            header={header}
            onScrolled={scroll}
            empty={<Quiet mood="lost" title="Nothing matches" text="Try another word, or take a filter off." action="Clear all filters" onPress={clear} />}
          />
        )}
      </Behind>

      {/* search and filters stay put; the name and the headline make way once the list is being read */}
      <View onLayout={(x) => !scrolled && setTop(x.nativeEvent.layout.height)} style={{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: inset.top + space.sm, paddingBottom: space.md, gap: space.md, borderBottomWidth: 1, borderColor: scrolled ? c.edge : "transparent" }}>
        {(scrolled || typing || query.q !== "") && <Glass of="explore" />}
        <View style={{ width: "100%", maxWidth: PAGE, alignSelf: "center", paddingHorizontal: PAD, gap: space.md }}>
          {!scrolled && !typing && query.q === "" && (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                {brand}
                {theme}
              </View>
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
                <View style={{ flex: 1 }}>
                  <T v="display" accessibilityRole="header" accessibilityLiveRegion="polite" style={{ fontSize: wide ? 44 : 32, lineHeight: wide ? 48 : 35, letterSpacing: -1 }}>
                    {!data.ready ? "Finding\nhackathons" : browsing ? `${week} close\nthis week` : `${result.total} ${result.total === 1 ? "match" : "matches"}`}
                  </T>
                  <T v="small" tone="muted">{!data.ready ? (data.failed ? "No connection" : "One moment") : browsing ? `out of ${result.open.length} you can still enter` : "with your filters on"}</T>
                </View>
                <Crew size={wide ? 190 : 112} mood={data.loading ? "run" : data.ready && result.total === 0 ? "lost" : "happy"} />
              </View>
            </>
          )}
          <View style={{ flexDirection: "row" }}>{search}</View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm, paddingHorizontal: Math.max(PAD, (room - PAGE) / 2 + PAD) }}>
          {quick.map((q) => <Chip key={q.label} title={q.label} on={q.on} icon={q.icon} tint={q.tint} onPress={q.press} />)}
        </ScrollView>
      </View>

      <FilterSheet open={sheet} go={setSheet} facets={result.facets} total={result.total} cities={cities} nearMe={nearMe} problem={near.problem} measureFrom={near.measureFrom} />
    </View>
  );
}
