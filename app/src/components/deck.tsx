/**
 * Closing soon as a stack of passes that deals itself: the top one slides off every few seconds.
 * A finger on it holds it still, and a flick either way moves on sooner. The bookmark saves.
 */
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Animated, PanResponder, View } from "react-native";
import type { Hackathon } from "../../../src/schema.ts";
import { open, SaveButton } from "./event-card";
import { count, Pass, whereWhen } from "./pass";
import { Tap } from "./ui";
import { ease, useStill } from "@/motion";
import { radius, space, useColors } from "@/theme";

// wide artwork keeps the stub, the part that matters, on a phone's first screen
const RATIO = 2;

/** How long each pass stays on top. */
const STAYS = 3200;

type Fling = (way: 1 | -1) => void;

/** One pass in the stack. `depth` 0 is on top. */
function Card({ e, depth, width, saved, onSave, onGone, thrower }: { e: Hackathon; depth: number; width: number; saved: boolean; onSave: (id: string) => void; onGone: () => void; thrower: { current: Fling | null } }) {
  const drag = useRef(new Animated.ValueXY()).current;
  const place = useRef(new Animated.Value(depth)).current;
  const calm = useStill();
  useEffect(() => {
    Animated.spring(place, { toValue: depth, bounciness: calm ? 0 : 9, speed: 14, useNativeDriver: true }).start();
  }, [depth, place, calm]);

  const now = useRef({ depth, width });
  now.current = { depth, width };
  const fling: Fling = (way) => ease(drag.x, way * now.current.width * 1.4, calm ? 0 : 320).start(({ finished }) => finished && onGone());
  const latest = useRef(fling);
  latest.current = fling;
  if (depth === 0) thrower.current = fling;

  const pan = useMemo(() => {
    // sideways is ours; up and down stays with the list
    const sideways = (_: unknown, g: { dx: number; dy: number }) => now.current.depth === 0 && Math.abs(g.dx) > 8 && Math.abs(g.dx) > Math.abs(g.dy) * 1.4;
    return PanResponder.create({
      onMoveShouldSetPanResponder: sideways,
      onMoveShouldSetPanResponderCapture: sideways,
      onPanResponderMove: (_, g) => drag.setValue({ x: g.dx, y: g.dy * 0.2 }),
      onPanResponderTerminationRequest: () => false,
      onPanResponderRelease: (_, g) => {
        if (Math.abs(g.dx) > now.current.width * 0.28 || Math.abs(g.vx) > 0.8) return latest.current(g.dx > 0 ? 1 : -1);
        Animated.spring(drag, { toValue: { x: 0, y: 0 }, bounciness: 10, useNativeDriver: true }).start();
      },
      onPanResponderTerminate: () => Animated.spring(drag, { toValue: { x: 0, y: 0 }, useNativeDriver: true }).start(),
    });
  }, [drag]);

  return (
    <Animated.View
      {...pan.panHandlers}
      pointerEvents={depth === 0 ? "auto" : "none"}
      accessibilityElementsHidden={depth !== 0}
      accessibilityActions={[{ name: "next", label: "Show the next hackathon" }]}
      onAccessibilityAction={() => latest.current(-1)}
      importantForAccessibility={depth === 0 ? "auto" : "no-hide-descendants"}
      style={{
        position: "absolute", top: 0, left: 0, width, zIndex: 3 - depth,
        opacity: place.interpolate({ inputRange: [0, 2, 3], outputRange: [1, 1, 0] }),
        transform: [
          { translateX: drag.x },
          { translateY: Animated.add(drag.y, place.interpolate({ inputRange: [0, 3], outputRange: [0, 42] })) },
          { rotate: drag.x.interpolate({ inputRange: [-width, 0, width], outputRange: ["-14deg", "0deg", "14deg"] }) },
          { scale: place.interpolate({ inputRange: [0, 3], outputRange: [1, 0.82] }) },
        ],
      }}
    >
      <Tap flat onPress={() => open(e.id)} role="link" label={`${e.title}. ${count(e).said}. ${whereWhen(e)}`} style={{ borderRadius: radius.lg }}>
        <Pass e={e} ratio={RATIO} />
      </Tap>
      {/* the cards behind are dimmed by their place in the stack */}
      {depth > 0 && <View style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0, borderRadius: radius.lg, backgroundColor: depth === 1 ? "rgba(13,10,24,0.3)" : "rgba(13,10,24,0.55)" }} />}
      <View style={{ position: "absolute", top: 4, right: 4 }}>
        <SaveButton on={saved} title={e.title} onPress={() => onSave(e.id)} />
      </View>
    </Animated.View>
  );
}

/** Where in the stack we are: the dot for the top pass stretches out. */
function Dot({ on }: { on: boolean }) {
  const c = useColors();
  const v = useRef(new Animated.Value(on ? 1 : 0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: on ? 1 : 0, duration: 260, useNativeDriver: false }).start();
  }, [on, v]);
  return <Animated.View style={{ width: v.interpolate({ inputRange: [0, 1], outputRange: [6, 22] }), height: 6, borderRadius: radius.full, backgroundColor: on ? c.accent : c.line }} />;
}

export function Deck({ events, width, saved, onSave, onShow }: { events: Hackathon[]; width: number; saved: string[]; onSave: (id: string) => void; onShow: (art: string | null) => void }) {
  const [at, setAt] = useState(0);
  const [held, setHeld] = useState(false);
  const calm = useStill();
  const thrower = useRef<Fling | null>(null);
  const stack = [0, 1, 2].filter((d) => d < events.length).map((d) => ({ e: events[(at + d) % events.length]!, d }));
  const art = events.length ? events[at % events.length]!.poster : null;
  useEffect(() => onShow(art), [art, onShow]);

  // moving on by itself, only while it can be seen, and never under a finger or against the phone's wishes
  useFocusEffect(
    useCallback(() => {
      if (calm || held || events.length < 2) return;
      const timer = setTimeout(() => thrower.current?.(-1), STAYS);
      return () => clearTimeout(timer);
    }, [at, calm, held, events.length]),
  );

  // the artwork and the stub, plus the edges of the passes behind
  const height = width / RATIO + 82 + space.md * 2 + 30;
  return (
    <View style={{ width, gap: space.md }} onTouchStart={() => setHeld(true)} onTouchEnd={() => setHeld(false)} onTouchCancel={() => setHeld(false)}>
      <View style={{ height }}>
        {stack.map(({ e, d }) => (
          <Card key={e.id} e={e} depth={d} width={width} saved={saved.includes(e.id)} onSave={onSave} onGone={() => setAt((n) => n + 1)} thrower={thrower} />
        ))}
      </View>
      <View style={{ flexDirection: "row", justifyContent: "center", gap: 6 }} accessibilityLabel={`${(at % events.length) + 1} of ${events.length}`}>
        {events.map((e, i) => <Dot key={e.id} on={i === at % events.length} />)}
      </View>
    </View>
  );
}
