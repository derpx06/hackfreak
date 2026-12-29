/** Where the browser hands back to the app after Google or GitHub. */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { View } from "react-native";
import { useAccount } from "@/account";
import { Quiet } from "@/components/quiet";
import { say } from "@/components/snack";
import { useColors } from "@/theme";

export default function SignedIn() {
  const c = useColors();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { finish } = useAccount();
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const done = typeof code === "string" ? finish(code) : Promise.resolve(false);
    done.then((yes) => {
      if (!yes && !code) say("Sign in did not finish. Please try again.");
      router.dismissTo("/people");
    });
  }, [code, finish]);
  return <View style={{ flex: 1, justifyContent: "center", backgroundColor: c.bg }}><Quiet mood="run" title="Signing you in" /></View>;
}
