/** Everything a person can set, in one place: their account, what may ring, how it looks. */
import Constants from "expo-constants";
import { router, type Href } from "expo-router";
import { useIsFocused } from "expo-router/react-navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Linking, Platform, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { matching, type Rules } from "@/alert-rules";
import { keepWatch, markSeen, mayRing, rules, tryOut } from "@/alerts";
import { useAccount } from "@/account";
import { SITE, words } from "@/api";
import { Aurora } from "@/components/aurora";
import { Crew } from "@/components/crew";
import { PAD, useFoot } from "@/components/event-list";
import { Avatar, Switch } from "@/components/form";
import { Behind } from "@/components/glass";
import { say, sorry } from "@/components/snack";
import { Button, Icon, T, Tap } from "@/components/ui";
import type { IconName } from "@web/icons.ts";
import { useData } from "@/data";
import { Enter, Glide } from "@/motion";
import { read, write } from "@/store";
import { radius, setLook, space, useColors, type Look } from "@/theme";

function Group({ title, children }: { title: string; children: ReactNode }) {
  const c = useColors();
  return (
    <View style={{ gap: space.sm }}>
      <T v="label" tone="muted" accessibilityRole="header" style={{ paddingHorizontal: space.xs }}>{title}</T>
      <View style={{ paddingHorizontal: space.lg, paddingVertical: space.sm, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>{children}</View>
    </View>
  );
}
const Line = () => <View style={{ height: 1, backgroundColor: useColors().line, opacity: 0.6 }} />;

/** These makers stop an app that is closed from waking up, so its alerts wait until it is opened, unless the owner allows it. */
const maker = String((Platform.constants as { Manufacturer?: string } | undefined)?.Manufacturer ?? "");
const blocks = /^(xiaomi|redmi|poco|oppo|realme|oneplus|vivo|iqoo|huawei|honor|infinix|tecno|itel)$/i.test(maker);

/** A row that leads somewhere. */
function Row({ icon, title, note, onPress, role = "button" }: { icon: IconName; title: string; note?: string; onPress: () => void; role?: "button" | "link" }) {
  const c = useColors();
  return (
    <Tap flat role={role} label={note ? `${title}. ${note}` : title} onPress={onPress} style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56, paddingVertical: space.sm }}>
      <Icon name={icon} size={20} color={c.ink} />
      <View style={{ flex: 1, gap: 2 }}>
        <T v="label">{title}</T>
        {note && <T v="small" tone="muted">{note}</T>}
      </View>
      <Icon name="arrow" size={16} color={c.muted} />
    </Tap>
  );
}

const LOOKS: { key: Look; name: string; icon: IconName }[] = [{ key: "phone", name: "Phone", icon: "phone" }, { key: "light", name: "Light", icon: "sun" }, { key: "dark", name: "Dark", icon: "moon" }];

export default function Settings() {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const foot = useFoot();
  const seen = useIsFocused();
  const { events, platforms, reminding, remind } = useData();
  const { me, known, inside, blocked, act, reload, signOut, remove } = useAccount();
  const [sure, setSure] = useState(false);
  const [r, setR] = useState<Rules>(rules);
  const [people, setPeople] = useState(() => read("ring-people", true));
  const [look, setLooks] = useState<Look>(() => read<Look | null>("theme", null) ?? "phone");
  // whether the phone lets Hackzy ring at all: it can be changed outside the app
  const [may, setMay] = useState(true);
  useEffect(() => {
    if (!seen) return;
    setR(rules()); // the picks are made on a page of their own
    mayRing(false).then(setMay, () => {});
  }, [seen]);

  const change = (patch: Partial<Rules>) => {
    const next = { ...rules(), ...patch };
    write("alerts", next);
    setR(next);
  };
  const ask = async () => {
    const yes = await mayRing(true);
    setMay(yes);
    return yes;
  };
  // one tap is enough: if the phone has to be asked first, a yes also switches it on
  const turnNew = async () => {
    const on = !(r.on && may);
    if (on && !(await ask())) return;
    // what is open today is on the list already: ring for what comes next
    if (on && !r.on) markSeen(events);
    change({ on });
    await keepWatch(!!me);
  };
  const turnClosing = async () => {
    const on = !(reminding && may);
    if (on && !(await ask())) return;
    remind(on);
  };
  const turnPeople = async () => {
    const on = !(people && may);
    if (on && !(await ask())) return;
    write("ring-people", on);
    setPeople(on);
    await keepWatch(!!me);
  };
  const fits = matching(events, r, platforms);
  const rings = may && (r.on || reminding || (!!me && people));
  const page = (name: string) => Linking.openURL(`${SITE}/${name}`).catch(() => sorry("This page could not be opened."));

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <Behind of="settings">
        <Aurora />
        <ScrollView contentContainerStyle={{ width: "100%", maxWidth: 680, alignSelf: "center", paddingTop: inset.top + space.lg, paddingHorizontal: PAD, paddingBottom: foot, gap: space.xl }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md }}>
            <T v="display" accessibilityRole="header">Settings</T>
            {/* awake with the bell while anything may ring */}
            <Crew mood={rings ? "ring" : "sleep"} size={92} paused={!seen} />
          </View>

          <Group title="Account">
            {me ? (
              <>
                <Tap flat label={`${me.name}. Edit your profile`} onPress={() => router.push("/profile")} style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 72, paddingVertical: space.sm }}>
                  <Avatar name={me.name} src={me.picture} size={52} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <T v="title" numberOfLines={1}>{me.name}</T>
                    <T v="small" tone="muted">Edit your profile</T>
                  </View>
                  <Icon name="arrow" size={16} color={c.muted} />
                </Tap>
                <Line />
                <Tap flat label="Sign out" onPress={() => signOut()} style={{ minHeight: 52, justifyContent: "center" }}><T v="label" tone="urgent">Sign out</T></Tap>
              </>
            ) : inside && !known ? <Row icon="person" title="Your account could not be loaded" note="You are still signed in. Tap to try again." onPress={reload} />
            : <Row icon="person" title="Sign in" note="To find teammates, chat, vote and comment." onPress={() => router.push("/signin")} />}
          </Group>

          <Group title="Notifications">
            {!may && (
              <>
                <Row icon="bell" title="Allow notifications" note="They are switched off for Hackzy on this phone." onPress={() => ask().then((yes) => (yes ? undefined : Linking.openSettings()))} />
                <Line />
              </>
            )}
            <Switch title="New hackathons" note="Looked for every hour or so, also while the app is closed." on={r.on && may} onPress={turnNew} />
            {r.on && may && (
              <Enter from={-6}>
                <Row icon="sliders" title="Choose which ones" note={`${fits.length} open today ${fits.length === 1 ? "fits" : "fit"} your picks`} onPress={() => router.push("/alerts" as Href)} />
                <Switch title="Quiet at night" note="New ones found between 10 pm and 8 am wait for the morning." on={r.quiet} onPress={() => change({ quiet: !r.quiet })} />
              </Enter>
            )}
            <Line />
            <Switch title="Closing reminders" note="The day before registration closes, for what you saved." on={reminding && may} onPress={turnClosing} />
            {me && (
              <>
                <Line />
                <Switch title="Messages and replies" note="When a teammate writes, or someone answers your post." on={people && may} onPress={turnPeople} />
              </>
            )}
            {rings && (
              <>
                <Line />
                <Row icon="send" title="Send a test notification" onPress={() => ask().then((yes) => (yes ? tryOut(fits) : undefined))} />
                {blocks && <><Line /><Row icon="phone" title="Get alerts while Hackzy is closed" note="Your phone stops them at first. Tap, then turn on Autostart (or Auto launch)." onPress={() => Linking.openSettings().catch(() => sorry("The phone's settings could not be opened."))} /></>}
              </>
            )}
          </Group>

          <Group title="Appearance">
            <View accessibilityRole="radiogroup" style={{ flexDirection: "row", gap: space.xs, paddingVertical: space.xs }}>
              {LOOKS.map(({ key, name, icon }) => (
                <Tap key={key} flat role="radio" label={name} state={{ checked: look === key }} onPress={() => (setLooks(key), setLook(key))} style={{ flex: 1, minHeight: 64, alignItems: "center", justifyContent: "center", gap: space.xs, borderRadius: radius.md }}>
                  <Glide style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.md, backgroundColor: c.soft, opacity: look === key ? 1 : 0, transform: [{ scale: look === key ? 1 : 0.9 }] }} />
                  <View style={{ alignItems: "center", gap: space.xs }}>
                    <Icon name={icon} size={20} color={look === key ? c.accent : c.muted} />
                    <T v="label" tone={look === key ? "accent" : "muted"}>{name}</T>
                  </View>
                </Tap>
              ))}
            </View>
          </Group>

          {blocked.length > 0 && (
            <Group title="Blocked people">
              {blocked.map((b) => (
                <View key={b.id} style={{ flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 56 }}>
                  <T v="label" numberOfLines={1} style={{ flex: 1 }}>{b.name}</T>
                  <Button quiet small title="Unblock" label={`Unblock ${b.name}`} onPress={() => act({ do: "unblock", user: b.id }).then(reload)} />
                </View>
              ))}
            </Group>
          )}

          <Group title="About">
            <Row icon="shield" role="link" title="Privacy" onPress={() => page("privacy")} />
            <Line />
            <Row icon="list" role="link" title="Terms" onPress={() => page("terms")} />
          </Group>
          {me && (sure ? (
            <Group title="Delete my account">
              <View style={{ gap: space.sm, paddingVertical: space.md }}>
                <T v="small">This deletes your profile, chats, votes, comments and any team you started. It cannot be undone.</T>
                <Button danger title="Delete everything" onPress={() => remove().then(() => say("Your account and everything in it is deleted."), (e) => sorry(`Not deleted. ${words(e)}`))} />
                <Button quiet title="Keep my account" onPress={() => setSure(false)} />
              </View>
            </Group>
          ) : <Tap onPress={() => setSure(true)} style={{ alignSelf: "center", minHeight: 48, justifyContent: "center", paddingHorizontal: space.lg, borderRadius: radius.full }}><T v="small" tone="muted">Delete my account</T></Tap>)}
          <T v="small" tone="muted" style={{ textAlign: "center" }}>Hackzy {Constants.expoConfig?.version}</T>
        </ScrollView>
      </Behind>
    </View>
  );
}
