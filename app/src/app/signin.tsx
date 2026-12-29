import { router } from "expo-router";
import { useEffect } from "react";
import { ScrollView } from "react-native";
import { useAccount } from "@/account";
import { SignIn } from "@/components/sign-in";
import { useColors } from "@/theme";

export default function SignInScreen() {
  const c = useColors();
  const { me } = useAccount();
  useEffect(() => {
    if (me) router.dismissTo("/people");
  }, [me]);
  return <ScrollView style={{ backgroundColor: c.bg }} contentContainerStyle={{ flexGrow: 1, justifyContent: "center" }}><SignIn title="One quick step" /></ScrollView>;
}
