/** Cards in as many columns as the space allows: one on a phone, two or three on a tablet. */
import { useRef, useState, type ReactElement } from "react";
import { FlatList, RefreshControl, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useScrollToTop } from "expo-router/react-navigation";
import { isNew } from "@web/view.ts";
import type { Hackathon } from "../../../src/schema.ts";
import { EventCard } from "./event-card";
import { useData } from "@/data";
import { Enter } from "@/motion";
import { BAR, space, TABLET, useColors } from "@/theme";

export const PAD = space.lg;
/** The widest the content gets, so that a big screen has margins and not stretched cards. */
export const PAGE = 1180;
export const RAIL = 92;

/** The room beside the side rail, before it has been measured. */
export function useRoom() {
  const { width } = useWindowDimensions();
  const [measured, setMeasured] = useState(0);
  const room = measured || (width >= TABLET ? width - RAIL : width);
  return { room, inner: Math.min(room, PAGE) - PAD * 2, onLayout: (e: { nativeEvent: { layout: { width: number } } }) => setMeasured(e.nativeEvent.layout.width) };
}

type Props = { events: Hackathon[]; distance?: Map<string, number>; header?: ReactElement; empty: ReactElement; onScrolled?: (y: number) => void; top?: number };

/** How much a list must leave free at its foot for the floating tab bar. A tablet has a rail instead. */
export function useFoot() {
  const { width } = useWindowDimensions();
  const inset = useSafeAreaInsets();
  return width >= TABLET ? space.xl : inset.bottom + BAR.gap + BAR.height + space.lg;
}

export function EventList({ events, distance, header, empty, onScrolled, top = 0 }: Props) {
  const foot = useFoot();
  const list = useRef<FlatList<Hackathon>>(null);
  useScrollToTop(list);
  const c = useColors();
  const { room, inner, onLayout } = useRoom();
  const { events: all, platforms, saved, toggleSaved, rows, loading, refresh } = useData();
  const columns = inner >= 920 ? 3 : inner >= 500 ? 2 : 1;
  const gap = rows ? space.sm : space.lg;
  const cell = (inner - gap * (columns - 1)) / columns;
  return (
    <View style={{ flex: 1 }} onLayout={onLayout}>
      <FlatList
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
        onScroll={onScrolled && ((e) => onScrolled(e.nativeEvent.contentOffset.y))}
        scrollEventThrottle={32}
        refreshControl={<RefreshControl progressViewOffset={top} refreshing={loading && all.length > 0} onRefresh={refresh} colors={[c.accent]} progressBackgroundColor={c.card} />}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        renderItem={({ item, index }) => (
          // only the first screenful arrives one after another: the rest is simply there when scrolled to
          <Enter order={Math.min(index, 6)} from={index < 6 ? 18 : 0} style={{ width: cell }}>
            <EventCard e={item} platforms={platforms} away={distance?.get(item.id)} fresh={isNew(item, all)} row={rows} level={columns > 1} saved={saved.includes(item.id)} onSave={toggleSaved} />
          </Enter>
        )}
      />
    </View>
  );
}
