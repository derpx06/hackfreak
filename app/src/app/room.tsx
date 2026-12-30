/** The room of one hackathon: what people ask and tell each other about it. */
import { Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { Aurora } from "@/components/aurora";
import { SignIn } from "@/components/sign-in";
import { Wall } from "@/components/wall";
import { useAccount } from "@/account";
import { useColors } from "@/theme";

export default function Room() {
  const c = useColors();
  const { event } = useLocalSearchParams<{ event: string }>();
  const { me } = useAccount();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: "Discussion" }} />
      <Aurora />
      {me ? <Wall event={event} /> : <SignIn />}
    </View>
  );
}
