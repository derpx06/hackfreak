/** What other students ask, build and win. Hackathons come first in this app; this is here for who wants it. */
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { Behind } from "@/components/glass";
import { Quiet } from "@/components/quiet";
import { SignIn } from "@/components/sign-in";
import { Wall } from "@/components/wall";
import { useColors } from "@/theme";

export default function Community() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { me, known, failed } = useAccount();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Behind of="community">
        <Aurora />
        {me ? <Wall top={inset.top} /> : (
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingTop: inset.top, paddingBottom: 110 }}>
            {!known && !failed ? <Quiet mood="run" title="One moment" /> : <SignIn />}
          </ScrollView>
        )}
      </Behind>
    </View>
  );
}
