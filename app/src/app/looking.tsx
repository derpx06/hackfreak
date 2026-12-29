/** Who wants a team for one hackathon. */
import { Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { FindPeople } from "@/components/find-people";
import { SignIn } from "@/components/sign-in";
import { useData } from "@/data";
import { space, useColors } from "@/theme";

export default function Looking() {
  const c = useColors();
  const { event = "" } = useLocalSearchParams<{ event?: string }>();
  const { me } = useAccount();
  const title = useData().events.find((e) => e.id === event)?.title;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: title ? `For ${title}` : "Looking for a team" }} />
      <Aurora />
      {me ? <FindPeople event={event} top={space.sm} /> : <SignIn />}
    </View>
  );
}
