/** Cards in as many columns as the space allows: one on a phone, two or three on a tablet. */
import { useEffect, useRef, useState, type ReactElement } from "react";
import { RefreshControl, View, type FlatList, type ScrollViewProps } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useScrollToTop } from "expo-router/react-navigation";
import { isNew } from "@web/view.ts";
import type { Hackathon } from "../../../src/schema.ts";
import { EventCard } from "./event-card";
import { useData } from "@/data";
import { useFrame } from "@/frame";
import { Enter } from "@/motion";
import { BAR, space, useColors } from "@/theme";

export const PAD = space.lg;
/** The widest the content gets, so that a big screen has margins and not stretched cards. */
export const PAGE = 1180;
export const RAIL = 92;

/** The room beside the side rail, before it has been measured. */
export function useRoom() {
  const { width, wide } = useFrame();
  const [measured, setMeasured] = useState(0);
  const room = measured || (wide ? width - RAIL : width);
  return { room, inner: Math.min(room, PAGE) - PAD * 2, onLayout: (e: { nativeEvent: { layout: { width: number } } }) => setMeasured(e.nativeEvent.layout.width) };
}

type Props = { events: Hackathon[]; distance?: Map<string, number>; header?: ReactElement; empty: ReactElement; onScroll?: ScrollViewProps["onScroll"]; top?: number; under?: number; turn?: string };

/** How much a list must leave free at its foot for the tab bar. A tablet has a rail instead. */
export function useFoot() {
  const { wide } = useFrame();
  const inset = useSafeAreaInsets();
  return wide ? space.xl : inset.bottom + BAR + space.lg;
}

export function EventList({ events, distance, header, empty, onScroll, top = 0, under = 0, turn = "" }: Props) {
  // `under`: how far the list reaches below the screen
  const foot = useFoot() + under;
  const list = useRef<FlatList<Hackathon>>(null);
  useScrollToTop(list);
  // another question is another list: it is read from the top (`turn` names the question)
  useEffect(() => list.current?.scrollToOffset({ offset: 0, animated: false }), [turn]);
  const c = useColors();
  const { room, inner, onLayout } = useRoom();
  const { events: all, platforms, saved, toggleSaved, rows, loading, refresh } = useData();
  const columns = inner >= 920 ? 3 : inner >= 500 ? 2 : 1;
  const gap = rows ? space.sm : space.lg;
  const cell = (inner - gap * (columns - 1)) / columns;
  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <Enter style={{ flex: 1 }}>
      <Animated.FlatList
        ref={list}
        key={columns}
        data={events}
        numColumns={columns}
        keyExtractor={(e) => e.id}
        extraData={[saved, rows, distance, cell]}
        contentContainerStyle={{ paddingHorizontal: Math.max(PAD, (room - PAGE) / 2 + PAD), paddingTop: top + space.sm, paddingBottom: foot, gap }}
        columnWrapperStyle={columns > 1 ? { gap } : undefined}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={6}
        windowSize={9}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={<RefreshControl progressViewOffset={top} refreshing={loading && all.length > 0} onRefresh={refresh} colors={[c.accent]} progressBackgroundColor={c.card} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        renderItem={({ item, index }) => (
          <View style={{ width: cell }}>
            <EventCard e={item} platforms={platforms} away={distance?.get(item.id)} fresh={isNew(item, all)} row={rows} saved={saved.includes(item.id)} onSave={toggleSaved} />
          </View>
        )}
      />
      </Enter>
    </View>
  );
}
