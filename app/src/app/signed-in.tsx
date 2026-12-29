/** Where the browser hands back to the app after Google or GitHub. */
import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useAccount } from "@/account";
import { arrive } from "@/arrive";
import { Quiet } from "@/components/quiet";
import { sorry } from "@/components/snack";
import { useColors } from "@/theme";

export default function SignedIn() {
  const c = useColors();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { finish, me } = useAccount();
  const [tried, setTried] = useState(false);
  const once = useRef(false);
  useEffect(() => {
    if (once.current) return;
    once.current = true;
    const done = typeof code === "string" ? finish(code) : Promise.resolve(false);
    done.then((yes) => {
      if (!yes && !code) sorry("Sign in did not finish. Please try again.");
      setTried(true);
    });
  }, [code, finish]);
  useEffect(() => {
    if (tried) arrive(me);
  }, [tried, me]);
  return <View style={{ flex: 1, justifyContent: "center", backgroundColor: c.bg }}><Quiet mood="run" title="Signing you in" /></View>;
}
