import { router } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { view } from "@web/view.ts";
import { Aurora } from "@/components/aurora";
import { EventList, PAD, PAGE } from "@/components/event-list";
import { Behind } from "@/components/glass";
import { Quiet } from "@/components/quiet";
import { Button, Icon, T } from "@/components/ui";
import { cleared, useData } from "@/data";
import { radius, space, useColors } from "@/theme";

export default function Saved() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { events, platforms, saved, ready, failed, refresh, canRemind, forget } = useData();
  const result = view(events, { ...cleared(), saved }, new Date(), platforms, Number.MAX_SAFE_INTEGER);
  const gone = saved.length - result.savedOpen;
  const clearClosed = () => forget(saved.filter((id) => !result.open.some((e) => e.id === id)));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Behind of="saved">
      <Aurora />
      <View style={{ paddingTop: inset.top + space.lg, paddingBottom: space.md, paddingHorizontal: PAD, width: "100%", maxWidth: PAGE, alignSelf: "center" }}>
        <T v="display" accessibilityRole="header">Saved</T>
      </View>
      <EventList
        events={ready ? result.events : []}
        header={
          result.total > 0 ? (
            <View style={{ gap: space.md, padding: space.lg, marginBottom: space.xs, borderRadius: radius.md, backgroundColor: c.soft }}>
              <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
                <Icon name="calendar" color={c.ink} />
                <T v="small" style={{ flex: 1 }}>
                  {canRemind ? "You get a reminder the day before each one closes." : "Reminders are off, so nothing will tell you before these close."}
                </T>
              </View>
              {gone > 0 && (
                <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
                  <T v="small" style={{ flex: 1 }}>{gone} more you saved {gone === 1 ? "has" : "have"} closed.</T>
                  <Button quiet small title="Clear" label="Clear the closed ones" onPress={clearClosed} />
                </View>
              )}
              {!canRemind && <Button title="Turn on in settings" onPress={() => router.navigate("/settings")} />}
            </View>
          ) : undefined
        }
        empty={
          !ready ? (failed ? <Quiet mood="offline" title="Cannot reach Hackzy" text="Check your connection, then try again." action="Try again" onPress={refresh} /> : <Quiet mood="find" title="Finding what you saved" />)
          : <Quiet mood="sleep" title={saved.length ? "Everything you saved has closed" : "Nothing saved yet"} text="Tap the bookmark on a hackathon to keep it here and be reminded before it closes." action="Find hackathons" onPress={() => router.navigate("/")} />
        }
      />
      </Behind>
    </View>
  );
}
