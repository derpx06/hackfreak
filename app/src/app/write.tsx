/** A new post for the community: first what it is, then the words. About one hackathon, or none. A review is always about one that has begun. */
import { router, Stack, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SCORES, TOPICS, type Scores, type Topic } from "../../../src/shapes.ts";
import { useAccount } from "@/account";
import { Aurora } from "@/components/aurora";
import { Avatar, Field } from "@/components/form";
import { PickEvent } from "@/components/pick-event";
import { KINDS, Stars } from "@/components/rooms";
import { SignIn } from "@/components/sign-in";
import { Button, Icon, T, Tap } from "@/components/ui";
import { useData } from "@/data";
import { useLeave } from "@/leave";
import { radius, space, useColors } from "@/theme";

const MAX = 1000;

export default function Write() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { me, act } = useAccount();
  const { events } = useData();
  const start = useLocalSearchParams<{ event?: string; title?: string; topic?: string; text?: string }>();
  const from = start.event ?? "";
  const [topic, setTopic] = useState<Topic | null>(TOPICS.find((t) => t === start.topic) ?? null);
  const [text, setText] = useState(start.text ?? "");
  const [scores, setScores] = useState<Scores>({});
  const [tech, setTech] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const shows = topic === "Project" || topic === "Win";
  const review = topic === "Review";
  // the room this was opened from may be of a hackathon that has left the list
  const [chosen, setChosen] = useState<{ id: string; title: string } | null>(from ? { id: from, title: start.title || events.find((e) => e.id === from)?.title || "This hackathon" } : null);
  const event = chosen?.id ?? "";
  const about = events.find((e) => e.id === event);
  const early = review && !!about && !(about.startsAt && Date.parse(about.startsAt) <= Date.now());
  // what still stands between this and posting it, on the button itself
  const missing = review && !event ? "Pick the hackathon first" : early ? "Pick one that has started" : review && !Object.values(scores).some(Boolean) ? "Give at least one score" : !text.trim() ? (review ? "Say how it was" : "Write something first") : "";
  const leave = useLeave(!!text.trim() && text !== start.text, "Leave this post?");
  const send = async () => {
    if (busy || missing) return;
    setBusy(true);
    const a = await act({ do: "post", topic, text, ...(event && { event }), ...((shows || topic === "Idea") && { tech }), ...(shows && { link }), ...(review && { scores }) });
    setBusy(false);
    // what was typed stays until it is really up
    if (a?.fine) leave(() => (router.canGoBack() ? router.back() : router.replace("/community")));
  };
  if (!me) return <ScrollView style={{ backgroundColor: c.bg }}><SignIn /></ScrollView>;
  if (!topic)
    return (
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Aurora />
        <ScrollView contentContainerStyle={{ width: "100%", maxWidth: 680, alignSelf: "center", padding: space.lg, paddingBottom: inset.bottom + space.xl, gap: space.sm }}>
          <T v="headline" accessibilityRole="header" style={{ paddingBottom: space.sm }}>What do you want to do?</T>
          {TOPICS.map((t) => (
            <Tap key={t} flat label={KINDS[t].verb} onPress={() => setTopic(t)} style={{ minHeight: 68, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: c.card, boxShadow: c.low }}>
              <View style={{ width: 40, height: 40, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}><Icon name={KINDS[t].icon} size={19} color={c.accent} /></View>
              <View style={{ flex: 1 }}>
                <T v="label">{KINDS[t].verb}</T>
                <T v="small" tone="muted" numberOfLines={2}>{KINDS[t].hint}</T>
              </View>
              <Icon name="arrow" size={18} color={c.muted} />
            </Tap>
          ))}
        </ScrollView>
      </View>
    );
  const which = (
    <View style={{ gap: space.md }}>
      <PickEvent key={String(review)} label={review ? "Which hackathon were you at?" : "Which hackathon? (optional)"} picked={chosen} onPick={setChosen} begun={review} most={3} />
      {early && <T v="small" tone="urgent">It has not started yet, so there is nothing to review.</T>}
    </View>
  );
  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      <Stack.Screen options={{ title: KINDS[topic].verb }} />
      <Aurora />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 680, alignSelf: "center", padding: space.lg, gap: space.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <Avatar name={me.ready ? me.name : "A student"} src={me.ready ? me.picture : null} size={40} />
          <View style={{ flex: 1, gap: 1 }}>
            <T v="label" numberOfLines={1}>Posting as {me.ready ? me.name : "“A student”"}</T>
            <T v="small" tone="muted">{me.ready ? "Only people with a profile see your name." : "Your name is not shown."}</T>
          </View>
          <Button quiet small title="Change" label="Post something else" onPress={() => setTopic(null)} />
        </View>
        {review && which}
        {review && (
          <View style={{ gap: space.xs }}>
            <T v="label">Score what you saw. Skip the rest.</T>
            {(Object.keys(SCORES) as (keyof Scores)[]).map((k) => <Stars key={k} label={SCORES[k]} at={scores[k] ?? 0} onPick={(n) => setScores((s) => ({ ...s, [k]: n }))} />)}
          </View>
        )}
        <Field label={review ? "How was it?" : "Your post"} value={text} onChangeText={setText} multiline autoFocus={start.topic !== "Review"} maxLength={MAX} placeholder={KINDS[topic].hint} style={{ minHeight: 150 }} note={`${text.length > MAX - 200 ? `${MAX - text.length} characters left. ` : ""}Phone numbers, emails and links are taken out.`} />
        {topic === "Idea" && <Field label="Skills you are looking for (optional)" value={tech} onChangeText={setTech} maxLength={200} placeholder="Backend, Figma, someone who can pitch" autoCapitalize="none" />}
        {shows && (
          <>
            <Field label="Built with (optional)" value={tech} onChangeText={setTech} maxLength={200} placeholder="Flutter, Firebase, Gemini" autoCapitalize="none" />
            <Field label="Link to it (optional)" value={link} onChangeText={setLink} maxLength={200} placeholder="github.com/your-name/project" note="GitHub, Devfolio, Devpost, YouTube, Figma, or a demo on Vercel, Netlify or GitHub Pages." autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          </>
        )}
        {!review && which}
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: inset.bottom + space.md, borderTopWidth: 1, borderColor: c.edge, alignItems: "center" }}>
        <Button quiet={!!missing} title={busy ? "Posting" : missing || "Post"} onPress={send} style={{ width: "100%", maxWidth: 648 }} />
      </View>
    </KeyboardAvoidingView>
  );
}
