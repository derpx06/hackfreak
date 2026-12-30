/** A sheet over the page: from below on a phone, from the side on a tablet. It can be thrown away with a finger. */
import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, GestureHandlerRootView, usePanGesture } from "react-native-gesture-handler";
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { Snack } from "./snack";
import { useFrame } from "@/frame";
import { EASE, SPRING, useStill } from "@/motion";
import { space, useColors } from "@/theme";

const ROUND = 28;

/** `tall`: its height on a phone when it holds little. */
export function Sheet({ open, onClose, onBack, label, head, tall, children }: { open: boolean; tall?: number; onClose: () => void; onBack: () => void; label: string; head: ReactNode; children: ReactNode }) {
  const c = useColors();
  const calm = useStill();
  const inset = useSafeAreaInsets();
  const { height, wide } = useFrame();
  const size = wide ? 420 : Math.min(tall ?? Infinity, height * 0.82);
  // it stays drawn until it has left
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  const gone = useSharedValue(1);
  useEffect(() => {
    if (!shown) return;
    if (open) gone.set(calm ? 0 : withSpring(0, SPRING));
    else gone.set(withTiming(1, { duration: calm ? 0 : 220, easing: EASE }, () => scheduleOnRN(setShown, false)));
  }, [open, shown, calm, gone]);

  const pan = usePanGesture({
    enabled: !wide,
    activeOffsetY: [-8, 8],
    onUpdate: (e) => {
      // upwards there is nothing more to see, so it gives way only a little
      gone.set((e.translationY > 0 ? e.translationY : e.translationY / 8) / size);
    },
    onDeactivate: (e) => {
      if (e.velocityY > 700 || (e.translationY > size * 0.3 && e.velocityY > -200)) scheduleOnRN(onClose);
      else gone.set(withSpring(0, { ...SPRING, velocity: e.velocityY / size }));
    },
  });
  const place = useAnimatedStyle(() => ({ transform: [wide ? { translateX: gone.get() * size } : { translateY: gone.get() * size }] }));
  const dim = useAnimatedStyle(() => ({ opacity: 1 - Math.max(0, gone.get()) }));

  if (!shown) return null;
  return (
    <Modal visible transparent animationType="none" onRequestClose={onBack} statusBarTranslucent navigationBarTranslucent>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: "rgba(8,8,10,0.6)" }, dim]} />
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1, flexDirection: wide ? "row" : "column", justifyContent: "flex-end" }}>
          <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel={label} />
          <Animated.View accessibilityViewIsModal style={[{ backgroundColor: c.card, boxShadow: `${c.lift}, inset 0 1px 0 rgba(255,255,255,0.12)`, paddingBottom: inset.bottom + space.md, borderTopLeftRadius: ROUND }, wide ? { width: size, paddingTop: inset.top, borderBottomLeftRadius: ROUND } : { height: size, flexShrink: 1, borderTopRightRadius: ROUND }, place]}>
            <GestureDetector gesture={pan}>
              <View>
                {!wide && <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, marginTop: space.md, backgroundColor: c.line }} />}
                {head}
              </View>
            </GestureDetector>
            {children}
          </Animated.View>
        </KeyboardAvoidingView>
        <Snack over />
      </GestureHandlerRootView>
    </Modal>
  );
}
