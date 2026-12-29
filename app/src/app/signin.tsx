/** The front door. Everything in the app is behind it. */
import { useEffect } from "react";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "@/account";
import { arrive } from "@/arrive";
import { Aurora } from "@/components/aurora";
import { SignIn } from "@/components/sign-in";
import { useColors } from "@/theme";

export default function SignInScreen() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { me } = useAccount();
  useEffect(() => {
    if (me) arrive(me);
  }, [me]);
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Aurora />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingTop: inset.top, paddingBottom: inset.bottom }}>
        <SignIn title="Find your hackathon. Find your team." text="Every open hackathon in India in one place, and the people to build with." />
      </ScrollView>
    </View>
  );
}
