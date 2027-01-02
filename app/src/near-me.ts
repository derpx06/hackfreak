/** "Near me": one rough position, rounded to about a kilometre, that stays on the phone. */
import * as Location from "expo-location";
import { useCallback, useState } from "react";
import { Alert, Linking, Platform } from "react-native";
import { RADII, view } from "@web/view.ts";
import { useData } from "./data";

const within = <V,>(ms: number, work: Promise<V>) => Promise.race([work, new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), ms))]);
const HOUR = 3_600_000;

/** "lat,lng", or in plain words why not and what to do. */
export async function locate(): Promise<{ at: string } | { why: string }> {
  const here = ({ coords: p }: Location.LocationObject) => ({ at: `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}` });
  try {
    const may = await Location.requestForegroundPermissionsAsync();
    if (!may.granted) {
      // Android asks only twice; after that only its settings can change the answer
      if (!may.canAskAgain) Alert.alert("Hackzy may not use your location", "To see what is near you, open Permissions in the settings and allow Location.", [{ text: "Not now", style: "cancel" }, { text: "Open settings", onPress: () => Linking.openSettings().catch(() => {}) }]);
      return { why: "Allow location to see what is near you, or pick a city." };
    }
    // for "within 100 km" the last hour is as good as now, and answers at once
    const recent = await Location.getLastKnownPositionAsync({ maxAge: HOUR }).catch(() => null);
    if (recent) return here(recent);
    // switched off on the whole phone: Android's own question switches it on, however long the person reads it
    if (Platform.OS === "android") await Location.enableNetworkProviderAsync().catch(() => {});
    if (!(await Location.hasServicesEnabledAsync())) return { why: "Location is switched off on your phone. Switch it on, or pick a city." };
    // indoors a first answer can take a while; one from today is better than none
    const now = await within(20_000, Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced, mayShowUserSettingsDialog: false })).catch(() => Location.getLastKnownPositionAsync({ maxAge: 24 * HOUR }));
    if (now) return here(now);
  } catch (e) {
    console.warn(`no location: ${(e as Error).message}`);
  }
  return { why: "Your phone could not tell where you are. Try again, or pick a city." };
}

/** The name of the city the phone is in. The phone's own maps answer this; we are not told where it is. */
export async function cityHere(): Promise<{ city: string } | { why: string }> {
  const place = await locate();
  if ("why" in place) return place;
  const [latitude, longitude] = place.at.split(",").map(Number) as [number, number];
  const [found] = await within(10_000, Location.reverseGeocodeAsync({ latitude, longitude })).catch(() => []);
  const city = found?.city ?? found?.subregion ?? found?.district;
  return city ? { city } : { why: "Your city could not be looked up. Please type it." };
}

export function useNearMe() {
  const { events, platforms, query, change } = useData();
  const [finding, setFinding] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const measureFrom = useCallback(
    (near: string) => {
      if (!near) return change({ near: "", sort: "deadline" });
      // nothing within 100 km is a dead end: look further until there is something
      const within = RADII.filter((r) => r >= 100).find((r) => view(events, { ...query, near, within: r }, new Date(), platforms).total > 0) ?? 100;
      change({ near, within, sort: "near" });
    },
    [events, platforms, query, change],
  );

  const find = useCallback(async () => {
    setProblem(null);
    setFinding(true);
    const place = await locate();
    setFinding(false);
    if ("why" in place) setProblem(place.why);
    else measureFrom(place.at);
    return "at" in place;
  }, [measureFrom]);

  return { find, measureFrom, finding, problem };
}
