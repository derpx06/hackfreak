/** The person's own profile: what others see, who may see it, and the way out. */
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { Alert, KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount, type Me } from "@/account";
import { words } from "@/api";
import { Avatar, Field, Switch } from "@/components/form";
import { SignIn } from "@/components/sign-in";
import { say } from "@/components/snack";
import { Button, Chip, T } from "@/components/ui";
import { useData } from "@/data";
import { shuffle } from "@/motion";
import { ROLES } from "../../../src/shapes.ts";
import { done } from "@/touch";
import { radius, space, useColors } from "@/theme";

function Form({ me }: { me: Me }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { save, act, reload, signOut, remove, blocked } = useAccount();
  const { events } = useData();
  const [f, setF] = useState({ college: me.college ?? "", city: me.city ?? "", about: me.about ?? "", skills: me.skills.join(", "), linkedin: me.linkedin ?? "", contact: me.contact ?? "" });
  const [roles, setRoles] = useState(me.roles);
  const [open, setOpen] = useState(me.open || !me.ready);
  const [adult, setAdult] = useState(me.ready);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const box = (key: keyof typeof f) => ({ value: f[key], onChangeText: (v: string) => setF((now) => ({ ...now, [key]: v })) });
  const wrong = (word: string) => errors.some((e) => e.startsWith(word));
  const known = new Set(f.skills.toLowerCase().split(",").map((s) => s.trim()));
  const offer = (me.github?.languages ?? []).filter((l) => !known.has(l.toLowerCase()));

  const send = async () => {
    if (busy) return;
    setBusy(true);
    const found = await save({ ...f, roles, lookingFor: me.lookingFor, ...(open && { open: "on" }), ...(adult && { adult: "on" }) });
    setBusy(false);
    setErrors(found);
    if (found.length) return page.current?.scrollTo({ y: 0, animated: true });
    done();
    say("Profile saved.");
    if (router.canGoBack()) router.back();
    else router.dismissTo("/people");
  };
  const panel = { padding: space.lg, gap: space.lg, borderRadius: radius.lg, backgroundColor: c.card };

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: space.lg, paddingBottom: space.xl, gap: space.xl }}>
        <View style={{ flexDirection: "row", gap: space.lg, alignItems: "center" }}>
          <Avatar name={me.name} src={me.picture} size={72} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline" numberOfLines={2}>{me.name}</T>
            <T v="small" tone="muted">Name and picture come from {me.google ? "Google" : "GitHub"}.</T>
          </View>
        </View>

        {errors.length > 0 && <View accessibilityRole="alert" style={{ padding: space.lg, gap: space.xs, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.urgent }}>{errors.map((e) => <T key={e} v="small" tone="urgent">{e}</T>)}</View>}

        <Field label="College" {...box("college")} maxLength={80} error={wrong("College")} autoCapitalize="words" />
        <Field label="City" {...box("city")} maxLength={60} error={wrong("City")} autoCapitalize="words" />
        <View style={{ gap: space.md }}>
          <T v="label">What you do on a team</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {ROLES.map((r) => <Chip key={r} title={r} on={roles.includes(r)} onPress={() => (shuffle(), setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r]))} />)}
          </View>
        </View>
        <Field label="Skills" {...box("skills")} maxLength={400} placeholder="React, Python, Figma" note="Up to ten, with commas between them." error={wrong("Skills")} autoCapitalize="none" />
        {offer.length > 0 && (
          <View style={{ gap: space.sm, marginTop: -space.md }}>
            <T v="small" tone="muted">From your GitHub, tap to add:</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{offer.map((l) => <Chip key={l} title={l} onPress={() => (shuffle(), setF((now) => ({ ...now, skills: [now.skills.trim().replace(/,$/, ""), l].filter(Boolean).join(", ") })))} />)}</View>
          </View>
        )}
        <Field label="About you" {...box("about")} maxLength={300} multiline placeholder="What you have built, and what you want to build next" error={wrong("About")} />
        <Field label="LinkedIn" {...box("linkedin")} maxLength={200} placeholder="linkedin.com/in/your-name" note="Shown on your profile, so people can see who you are." error={wrong("LinkedIn")} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        <Field label="Contact link" {...box("contact")} maxLength={200} placeholder="https://" note="Only people on the same team as you see this." error={wrong("Contact")} autoCapitalize="none" autoCorrect={false} keyboardType="url" />

        <View style={[panel, { gap: space.sm }]}>
          <Switch title="Show me to people looking for a team" note="Signed-in students can find you and say hi. Switch it off at any time." on={open} onPress={() => setOpen(!open)} />
          {!me.ready && <Switch box title="I am 18 or older" note="Meeting strangers for a team is only for adults." on={adult} onPress={() => setAdult(!adult)} />}
        </View>

        {me.lookingFor.length > 0 && (
          <View style={{ gap: space.md }}>
            <T v="label">You want a team for</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {me.lookingFor.flatMap((id) => events.find((e) => e.id === id) ?? []).map((e) => <Chip key={e.id} title={e.title} remove onPress={() => act({ do: "unlook", event: e.id }).then(reload)} />)}
            </View>
          </View>
        )}
        {blocked.length > 0 && (
          <View style={{ gap: space.md }}>
            <T v="label">Blocked. Tap to unblock</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{blocked.map((b) => <Chip key={b.id} title={b.name} remove onPress={() => act({ do: "unblock", user: b.id }).then(reload)} />)}</View>
          </View>
        )}

        <View style={[panel, { gap: space.sm }]}>
          <Button quiet title="Sign out" onPress={() => signOut().then(() => router.dismissTo("/people"))} />
          {sure ? (
            <View style={{ gap: space.sm, paddingTop: space.sm }}>
              <T v="small">This deletes your profile, chats, votes, comments and any team you started. It cannot be undone.</T>
              <Button danger title="Delete everything" onPress={() => remove().then(() => (say("Your account and everything in it is deleted."), router.dismissTo("/people")), (e) => Alert.alert("Not deleted", words(e)))} />
              <Button quiet title="Keep my account" onPress={() => (shuffle(), setSure(false))} />
            </View>
          ) : <Button quiet title="Delete my account" onPress={() => (shuffle(), setSure(true))} />}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: inset.bottom + space.md, borderTopWidth: 1, borderColor: c.edge, alignItems: "center" }}>
        <Button title={busy ? "Saving" : "Save profile"} onPress={send} style={{ width: "100%", maxWidth: 608 }} />
      </View>
    </KeyboardAvoidingView>
  );
}

export default function Profile() {
  const c = useColors();
  const { me } = useAccount();
  // a new person's form starts empty once their account is known, not while it is still loading
  return me ? <Form key={me.id} me={me} /> : <ScrollView style={{ backgroundColor: c.bg }}><SignIn /></ScrollView>;
}
