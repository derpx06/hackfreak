import { useWindowDimensions } from "react-native";
import { useSafeAreaFrame } from "react-native-safe-area-context";
import { TABLET } from "./theme";

/**
 * The window as it is drawn, and what fits in it. The size React Native reports can be stale after a resize,
 * so the drawn one comes first; a browser never tells that one.
 */
export function useFrame() {
  const drawn = useSafeAreaFrame();
  const told = useWindowDimensions();
  const width = drawn.width || told.width;
  const height = drawn.height || told.height;
  /** `wide`: room for a rail and side panels. `short`: a phone on its side, where height is what is scarce. */
  return { width, height, wide: width >= TABLET, short: height < 500 };
}
