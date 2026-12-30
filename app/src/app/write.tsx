/** A new post for the community, about any hackathon or none. */
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TOPICS } from "../../../src/shapes.ts";
import { search } from "@web/view.ts";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { Avatar, Field } from "@/components/form";
import { SignIn } from "@/components/sign-in";
import { Button, Chip, T } from "@/components/ui";
import { useData } from "@/data";
import { space, useColors } from "@/theme";

const HINTS: Record<(typeof TOPICS)[number], string> = {
  Question: "First hackathon next week. What should I bring?",
  Project: "What you built, what it does, and what you used",
  Win: "What you won, and what helped",
  Tip: "Something you wish you had known earlier",
  Idea: "What you want to build, who it is for, and what you are unsure about",
  Experience: "How it went: the judging, the food, the mentors, what you would do differently",
};
const MAX = 1000;

export default function Write() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { me, act } = useAccount();
  const { events, saved } = useData();
  const [topic, setTopic] = useState<(typeof TOPICS)[number]>(TOPICS[0]);
  const [text, setText] = useState("");
  const from = useLocalSearchParams<{ event?: string }>().event ?? "";
  const [event, setEvent] = useState(from);
  const [find, setFind] = useState("");
  const [tech, setTech] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const shows = topic === "Project" || topic === "Win";
  // the picked one, then what was searched for, or else what is saved
  const picked = events.filter((e) => e.id === event);
  const offer = (find.trim() ? search(events, find) : saved.flatMap((id) => events.find((e) => e.id === id) ?? [])).filter((e) => e.id !== event).slice(0, 6);
  const send = async () => {
    if (busy || !text.trim()) return;
    setBusy(true);
    const a = await act({ do: "post", topic, text, ...(event && { event }), ...(shows && { tech, link }) });
    setBusy(false);
    // what was typed stays until it is really up
    if (a?.fine) (router.canGoBack() ? router.back() : router.replace("/community"));
  };
  if (!me) return <ScrollView style={{ backgroundColor: c.bg }}><SignIn /></ScrollView>;
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Aurora />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 680, alignSelf: "center", padding: space.lg, gap: space.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Avatar name={me.ready ? me.name : "A student"} src={me.ready ? me.picture : null} size={46} />
          <View style={{ flex: 1, gap: 1 }}>
            <T v="title" numberOfLines={1}>{me.ready ? me.name : "A student"}</T>
            <T v="small" tone="muted">{me.ready ? "Your name is shown to people with a profile." : "Your name is not shown. With a profile, it is."}</T>
          </View>
        </View>
        <View style={{ gap: space.md }}>
          <T v="label">What is it?</T>
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{TOPICS.map((t) => <Chip key={t} title={t} on={topic === t} onPress={() => setTopic(t)} />)}</View>
        </View>
        <Field label="Your post" value={text} onChangeText={setText} multiline autoFocus maxLength={MAX} placeholder={HINTS[topic]} style={{ minHeight: 170 }} note={`${text.length > MAX - 200 ? `${MAX - text.length} characters left. ` : ""}Be kind. Phone numbers, emails and links are taken out.`} />
        {shows && (
          <>
            <Field label="Built with (optional)" value={tech} onChangeText={setTech} maxLength={200} placeholder="Flutter, Firebase, Gemini" autoCapitalize="none" />
            <Field label="Link to it (optional)" value={link} onChangeText={setLink} maxLength={200} placeholder="github.com/your-name/project" note="GitHub, Devfolio, Devpost, YouTube, Figma, or a demo on Vercel, Netlify or GitHub Pages." autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          </>
        )}
        <View style={{ gap: space.md }}>
          <Field label="Which hackathon? (optional)" value={find} onChangeText={setFind} maxLength={80} placeholder="Search by name or city" autoCorrect={false} />
          {picked.length + offer.length > 0 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{[...picked, ...offer].map((e) => <Chip key={e.id} title={e.title} on={event === e.id} onPress={() => (setEvent(event === e.id ? "" : e.id), setFind(""))} />)}</View>
          ) : find.trim() !== "" && <T v="small" tone="muted">No open hackathon by that name.</T>}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: inset.bottom + space.md, borderTopWidth: 1, borderColor: c.edge, alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: 648, opacity: text.trim() ? 1 : 0.45 }}><Button title={busy ? "Posting" : "Post"} onPress={send} /></View>
      </View>
    </KeyboardAvoidingView>
  );
}
