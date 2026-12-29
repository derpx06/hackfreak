/** "Near me": one rough position, rounded to about a kilometre, that stays on the phone. */
import * as Location from "expo-location";
import { useCallback, useState } from "react";
import { RADII, view } from "@web/view.ts";
import { useData } from "./data";

/** "lat,lng", or nothing when the phone will not say. */
export async function locate(): Promise<string | null> {
  try {
    const { granted } = await Location.requestForegroundPermissionsAsync();
    if (!granted) return null;
    const last = await Location.getLastKnownPositionAsync({ maxAge: 600_000 });
    const at = last ?? (await Promise.race([Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }), new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 10_000))]));
    return `${at.coords.latitude.toFixed(2)},${at.coords.longitude.toFixed(2)}`;
  } catch {
    return null;
  }
}

/** The name of the city the phone is in, or nothing. The phone's own maps answer this; we are not told where it is. */
export async function cityHere(): Promise<string | null> {
  const at = await locate();
  if (!at) return null;
  const [latitude, longitude] = at.split(",").map(Number) as [number, number];
  const found = await Location.reverseGeocodeAsync({ latitude, longitude }).catch(() => []);
  return found[0]?.city ?? found[0]?.district ?? null;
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
    const at = await locate();
    setFinding(false);
    if (at) measureFrom(at);
    else setProblem("Your location is not available. Pick a city instead.");
    return at !== null;
  }, [measureFrom]);

  return { find, measureFrom, finding, problem };
}
