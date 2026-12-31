import { router, Stack, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Linking, ScrollView, Share, StyleSheet, View } from "react-native";
import Animated, { useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";
import { alike, closes, countdown, day, daysLeft, lastMinute, moment, MODE_NAMES, NONE, platformName, runs, teamSize, type story } from "@web/view.ts";
import type { Hackathon } from "../../../../src/schema.ts";
import { get, PUBLIC_SITE } from "@/api";
import { EventCard, SaveButton } from "@/components/event-card";
import { Behind, Glass } from "@/components/glass";
import { Poster } from "@/components/poster";
import { Aurora } from "@/components/aurora";
import { Quiet } from "@/components/quiet";
import { Button, Icon, IconButton, T, Tag, Tap } from "@/components/ui";
import { Comments, RoomLink, TeamUp, useTalk, Votes } from "@/components/talk";
import { useData } from "@/data";
import { useFrame } from "@/frame";
import { Enter, Pop } from "@/motion";
import type { PATHS } from "@web/icons.ts";
import { read, write } from "@/store";
import { radius, space, useColors } from "@/theme";

type Story = ReturnType<typeof story>;

export default function EventScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { events, loading, failed, refresh, platforms, saved, toggleSaved } = useData();
  const e = events.find((x) => x.id === id);
  if (!e)
    return (
      <>
        <Stack.Screen options={{ headerShown: true, title: "" }} />
        {loading ? <Quiet mood="find" title="Finding this hackathon" />
          // an old list cannot say whether it has closed or is only new
          : failed ? <Quiet mood="offline" title="This hackathon could not be loaded" text="Check your connection." action="Try again" onPress={refresh} />
          : <Quiet mood="lost" title="This event has closed or moved" text="Registration may have ended since you saw it." action="See open hackathons" onPress={() => router.replace("/")} />}
      </>
    );
  return <Event key={e.id} e={e} all={events} platforms={platforms} saved={saved} onSave={toggleSaved} />;
}

/** The time left, redrawn every second. */
function Countdown({ deadline, urgent }: { deadline: string; urgent: boolean }) {
  const c = useColors();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <View style={{ flexDirection: "row", gap: space.sm }} accessible accessibilityLabel={closes(deadline)}>
      {countdown(deadline, now).split(" ").map((part) => (
        <View key={part.replace(/\d/g, "")} style={{ flex: 1, alignItems: "center", paddingVertical: space.md, borderRadius: radius.md, backgroundColor: urgent ? c.raised : c.soft }}>
          <Pop when={part}>
            <T v="display" tone={urgent ? "urgent" : "ink"} style={{ fontVariant: ["tabular-nums"] }}>{part.replace(/\D+$/, "")}</T>
          </Pop>
          <T v="tiny" tone="muted">{{ d: "days", h: "hours", m: "min", s: "sec" }[part.replace(/^\d+/, "")] ?? part}</T>
        </View>
      ))}
    </View>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: space.md }}>
      <T v="headline" accessibilityRole="header">{title}</T>
      {children}
    </View>
  );
}

/** One fact with its icon: when, or where. */
function Fact({ icon, title, note }: { icon: keyof typeof PATHS; title: string; note?: string }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", gap: space.lg, alignItems: "center" }}>
      <View style={{ width: 48, height: 48, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: c.soft }}>
        <Icon name={icon} color={c.ink} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label" selectable>{title}</T>
        {note && <T v="small" tone="muted">{note}</T>}
      </View>
    </View>
  );
}

function Event({ e, all, platforms, saved, onSave }: { e: Hackathon; all: Hackathon[]; platforms: Parameters<typeof platformName>[1]; saved: string[]; onSave: (id: string) => void }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const [room, setRoom] = useState(0);
  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((x) => {
    y.set(x.contentOffset.y);
  });
  // the bar turns to glass, and the name moves up into it, once the artwork has gone by
  const barStyle = useAnimatedStyle(() => ({ opacity: Math.min(1, Math.max(0, y.get() / 60)) }));
  const nameStyle = useAnimatedStyle(() => {
    const t = Math.min(1, Math.max(0, (y.get() - 200) / 60));
    return { opacity: t, transform: [{ translateY: (1 - t) * 8 }] };
  });
  // the artwork leaves a little slower than the page, so it lies deeper
  const artStyle = useAnimatedStyle(() => ({ transform: [{ translateY: Math.max(0, y.get()) * 0.18 }, { scale: 1 - Math.min(0.06, Math.max(0, y.get()) / 4000) }] }));
  const [told, setTold] = useState<Story | null>(() => read<Story | null>(`story:${e.id}`, null));
  const [more, setMore] = useState(false);
  const talk = useTalk(e.id);
  const page = useRef<Animated.ScrollView>(null);
  const talkAt = useRef(0);
  useEffect(() => {
    get<Story>(`events/${encodeURIComponent(e.id)}`).then(
      (next) => {
        setTold(next);
        write(`story:${e.id}`, next);
      },
      (problem) => console.warn(`story not loaded: ${problem.message}`),
    );
  }, [e.id]);
  const deadline = lastMinute(e.registrationDeadline);
  const left = daysLeft(deadline);
  const where = e.mode === "online" ? "Online, join from anywhere" : [...new Set([e.venue, ...[e.city, e.state, e.country].filter((v) => v && !e.venue?.toLowerCase().includes(v.toLowerCase()))].filter(Boolean))].join(", ").replace(/,(?=\p{L})/gu, ", ") || NONE;
  // a place we can point a map at: never for an online event, and never a placeholder like "TBA"
  const venue = e.venue && !/^(tba|tbd|online|virtual|to be |not )/i.test(e.venue.trim()) ? e.venue : null;
  const spot = e.mode !== "online" && (venue || e.city) ? where : null;
  const q = spot ? encodeURIComponent(spot) : "";
  const listedOn = [...new Set(e.links.map((l) => platformName(l.source, platforms)))].join(", ");

  const link = PUBLIC_SITE ? `${PUBLIC_SITE}/event/${e.id}` : e.links[0]!.url;
  const invite = `${e.title}${deadline ? `: registration closes ${day(deadline)}` : ""}. Want to team up?`;
  const send = () => Share.share({ message: `${invite}\n${link}` }).catch(() => {});
  const stamp = (t: number) => new Date(t).toISOString().replace(/[-:]|\.\d{3}/g, "");
  const calendar = () => {
    const end = Date.parse(deadline!);
    const text = `Registration closes ${moment(deadline)}. Check the official page: ${e.links[0]!.url}`;
    Linking.openURL(`https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`Register: ${e.title}`)}&dates=${stamp(end - 3_600_000)}/${stamp(end)}&details=${encodeURIComponent(text)}`);
  };

  const steps = [
    ...(deadline ? [{ name: "Registration closes", at: deadline, when: moment(deadline) }] : []),
    ...(told?.rounds ?? []).filter((r) => r.start || r.end).map((r) => ({ name: r.name, at: (r.start ?? r.end)!, when: r.start && r.end && day(r.start) !== day(r.end) ? `${day(r.start)} to ${day(r.end)}` : day(r.start ?? r.end) })),
    // rounds already tell when it happens
    ...(told?.rounds.length ? [] : [e.startsAt && { name: "Hacking starts", at: e.startsAt, when: day(e.startsAt) }, e.endsAt && { name: "It wraps up", at: e.endsAt, when: day(e.endsAt) }].flatMap((s) => s || [])),
  ].sort((a, b) => a.at.localeCompare(b.at));

  const stats: [string, string][] = [
    ["Prize", e.prize?.replace(" in listed cash prizes", " cash") ?? NONE],
    ["Team size", teamSize(e) ?? NONE],
    ["Entry", e.isFree === null ? NONE : e.isFree ? "Free" : "Paid"],
    ["Runs", runs(e) ?? NONE],
    ...(told?.joined ? [["Signed up", told.joined.toLocaleString("en-IN")] as [string, string]] : []),
    ...(e.audience ? [["Limited to", e.audience] as [string, string]] : []),
  ];
  const next = alike(e, all, 3);

  const paragraphs = told?.about?.text.split(/\n{2,}/).filter(Boolean) ?? [e.description];
  // the first screenful stays open; the rest waits behind "Read more"
  let cut = 0;
  for (let shown = 0; cut < paragraphs.length && shown < 700; cut++) shown += paragraphs[cut]!.length;

  const panel = { borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low, padding: space.lg, gap: space.md };
  // two columns once there is room for reading beside registering
  const { short } = useFrame();
  const two = room >= (short ? 640 : 860);
  const head = inset.top + 56;
  const has = saved.includes(e.id);
  const votes = <Votes talk={talk} onComments={() => page.current?.scrollTo({ y: talkAt.current - head - space.lg })} />;

  const poster = (
    <Animated.View style={[{ borderRadius: radius.lg, boxShadow: c.lift }, artStyle]}>
      <Poster src={e.poster} title={e.title} big style={{ aspectRatio: short ? 2.6 : 1.85, borderRadius: radius.lg }} />
    </Animated.View>
  );
  const intro = (
    <Enter order={2} style={{ gap: space.lg }}>
      <View style={{ gap: space.md }}>
        {/* a very long name would push the dates and the countdown off a phone's first screen */}
        <T v={e.title.length > 60 ? "headline" : "display"} accessibilityRole="header" selectable>{e.title}</T>
        {(e.mode || !!told?.themes.length) && (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {e.mode && <Tag title={MODE_NAMES[e.mode]} tone="accent" />}
            {told?.themes.slice(0, 4).map((t) => <Tag key={t} title={t} />)}
          </View>
        )}
      </View>
      <Fact icon="calendar" title={deadline ? `Registration ${left !== null && left <= 1 ? closes(deadline).toLowerCase() : `closes ${day(deadline)}`}` : "Deadline not announced"} note={deadline ? moment(deadline)! : "Check the official page."} />
      <Fact icon={e.mode === "online" ? "globe" : "pin"} title={where === NONE ? "Place not announced" : where} />
    </Enter>
  );
  const facts = (
    <View style={[panel, { flexDirection: "row", flexWrap: "wrap", gap: 0, paddingVertical: space.sm }]}>
      {stats.map(([name, value]) => (
        <View key={name} style={{ width: "50%", paddingVertical: space.sm, paddingRight: space.md, gap: 2 }}>
          <T v="tiny" tone="muted">{name}</T>
          <T v="label" selectable>{value}</T>
        </View>
      ))}
    </View>
  );
  const shares: [keyof typeof PATHS, string, string, () => void][] = [
    ["share", "Share", "Send to your team", send],
    ["whatsapp", "WhatsApp", "Share on WhatsApp", () => Linking.openURL(`https://wa.me/?text=${encodeURIComponent(`${invite}\n${link}`)}`)],
    ["telegram", "Telegram", "Share on Telegram", () => Linking.openURL(`https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(invite)}`)],
    ["linkedin", "LinkedIn", "Share on LinkedIn", () => Linking.openURL(`https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`)],
  ];
  const sharing = (
    <View style={{ flexDirection: "row" }}>
      {shares.map(([icon, name, label, press]) => (
        <Tap key={name} onPress={press} label={label} style={{ flex: 1, alignItems: "center", gap: space.xs, paddingVertical: space.sm, borderRadius: radius.md }}>
          <View style={{ width: 48, height: 48, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: c.raised }}>
            <Icon name={icon} />
          </View>
          <T v="tiny" tone="muted">{name}</T>
        </Tap>
      ))}
    </View>
  );
  const registerButtons = e.links.map((l, i) => <Button key={l.url} quiet={i > 0} title={`Register on ${platformName(l.source, platforms)}`} onPress={() => Linking.openURL(l.url)} />);
  const calendarButton = deadline && <Button quiet icon="calendar" title="Add to calendar" onPress={calendar} />;

  const team = <View style={{ gap: space.sm }}>{e.teamMax !== 1 && <TeamUp id={e.id} />}<RoomLink id={e.id} /></View>;
  const reading = (
    <>
      <Section title="About">
        {paragraphs.slice(0, more ? paragraphs.length : cut).map((p, i) => <T key={i} selectable>{p}</T>)}
        {paragraphs.length > cut && (
          <Button quiet title={more ? "Read less" : "Read more"} style={{ alignSelf: "flex-start", minHeight: 44 }} onPress={() => {
            setMore(!more);
          }} />
        )}
        {told?.about && (
          <Tap flat onPress={() => Linking.openURL(told.about!.url)} role="link" style={{ minHeight: 48, justifyContent: "center" }}>
            <T v="small" tone="muted">As written on {platformName(told.about.source, platforms)}. Contact details are left out. <T v="small" tone="accent">Read it there</T></T>
          </Tap>
        )}
      </Section>

      {steps.length > 0 && (
        <Section title="The run sheet">
          <View style={[panel, { gap: 0 }]}>
            {steps.map((s, i) => {
              const past = Date.parse(s.at) < Date.now();
              return (
                <View key={`${s.name}${s.at}`} style={{ flexDirection: "row", gap: space.md }}>
                  <View style={{ alignItems: "center", width: 12 }}>
                    <View style={{ width: 12, height: 12, borderRadius: radius.full, marginTop: 4, backgroundColor: past ? c.line : c.accent }} />
                    {i < steps.length - 1 && <View style={{ flex: 1, width: 2, backgroundColor: c.line }} />}
                  </View>
                  <View style={{ flex: 1, paddingBottom: i < steps.length - 1 ? space.lg : 0, opacity: past ? 0.6 : 1 }}>
                    <T v="label">{s.name}</T>
                    <T v="small" tone="muted">{s.when}</T>
                  </View>
                </View>
              );
            })}
          </View>
        </Section>
      )}

      {!!told?.prizes.length && (
        <Section title="What you can win">
          <View style={panel}>
            {told.prizes.map((p, i) => (
              <View key={i} style={{ flexDirection: "row", gap: space.md }}>
                <View style={{ paddingTop: 2 }}>
                  <Icon name="trophy" size={18} color={c.ink} />
                </View>
                <T style={{ flex: 1 }}>{p}</T>
              </View>
            ))}
          </View>
        </Section>
      )}

      {!!told?.eligibility.length && (
        <Section title="Who can join">
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{told.eligibility.map((x) => <Tag key={x} title={x} />)}</View>
        </Section>
      )}

      {/* a small preview, low on the page: useful, but never in the way of registering */}
      {spot && (
        <Section title="Where it happens">
          <View style={{ height: 180, borderRadius: radius.lg, overflow: "hidden", backgroundColor: c.raised }}>
            <WebView
              source={{ html: `<meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,iframe{margin:0;border:0;width:100%;height:100%;overflow:hidden}</style><iframe src="https://www.google.com/maps?q=${q}&output=embed" referrerpolicy="no-referrer"></iframe>`, baseUrl: "https://www.google.com" }}
              // the preview stays a preview: anything tapped inside it opens in the phone's own apps
              onShouldStartLoadWithRequest={(r) => {
                if (r.url.startsWith("about:") || r.url === "https://www.google.com/" || r.url.includes("output=embed")) return true;
                if (/^https:\/\//.test(r.url)) Linking.openURL(r.url);
                return false;
              }}
              nestedScrollEnabled
              accessibilityLabel={`Map of ${spot}`}
            />
          </View>
          {!venue && <T v="small" tone="muted">The exact venue is not announced, so this shows the city.</T>}
          <View style={{ flexDirection: "row", gap: space.md }}>
            <Button quiet icon="locate" title="Directions" onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${q}`)} style={{ flex: 1 }} />
            <Button quiet icon="map" title="Google Maps" onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${q}`)} style={{ flex: 1 }} />
          </View>
        </Section>
      )}

      <View style={{ gap: space.xs }}>
        {e.organiser && <T v="small" tone="muted">Hosted by <T v="small">{e.organiser}</T></T>}
        <T v="small" tone="muted">Listed on {listedOn}. Last checked {moment(e.lastSeenAt)}.</T>
      </View>

      {next.events.length > 0 && (
        <Section title={next.title}>
          <View style={{ gap: space.sm }}>
            {next.events.map((x) => <EventCard key={x.id} e={x} platforms={platforms} row saved={saved.includes(x.id)} onSave={onSave} />)}
          </View>
        </Section>
      )}

      {/* last, so a long talk never pushes the facts away; the button beside the votes jumps here */}
      <View onLayout={(x) => { talkAt.current = x.nativeEvent.layout.y; }}>
        <Section title={talk.said?.comments.length ? `Comments (${talk.said.comments.length})` : "Comments"}>
          <Comments talk={talk} />
        </Section>
      </View>
    </>
  );

  const disc = { backgroundColor: c.dark ? "rgba(26,26,29,0.78)" : "rgba(255,255,255,0.86)", boxShadow: c.low };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: c.bg }} onLayout={(x) => setRoom(x.nativeEvent.layout.width)}>
      <Behind of="event">
      <Aurora art={e.poster} />
      {two ? (
        <View style={{ flex: 1, flexDirection: "row", justifyContent: "center", gap: space.xl, paddingHorizontal: space.xl }}>
          <Animated.ScrollView ref={page} keyboardShouldPersistTaps="handled" style={{ flex: 1, maxWidth: 720 }} contentContainerStyle={{ gap: space.xl, paddingTop: head + space.sm, paddingBottom: inset.bottom + space.xxl }} onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
            {poster}
            {intro}
            {reading}
          </Animated.ScrollView>
          {/* registering stays on screen however far the reading goes */}
          <ScrollView style={{ width: Math.min(360, room * 0.4), flexGrow: 0 }} contentContainerStyle={{ gap: space.lg, paddingTop: head + space.sm, paddingBottom: inset.bottom + space.xl }} showsVerticalScrollIndicator={false}>
            <View style={panel}>
              {deadline && <Countdown deadline={deadline} urgent={left !== null && left <= 3} />}
              {registerButtons}
              {calendarButton}
            </View>
            {votes}
            {team}
            {facts}
            {sharing}
          </ScrollView>
        </View>
      ) : (
          <Animated.ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ alignItems: "center", paddingBottom: inset.bottom + 108 }} onScroll={onScroll} scrollEventThrottle={16}>
            <View style={{ width: "100%", maxWidth: 720, paddingHorizontal: space.lg, paddingTop: head + space.xs, gap: space.xl }}>
              {poster}
              {intro}
              {deadline && <Countdown deadline={deadline} urgent={left !== null && left <= 3} />}
              {votes}
              {team}
              {facts}
              <View style={{ gap: space.sm }}>
                {calendarButton}
                {sharing}
              </View>
              {reading}
            </View>
          </Animated.ScrollView>
      )}
      </Behind>

      <View style={{ position: "absolute", top: 0, left: 0, right: 0, height: head, paddingTop: inset.top, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, barStyle]}><Glass of="event" edge="bottom" /></Animated.View>
        <IconButton name="back" label="Back" size={44} style={disc} onPress={() => (router.canGoBack() ? router.back() : router.replace("/"))} />
        <Animated.View style={[{ flex: 1 }, nameStyle]} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
          <T v="title" numberOfLines={1}>{e.title}</T>
        </Animated.View>
        <Pop when={has}>
          <IconButton name="save" size={44} style={disc} label={`${has ? "Remove" : "Save"} ${e.title}`} state={{ selected: has }} color={has ? c.accent : c.ink} fill={has ? c.accent : "none"} onPress={() => onSave(e.id)} />
        </Pop>
        <IconButton name="share" label="Share" size={44} style={disc} onPress={send} />
      </View>

      {/* the one thing to do here, always under the thumb, on glass over the page */}
      {!two && (
        <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: inset.bottom + space.md, alignItems: "center" }}>
          <Glass of="event" />
          <View style={{ width: "100%", maxWidth: 688, flexDirection: "row", gap: space.sm }}>
            {e.links.map((l, i) => <Button key={l.url} quiet={i > 0} title={`${i ? "" : "Register on "}${platformName(l.source, platforms)}`} onPress={() => Linking.openURL(l.url)} style={i ? undefined : { flex: 1 }} />)}
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}
