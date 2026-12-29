/** The person's own profile: what others see, who may see it, and the way out. */
import { router } from "expo-router";
import { useRef, useState, type ComponentRef } from "react";
import { Alert, KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount, type Me } from "@/account";
import { words } from "@/api";
import { Aurora } from "@/components/aurora";
import { Avatar, Field, Switch } from "@/components/form";
import { SignIn, Small } from "@/components/sign-in";
import { say, sorry } from "@/components/snack";
import { cityHere } from "@/near-me";
import { Button, Chip, Icon, T, Tap } from "@/components/ui";
import { useData } from "@/data";
import { GOALS, HACKS, lacks, MAX_ACHIEVEMENTS, PROFILE_PARTS, ROLES, TIMES, YEARS } from "../../../src/shapes.ts";
import { Glide } from "@/motion";
import { done } from "@/touch";
import { radius, space, useColors } from "@/theme";

/** Skills that often go with a role, to tap instead of type. */
const OFTEN: Record<string, string[]> = {
  Frontend: ["React", "Next.js", "TypeScript", "Tailwind"],
  Backend: ["Node.js", "Python", "Java", "SQL"],
  "ML/AI": ["Python", "PyTorch", "LLMs", "Data"],
  Design: ["Figma", "UI design", "Prototyping"],
  Mobile: ["Flutter", "React Native", "Kotlin"],
  "Product/Pitch": ["Pitching", "Research", "Video"],
  Hardware: ["Arduino", "IoT", "C++"],
};

function Form({ me }: { me: Me }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { save, act, reload, remove, blocked } = useAccount();
  const { events } = useData();
  const [f, setF] = useState({ college: me.college ?? "", city: me.city ?? "", about: me.about ?? "", skills: me.skills.join(", "), linkedin: me.linkedin ?? "", contact: me.contact ?? "", site: me.site ?? "", achievements: me.achievements.join("\n"), year: me.year ?? "", hacks: me.hacks ?? "", goal: me.goal ?? "", time: me.time ?? "" });
  // somebody new starts with what a team must know; the rest is there for who wants it
  const [full, setFull] = useState(me.ready);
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
  const offer = [...new Set([...(me.github?.languages ?? []), ...roles.flatMap((r) => OFTEN[r] ?? [])])].filter((l) => !known.has(l.toLowerCase())).slice(0, 10);
  const missing = lacks({ ...me, ...f, roles, skills: f.skills.split(",").filter((s) => s.trim()), achievements: f.achievements.split("\n").filter((s) => s.trim()) });
  const there = PROFILE_PARTS - missing.length;
  const one = (label: string, key: "year" | "hacks" | "goal" | "time", from: readonly string[]) => (
    <View style={{ gap: space.md }}>
      <T v="label">{label}</T>
      <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{from.map((o) => <Chip key={o} title={o} on={f[key] === o} onPress={() => setF((now) => ({ ...now, [key]: now[key] === o ? "" : o }))} />)}</View>
    </View>
  );

  const [finding, setFinding] = useState(false);
  const findCity = async () => {
    if (finding) return;
    setFinding(true);
    const city = await cityHere();
    setFinding(false);
    if (city) setF((now) => ({ ...now, city }));
    else sorry("Your city could not be found. Please type it.");
  };
  const send = async () => {
    if (busy) return;
    setBusy(true);
    const found = await save({ ...f, roles, lookingFor: me.lookingFor, ...(open && { open: "on" }), ...(adult && { adult: "on" }) });
    setBusy(false);
    setErrors(found);
    if (found.length) return page.current?.scrollTo({ y: 0, animated: true });
    done();
    say(open && !me.open ? "Your profile is published." : "Profile saved.");
    if (router.canGoBack()) router.back();
    else router.dismissTo("/people");
  };
  const panel = { padding: space.lg, gap: space.lg, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low };

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Aurora />
      <ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: space.lg, paddingBottom: space.xl, gap: space.xl }}>
        <View style={{ flexDirection: "row", gap: space.lg, alignItems: "center" }}>
          <Avatar name={me.name} src={me.picture} size={72} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline" numberOfLines={2}>{me.name}</T>
            <T v="small" tone="muted">Name and picture come from {me.google ? "Google" : "GitHub"}.</T>
          </View>
        </View>

        {errors.length > 0 && <View accessibilityRole="alert" style={{ padding: space.lg, gap: space.xs, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.urgent }}>{errors.map((e) => <T key={e} v="small" tone="urgent">{e}</T>)}</View>}

        <View style={[panel, { gap: space.md }]}>
          <View style={{ flexDirection: "row", alignItems: "baseline" }}>
            <T v="title" style={{ flex: 1 }}>{!missing.length ? "Your profile is complete" : there >= 7 ? "A strong profile" : there >= 4 ? "A good start" : "Tell teams what you bring"}</T>
            <T v="label" tone="accent" style={{ fontVariant: ["tabular-nums"] }}>{there} of {PROFILE_PARTS}</T>
          </View>
          <View style={{ height: 8, borderRadius: 4, overflow: "hidden", backgroundColor: c.raised }}>
            <Glide style={{ height: 8, borderRadius: 4, backgroundColor: missing.length ? c.accent : "#21c08b", transformOrigin: "left", transform: [{ scaleX: there / PROFILE_PARTS }] }} />
          </View>
          {missing.length > 0 && <T v="small" tone="muted">Next: {missing[0]}.</T>}
        </View>

        <View style={panel}>
          <T v="headline" accessibilityRole="header">The basics</T>
          <View style={{ gap: space.md }}>
            <T v="label">What you do on a team</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {ROLES.map((r) => <Chip key={r} title={r} on={roles.includes(r)} onPress={() => (setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r]))} />)}
            </View>
          </View>
          <Field label="Skills" {...box("skills")} maxLength={400} placeholder="React, Python, Figma" note="Up to ten, with commas between them." error={wrong("Skills")} autoCapitalize="none" />
          {offer.length > 0 && (
            <View style={{ gap: space.sm }}>
              <T v="small" tone="muted">Tap to add:</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{offer.map((l) => <Chip key={l} title={l} onPress={() => (setF((now) => ({ ...now, skills: [now.skills.trim().replace(/,$/, ""), l].filter(Boolean).join(", ") })))} />)}</View>
            </View>
          )}
          <Field label="College" {...box("college")} maxLength={80} error={wrong("College")} autoCapitalize="words" />
          {one("Year", "year", YEARS)}
          <Field label="City" {...box("city")} maxLength={60} error={wrong("City")} autoCapitalize="words" note="For finding people near you. Others see the city, never where you are." />
          <Button quiet icon="locate" title={finding ? "Finding your city" : "Use the city I am in"} onPress={findCity} />
        </View>

        {!full ? (
          <Tap flat onPress={() => setFull(true)} label="Add more to your profile" style={[panel, { flexDirection: "row", alignItems: "center", backgroundColor: c.soft }]}>
            <Icon name="trophy" color={c.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <T v="title">Make it a serious profile</T>
              <T v="small" tone="muted">Optional: experience, achievements, LinkedIn, GitHub. You can add these later too.</T>
            </View>
            <Icon name="arrow" color={c.accent} size={18} />
          </Tap>
        ) : (
          <>
            <View style={panel}>
              <T v="headline" accessibilityRole="header">You at a hackathon</T>
              {one("Hackathons so far", "hacks", HACKS)}
              {one("Why you go", "goal", GOALS)}
              {one("Time you can give", "time", TIMES)}
            </View>
            <View style={panel}>
              <View style={{ gap: 2 }}>
                <T v="headline" accessibilityRole="header">Show your work</T>
                <T v="small" tone="muted">All optional. It is what people look at before they say yes.</T>
              </View>
              <Field label="About you" {...box("about")} maxLength={300} multiline placeholder="What you have built, and what you want to build next" error={wrong("About")} />
              <Field label="Achievements" {...box("achievements")} maxLength={800} multiline placeholder={"Won a college hackathon with a bus app\nBuilt a mess-menu app that 400 students use"} note={`One to a line, up to ${MAX_ACHIEVEMENTS}. Wins, projects, open source, anything you are proud of.`} error={wrong("Achievements")} />
              <Field label="LinkedIn" {...box("linkedin")} maxLength={200} placeholder="linkedin.com/in/your-name" error={wrong("LinkedIn")} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
              <Field label="GitHub or portfolio" {...box("site")} maxLength={200} placeholder="github.com/your-name" error={wrong("GitHub")} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
              <Field label="Contact link" {...box("contact")} maxLength={200} placeholder="https://" note="WhatsApp, Telegram or Discord. Only people on the same team as you see this." error={wrong("Contact")} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
            </View>
          </>
        )}

        <View style={[panel, { gap: space.sm }]}>
          <Switch title="Publish my profile" note="Signed-in students can find you, say hi and invite you. Switch it off at any time." on={open} onPress={() => setOpen(!open)} />
          {!me.ready && <Switch box title="I am 18 or older" note="Meeting strangers for a team is only for adults. Everything else in the app works without it." on={adult} onPress={() => setAdult(!adult)} />}
        </View>

        {me.ready && <Button quiet icon="person" title="See your profile as others do" onPress={() => router.push({ pathname: "/person/[id]", params: { id: me.id } })} />}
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
          {sure ? (
            <View style={{ gap: space.sm, paddingTop: space.sm }}>
              <T v="small">This deletes your profile, chats, votes, comments and any team you started. It cannot be undone.</T>
              <Button danger title="Delete everything" onPress={() => remove().then(() => (say("Your account and everything in it is deleted."), router.dismissTo("/people")), (e) => Alert.alert("Not deleted", words(e)))} />
              <Button quiet title="Keep my account" onPress={() => setSure(false)} />
            </View>
          ) : <Button quiet title="Delete my account" onPress={() => setSure(true)} />}
        </View>
        <Small />
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: inset.bottom + space.md, borderTopWidth: 1, borderColor: c.edge, alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: 608, flexDirection: "row", gap: space.sm }}>
          {!me.ready && <Button quiet title="Later" onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />}
          <Button title={busy ? "Saving" : open && !me.open ? "Publish profile" : "Save profile"} onPress={send} style={{ flex: 1 }} />
        </View>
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
