/** A new post for the community: about one hackathon, or none. A review is always about one that has begun. */
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { SCORES, TOPICS, type HackBrief, type Scores, type Topic } from "../../../src/shapes.ts";
import { search } from "@web/view.ts";
import { useAccount } from "@/account";
import { get } from "@/api";
import { Aurora } from "@/components/aurora";
import { Avatar, Field } from "@/components/form";
import { KINDS, Stars } from "@/components/rooms";
import { SignIn } from "@/components/sign-in";
import { Button, Chip, T } from "@/components/ui";
import { useData } from "@/data";
import { useLeave } from "@/leave";
import { space, useColors } from "@/theme";

const MAX = 1000;

export default function Write() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { me, act } = useAccount();
  const { events, saved } = useData();
  const start = useLocalSearchParams<{ event?: string; title?: string; topic?: string; text?: string }>();
  const from = start.event ?? "";
  const [topic, setTopic] = useState<Topic>(TOPICS.find((t) => t === start.topic) ?? TOPICS[0]);
  const [text, setText] = useState(start.text ?? "");
  const [scores, setScores] = useState<Scores>({});
  const [find, setFind] = useState("");
  const [tech, setTech] = useState("");
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const shows = topic === "Project" || topic === "Win";
  // the picked one, then what was searched for, or else what is saved
  const review = topic === "Review";
  const [ended, setEnded] = useState<HackBrief[]>([]);
  const typed = find.trim();
  useEffect(() => {
    if (!review || typed.length < 2) return setEnded([]);
    let on = true; // an older search that answers late is dropped
    const wait = setTimeout(() => get<{ events: HackBrief[] }>(`community/past?q=${encodeURIComponent(typed)}`).then((a) => on && setEnded(a.events), () => {}), 350);
    return () => ((on = false), clearTimeout(wait));
  }, [review, typed]);
  // the room this was opened from may be of a hackathon that has left the list
  const [chosen, setChosen] = useState<{ id: string; title: string } | null>(from ? { id: from, title: start.title || events.find((e) => e.id === from)?.title || "This hackathon" } : null);
  const event = chosen?.id ?? "";
  const offer: { id: string; title: string }[] = (review ? ended : typed ? search(events, find) : saved.flatMap((id) => events.find((e) => e.id === id) ?? [])).filter((e) => e.id !== event).slice(0, 6);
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
  const which = (
    <View style={{ gap: space.md }}>
      <Field label={review ? "Which hackathon were you at?" : "Which hackathon? (optional)"} value={find} onChangeText={setFind} maxLength={80} placeholder={review ? "Search ones that have started" : "Search by name or city"} autoCorrect={false} />
      {chosen || offer.length > 0 ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{[...(chosen ? [chosen] : []), ...offer].map((e) => <Chip key={e.id} title={e.title} on={event === e.id} onPress={() => (setChosen(event === e.id ? null : { id: e.id, title: e.title }), setFind(""))} />)}</View>
      ) : typed.length > 1 && <T v="small" tone="muted">{review ? "None by that name has started since we began keeping track." : "No open hackathon by that name."}</T>}
      {early && <T v="small" tone="urgent">It has not started yet, so there is nothing to review.</T>}
    </View>
  );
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
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{TOPICS.map((t) => <Chip key={t} title={t} icon={KINDS[t].icon} on={topic === t} onPress={() => setTopic(t)} />)}</View>
        </View>
        {review && which}
        {review && (
          <View style={{ gap: space.xs }}>
            <T v="label">Score what you saw. Skip the rest.</T>
            {(Object.keys(SCORES) as (keyof Scores)[]).map((k) => <Stars key={k} label={SCORES[k]} at={scores[k] ?? 0} onPick={(n) => setScores((s) => ({ ...s, [k]: n }))} />)}
          </View>
        )}
        <Field label={review ? "How was it?" : "Your post"} value={text} onChangeText={setText} multiline autoFocus={start.topic !== "Review"} maxLength={MAX} placeholder={KINDS[topic].hint} style={{ minHeight: 170 }} note={`${text.length > MAX - 200 ? `${MAX - text.length} characters left. ` : ""}Be kind. Phone numbers, emails and links are taken out.`} />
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
