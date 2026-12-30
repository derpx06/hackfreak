import { useIsFocused } from "expo-router/react-navigation";
import { useEffect, useMemo, useState } from "react";
import { ScrollView, TextInput, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { applied, daysLeft, lastMinute, moment, QUICK, spotlight, view, type Query } from "@web/view.ts";
import { EventList, PAD, PAGE, useRoom } from "@/components/event-list";
import { Aurora } from "@/components/aurora";
import { Crew } from "@/components/crew";
import { Behind, Glass } from "@/components/glass";
import { FilterSheet, type Section } from "@/components/filter-sheet";
import { Quiet } from "@/components/quiet";
import { Reel } from "@/components/reel";
import { Chip, Icon, IconButton, Mark, T, Tap } from "@/components/ui";
import { useData } from "@/data";
import { useFrame } from "@/frame";
import { EASE, Glide, Pop, Spin } from "@/motion";
import { useNearMe } from "@/near-me";
import { font, radius, space, TABLET, useColors } from "@/theme";

// each one-tap filter has its own colour and sign
const STICKERS: Record<string, { icon: "globe" | "calendar" | "ticket" | "team" }> = {
  mode: { icon: "globe" }, closes: { icon: "calendar" }, fee: { icon: "ticket" }, team: { icon: "team" },
};

export default function Explore() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { room, onLayout } = useRoom();
  const data = useData();
  const { events, platforms, query, change, clear, saved, rows } = data;
  const near = useNearMe();
  const seen = useIsFocused();
  const [sheet, setSheet] = useState<Section | "list" | null>(null);
  const [typing, setTyping] = useState(false);
  const [art, setArt] = useState<string | null>(null);
  // the list starts below the whole header; the name and headline (`hero`) then leave with it, and the search stays
  const [top, setTop] = useState(0);
  const [hero, setHero] = useState(0);
  const tall = useSharedValue(0); // the same, for the drawing thread
  const y = useSharedValue(0);
  // while something is searched for the headline steps aside, wherever the list is
  const aside = useSharedValue(0);
  const searching = typing || query.q !== "";
  useEffect(() => {
    aside.set(withTiming(searching ? 1 : 0, { duration: 260, easing: EASE }));
  }, [searching, aside]);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.set(e.contentOffset.y);
  });
  const gone = useDerivedValue(() => Math.max(Math.min(Math.max(y.get(), 0), tall.get()), aside.get() * tall.get()));
  const headStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -gone.get() }] }));
  const heroStyle = useAnimatedStyle(() => ({ opacity: tall.get() ? 1 - Math.min(1, gone.get() / (tall.get() * 0.75)) : 1 }));
  // the glass comes in over the last stretch, just before the first card slides under it
  const glassStyle = useAnimatedStyle(() => ({ opacity: tall.get() ? Math.min(1, Math.max(0, (Math.max(y.get(), 0) - tall.get() * 0.6) / (tall.get() * 0.4))) : 0 }));
  const listStyle = useAnimatedStyle(() => ({ transform: [{ translateY: Math.min(Math.max(y.get(), 0), tall.get()) - gone.get() }] }));

  const result = useMemo(() => view(events, query, new Date(), platforms, Number.MAX_SAFE_INTEGER), [events, query, platforms]);
  const cities = useMemo(() => [...new Set(result.open.filter((e) => e.lat !== null && e.city).map((e) => e.city!))].sort(), [result.open]);
  const chosen = applied(query, platforms);
  const picked = chosen.filter((a) => a.key !== "q").length;
  const browsing = chosen.length === 0 && query.sort === "deadline";
  const spot = useMemo(() => spotlight(result.scope).slice(0, 10), [result.scope]);
  const week = result.scope.filter((e) => (daysLeft(lastMinute(e.registrationDeadline)) ?? Infinity) <= 7).length;
  const { short } = useFrame();
  const wide = room >= TABLET;
  const big = wide && !short;

  const nearMe = async () => {
    if (!(await near.find())) setSheet("distance");
  };
  const mine = result.located && query.near.includes(",");
  // a one-tap filter goes on, or comes off if it is on already
  const quick = QUICK.map(([key, value, label]) => {
    const on = key === "mode" ? query.mode.includes(value) : key === "fee" ? query.fee === value : String(query[key as "closes" | "team"]) === value;
    const patch: Partial<Query> = key === "mode" ? { mode: on ? query.mode.filter((m) => m !== value) : [...query.mode, value] } : key === "fee" ? { fee: on ? "" : value } : { [key]: on ? 0 : Number(value) };
    return { label, on, press: () => change(patch), ...(STICKERS[key] ?? STICKERS.mode!) };
  });

  const search = (
    <View style={{ flex: 1, flexDirection: "row", alignItems: "center", height: 56, paddingLeft: space.lg, paddingRight: space.xs, gap: space.sm, borderRadius: radius.full, backgroundColor: c.card, borderWidth: 1.5, borderColor: typing ? c.accent : c.line, boxShadow: c.low }}>
      <Icon name="search" size={18} color={typing ? c.accent : c.muted} />
      <TextInput value={query.q} onChangeText={(q) => change({ q: q.slice(0, 100) })} placeholder={room < 350 ? "Search" : "Search hackathons"} placeholderTextColor={c.muted} accessibilityLabel="Search by name, city or organiser" returnKeyType="search" onFocus={() => { setTyping(true); }} onBlur={() => { setTyping(false); }} style={{ flex: 1, minWidth: 0, height: 52, padding: 0, color: c.ink, fontFamily: font.body, fontSize: 16 }} />
      {query.q !== "" && <IconButton name="close" label="Clear the search" color={c.muted} size={40} onPress={() => change({ q: "" })} />}
      <Tap onPress={() => (mine ? near.measureFrom("") : nearMe())} label="Near me" state={{ busy: near.finding, selected: result.located }} style={{ height: 44, minWidth: 44, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", paddingHorizontal: wide ? 14 : 0, borderRadius: radius.full, backgroundColor: result.located ? c.accent : "transparent" }}>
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
    <View pointerEvents="none" style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
      <Mark size={28} />
      <T v="headline">Hackzy</T>
    </View>
  );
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
        // as wide as the screen, past the margins of the list
        <View style={{ alignSelf: "center" }}>
          <Reel events={spot} room={room} saved={saved} onSave={data.toggleSaved} onShow={setArt} />
        </View>
      )}
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <T v="headline" accessibilityRole="header">{result.total} {result.total === 1 ? "hackathon" : "hackathons"}</T>
          <T v="small" tone="muted">{result.located ? `Within ${query.within} km of ${mine ? "you" : result.place ?? query.near}` : query.world ? "Open worldwide" : "Open in India or online"}</T>
        </View>
        <View style={{ flexDirection: "row", padding: 4, borderRadius: radius.full, backgroundColor: c.raised }}>
          <Glide style={{ position: "absolute", top: 4, left: 4, width: 44, height: 40, borderRadius: radius.full, backgroundColor: c.card, boxShadow: c.low, transform: [{ translateX: rows ? 44 : 0 }] }} />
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
            {data.failed ? <Quiet mood="offline" title="Cannot reach Hackzy" text="Check your connection, then try again." action="Try again" onPress={data.refresh} /> : <Quiet mood="find" title="Finding hackathons" />}
          </View>
        ) : (
          <Animated.View style={[{ position: "absolute", top: 0, left: 0, right: 0, bottom: -hero }, listStyle]}>
          <EventList
            top={top}
            under={hero}
            turn={JSON.stringify(query)}
            events={result.events}
            distance={result.located ? result.distance : undefined}
            header={header}
            onScroll={onScroll}
            empty={result.abroad > 0
              ? <Quiet mood="find" title="Nothing in India or online" text={`Elsewhere in the world, ${result.abroad} ${result.abroad === 1 ? "fits" : "fit"}.`} action={`See ${result.abroad} worldwide`} onPress={() => change({ world: true })} />
              : <Quiet mood="lost" title="Nothing matches" text={result.located ? "Try a wider distance, or look at online ones." : "Try another word, or take a filter off."} action="Clear all filters" onPress={clear} />}
          />
          </Animated.View>
        )}
      </Behind>

      {/* the name and the headline leave as the list is read; search and filters stay, on glass */}
      {/* only what can be pressed takes a touch here, so that the list can be dragged from the headline too */}
      <Animated.View pointerEvents="box-none" onLayout={(x) => setTop(x.nativeEvent.layout.height)} style={[{ position: "absolute", top: 0, left: 0, right: 0, paddingTop: inset.top + space.sm, paddingBottom: space.md, gap: space.md }, headStyle]}>
        <Animated.View pointerEvents="none" style={[{ position: "absolute", top: hero, left: 0, right: 0, bottom: 0 }, glassStyle]}>
          <Glass of="explore" edge="bottom" />
        </Animated.View>
        <View pointerEvents="box-none" style={{ width: "100%", maxWidth: PAGE, alignSelf: "center", paddingHorizontal: PAD }}>
          <Animated.View pointerEvents="box-none" onLayout={(x) => { setHero(x.nativeEvent.layout.height); tall.set(x.nativeEvent.layout.height); }} style={[{ gap: space.md, paddingBottom: space.md }, heroStyle]}>
            {!short && brand}
            <View pointerEvents="box-none" style={{ flexDirection: "row", alignItems: "flex-end", gap: space.sm }}>
              <View pointerEvents="none" style={{ flex: 1 }}>
                <T v="display" accessibilityRole="header" accessibilityLiveRegion="polite" numberOfLines={2} style={{ fontSize: big ? 44 : short ? 28 : 32, lineHeight: big ? 48 : 35, minHeight: big ? 96 : short ? 35 : 70, letterSpacing: -1 }}>
                  {(!data.ready ? (data.failed ? "You are\noffline" : "Finding\nhackathons") : browsing ? `${week} close\nthis week` : `${result.total}\n${result.total === 1 ? "match" : "matches"}`).replace("\n", short ? " " : "\n")}
                </T>
                <T v="small" tone="muted">{!data.ready ? (data.failed ? "Nothing is saved on this phone yet" : "One moment") : browsing ? `out of ${result.open.length} you can still enter` : "with your filters on"}</T>
              </View>
              <Crew size={big ? 190 : short ? 96 : 112} paused={!seen} mood={data.loading ? "run" : data.failed ? "offline" : data.ready && result.total === 0 ? "lost" : "happy"} />
            </View>
          </Animated.View>
          <View style={{ flexDirection: "row" }}>{search}</View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: space.sm, paddingHorizontal: Math.max(PAD, (room - PAGE) / 2 + PAD) }}>
          {quick.map((q) => <Chip key={q.label} title={q.label} on={q.on} icon={q.icon} onPress={q.press} />)}
        </ScrollView>
      </Animated.View>

      <FilterSheet open={sheet} go={setSheet} facets={result.facets} total={result.total} cities={cities} nearMe={nearMe} problem={near.problem} measureFrom={near.measureFrom} />
    </View>
  );
}
