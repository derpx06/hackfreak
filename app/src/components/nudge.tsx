/** A friendly word about the profile, where it pays off. It can be sent away, and then keeps quiet for a week. */
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { lacks } from "../../../src/shapes.ts";
import { Icon, IconButton, T, Tap } from "./ui";
import { useAccount } from "@/account";
import { read, write } from "@/store";
import { radius, space, useColors } from "@/theme";

const WEEK = 7 * 86_400_000;

export function Nudge() {
  const c = useColors();
  const { me } = useAccount();
  const [away, setAway] = useState(() => read("nudge", 0) > Date.now());
  const next = me && lacks(me);
  // the first three say who somebody is; the rest is theirs to add or not
  if (away || !me || !next || !(["what you do on a team", "your skills", "a few words about you"].includes(next[0]!))) return null;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", borderRadius: radius.lg, backgroundColor: c.soft }}>
      <Tap flat role="link" label={`Complete your profile. Next, add ${next[0]}`} onPress={() => router.push("/profile")} style={{ flex: 1, minHeight: 64, flexDirection: "row", alignItems: "center", gap: space.md, paddingLeft: space.lg, paddingVertical: space.md, borderRadius: radius.lg }}>
        <Icon name="person" size={20} color={c.accent} />
        <View style={{ flex: 1, gap: 1 }}>
          <T v="label">Complete your profile</T>
          <T v="small" tone="muted">{`Add ${next[0]}, so teams can find you.`}</T>
        </View>
      </Tap>
      <IconButton name="close" label="Not now" color={c.muted} size={48} onPress={() => (write("nudge", Date.now() + WEEK), setAway(true))} />
    </View>
  );
}
