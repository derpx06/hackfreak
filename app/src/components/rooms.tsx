/** Hackathon rooms: what each kind of post is for, the cards that lead to a room, and the top of one. */
import { router } from "expo-router";
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { SCORES, stage, type HackBrief, type RoomCard, type RoomInfo, type Scores, type Topic } from "../../../src/shapes.ts";
import { open } from "./event-card";
import { PAD } from "./event-list";
import { Poster } from "./poster";
import { Button, Icon, T, Tag, Tap } from "./ui";
import { useAccount } from "@/account";
import { useData } from "@/data";
import { closes, dateHeading, daysLeft, spotlight } from "@web/view.ts";
import type { IconName } from "@web/icons.ts";
import { tick } from "@/touch";
import { radius, space, useColors } from "@/theme";

/** `like` is what the button under such a post says: agreeing with a question is not the same as cheering a win. */
export const KINDS: Record<Topic, { icon: IconName; many: string; like: string; mark: IconName; hint: string }> = {
  Question: { icon: "chat", many: "Questions", like: "Same question", mark: "up", hint: "Rules, travel, what to bring, what judges look for: ask people who are going or have been" },
  Idea: { icon: "spark", many: "Ideas", like: "I'd build this", mark: "code", hint: "What it does, who it is for, and what you are unsure about" },
  Travel: { icon: "map", many: "Travel", like: "Me too", mark: "team", hint: "Where you start from, when, and whether you want to share a cab, a train or a room" },
  Project: { icon: "code", many: "Projects", like: "Nice work", mark: "heart", hint: "What you built, what it does, and what broke at 3 am" },
  Win: { icon: "trophy", many: "Wins", like: "Congrats", mark: "trophy", hint: "What you won, and what you think made the difference" },
  Review: { icon: "star", many: "Reviews", like: "Helpful", mark: "check", hint: "What should the next student know before signing up?" },
  Tip: { icon: "flag", many: "Tips", like: "Helpful", mark: "check", hint: "Something you wish you had known before your first hackathon" },
};
export const toRoom = (event: string) => router.push({ pathname: "/room", params: { event } });
const toWrite = (e: HackBrief, topic: Topic, text = "") => router.push({ pathname: "/write", params: { event: e.id, title: e.title, topic, text } });
const people = (n: number) => `${n} going`;
const some = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

/** Where it stands, in words. */
export function when(e: HackBrief): string {
  const at = stage(e);
  if (at === "on") return "Happening now";
  if (at === "over") return `Ended ${dateHeading(e.endsAt ?? e.startsAt)[0].replace(/^T/, "t")}`;
  if (at === "open") return e.registrationDeadline ? closes(e.registrationDeadline) : "Open";
  const n = daysLeft(e.startsAt);
  return n === null ? "Registration closed" : n <= 0 ? "Starts today" : n === 1 ? "Starts tomorrow" : `Starts in ${n} days`;
}

/** Yours first (going, then saved), then where people are, then what closes soonest: there is always a room to walk into. */
export function Rooms({ of }: { of: RoomCard[] }) {
  const c = useColors();
  const { events, saved } = useData();
  const known = new Set(of.map((r) => r.event.id));
  const empty = (e: HackBrief): RoomCard => ({ event: e, posts: 0, going: 0, you: false });
  const kept = events.filter((e) => saved.includes(e.id));
  const order = [...of.filter((r) => r.you), ...of.filter((r) => !r.you && saved.includes(r.event.id)), ...kept.filter((e) => !known.has(e.id)).map(empty), ...of.filter((r) => !r.you && !saved.includes(r.event.id))].slice(0, 16);
  const cards = [...order, ...spotlight(events).filter((e) => !known.has(e.id) && !saved.includes(e.id)).map(empty).slice(0, Math.max(0, 8 - order.length))];
  if (!cards.length) return null;
  return (
    <View style={{ gap: space.sm }}>
      <T v="title" accessibilityRole="header">Hackathon rooms</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -PAD }} contentContainerStyle={{ gap: space.md, paddingHorizontal: PAD, paddingVertical: space.xs }}>
        {cards.map(({ event: e, posts, going, you }) => {
          const there = [going > 0 && people(going), posts > 0 && some(posts, "post")].filter(Boolean).join(" · ") || "Be the first in";
          const mark = you ? "Going" : saved.includes(e.id) ? "Saved" : "";
          return (
            <Tap key={e.id} role="link" label={`Room of ${e.title}. ${[mark, when(e), there].filter(Boolean).join(". ")}`} onPress={() => toRoom(e.id)} style={{ width: 196, borderRadius: radius.md, backgroundColor: c.card, boxShadow: c.low }}>
              <Poster src={e.poster} title={e.title} style={{ width: 196, height: 96 }} />
              {mark !== "" && <View style={{ position: "absolute", top: space.sm, left: space.sm }}><Tag icon={you ? "check" : "save"} title={mark} tone={you ? "good" : "accent"} /></View>}
              <View style={{ padding: space.md, gap: 3 }}>
                <T v="label" numberOfLines={1}>{e.title}</T>
                <T v="small" tone={stage(e) === "on" ? "good" : "muted"} numberOfLines={1}>{when(e)}</T>
                <T v="small" tone={going + posts ? "accent" : "muted"} numberOfLines={1}>{there}</T>
              </View>
            </Tap>
          );
        })}
      </ScrollView>
    </View>
  );
}

export function Stars({ label, at, onPick }: { label: string; at: number; onPick?: (n: number) => void }) {
  const c = useColors();
  const star = (n: number, size: number) => <Icon name="star" size={size} color={n <= Math.round(at) ? c.accent : c.muted} fill={n <= Math.round(at) ? c.accent : "none"} />;
  if (!onPick)
    return (
      <View accessible accessibilityLabel={`${label}: ${at} out of 5`} style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <T v="small" tone="muted" style={{ flex: 1 }}>{label}</T>
        <View style={{ flexDirection: "row", gap: 2 }}>{[1, 2, 3, 4, 5].map((n) => <View key={n}>{star(n, 15)}</View>)}</View>
        <T v="small" style={{ width: 26, textAlign: "right", fontVariant: ["tabular-nums"] }}>{at}</T>
      </View>
    );
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center" }}>
      <T v="label" style={{ flex: 1 }}>{label}</T>
      {[1, 2, 3, 4, 5].map((n) => <Tap key={n} flat role="radio" label={`${label}: ${n} out of 5`} state={{ checked: at === n }} onPress={() => (tick(), onPick(at === n ? 0 : n))} style={{ width: 40, height: 48, alignItems: "center", justifyContent: "center", borderRadius: radius.full }}>{star(n, 24)}</Tap>)}
    </View>
  );
}
export const Rated = ({ scores }: { scores: Scores }) => (
  <View style={{ gap: 6 }}>{(Object.keys(SCORES) as (keyof Scores)[]).flatMap((k) => (scores[k] ? [<Stars key={k} label={SCORES[k]} at={scores[k]} />] : []))}</View>
);

/** What people really ask at each point, ready to post or to change first. */
function starters(e: HackBrief): [Topic, string][] {
  const here = e.mode !== "online";
  // some keep taking registrations after they begin
  const begun = !!e.startsAt && Date.parse(e.startsAt) < Date.now();
  return {
    open: [...(begun ? [["Review", ""]] : []), ["Question", "Has anyone been to an earlier edition? How was it?"], ["Question", "Can first years take part?"], ["Idea", ""], ...(here ? [["Travel", e.city ? `Who else is travelling to ${e.city}?` : "Who else is travelling there?"]] : []), ["Question", "Is the final round online or in person?"]],
    soon: [...(here ? [["Travel", "Who wants to share a cab from the station?"]] : []), ["Question", "Which track are you picking?"], ["Question", "What should I bring?"], ["Idea", ""]],
    on: [["Project", ""], ["Question", "Who can help with deployment?"], ["Question", "What are the judges asking about?"], ["Tip", ""]],
    over: [["Review", ""], ["Project", ""], ["Win", ""], ["Question", "Are the results out?"]],
  }[stage(e)] as [Topic, string][];
}
const BARE: Partial<Record<Topic, string>> = { Idea: "Test an idea on others", Project: "Show what you are building", Tip: "Share a tip", Review: "Review it", Win: "Share a win" };

/** The top of a room: where the hackathon stands, who is going, and what is worth saying now. */
export function RoomHead({ room }: { room: RoomInfo }) {
  const c = useColors();
  const { events } = useData();
  const { act } = useAccount();
  const [go, setGo] = useState({ you: room.you, n: room.going });
  const e = room.event;
  const at = stage(e);
  const listed = events.find((x) => x.id === e.id);
  const press = async () => {
    const was = go;
    const you = !was.you;
    setGo({ you, n: was.n + (you ? 1 : -1) }); // shown at once, and taken back if it did not arrive
    if (!(await act({ do: "going", event: e.id, on: you }, true))?.fine) setGo(was);
  };
  const place = [e.mode === "online" ? "Online" : e.city, when(e)].filter(Boolean).join(" · ");
  const top = (
    <>
      <Poster src={e.poster} title={e.title} style={{ width: 96, height: 72, borderRadius: radius.sm }} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label" numberOfLines={2}>{e.title}</T>
        <T v="small" tone={at === "on" ? "good" : "muted"} numberOfLines={2}>{place}</T>
        {(at !== "over" || go.n > 0) && <T v="small" tone={go.n ? "accent" : "muted"} accessibilityLiveRegion="polite">{at === "over" ? `${go.n} went` : go.n ? people(go.n) : "Nobody has said they are going yet"}</T>}
      </View>
    </>
  );
  const row = { flexDirection: "row", alignItems: "center", gap: space.md, padding: space.md } as const;
  return (
    <View style={{ gap: space.md }}>
      <View style={{ borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
        {listed ? <Tap flat role="link" label={`See ${e.title}`} onPress={() => open(e.id)} style={[row, { borderRadius: radius.lg }]}>{top}<Icon name="arrow" size={16} color={c.muted} /></Tap> : <View style={row}>{top}</View>}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingHorizontal: space.md, paddingBottom: space.md }}>
          {at === "over" ? <Button small icon="star" title="Write a review" onPress={() => toWrite(e, "Review")} style={{ flexGrow: 1, flexBasis: 140 }} /> : (
            <>
              <Button small quiet={go.you} icon={go.you ? "check" : "plus"} title={go.you ? "You're going" : "I'm going"} label={go.you ? "You are going. Tap to change" : "I'm going"} onPress={press} style={{ flexGrow: 1, flexBasis: 140 }} />
              {listed && listed.teamMax !== 1 && <Button small quiet icon="team" title="Find a team" onPress={() => router.push({ pathname: "/looking", params: { event: e.id } })} style={{ flexGrow: 1, flexBasis: 140 }} />}
            </>
          )}
        </View>
        {room.reviews > 0 && (
          <View style={{ gap: space.sm, padding: space.md, borderTopWidth: 1, borderColor: c.line }}>
            <T v="label">How it was, from {some(room.reviews, "person").replace("persons", "people")}</T>
            <Rated scores={room.scores} />
          </View>
        )}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -PAD }} contentContainerStyle={{ gap: space.sm, paddingHorizontal: PAD, paddingVertical: space.xs }}>
        {starters(e).map(([topic, text]) => (
          <Tap key={topic + text} label={`Post: ${text || BARE[topic]}`} onPress={() => toWrite(e, topic, text)} style={{ width: 172, minHeight: 88, padding: space.md, gap: space.sm, borderRadius: radius.md, backgroundColor: c.soft }}>
            <Icon name={KINDS[topic].icon} size={18} color={c.accent} />
            <T v="small" numberOfLines={3}>{text || BARE[topic]}</T>
          </Tap>
        ))}
      </ScrollView>
    </View>
  );
}
