/** The person's own profile: what others see, and who may see it. */
import { router, Stack } from "expo-router";
import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount, type Me } from "@/account";
import { Aurora } from "@/components/aurora";
import { Avatar, Field, Label, Lines, Switch } from "@/components/form";
import { SignIn } from "@/components/sign-in";
import { say, sorry } from "@/components/snack";
import { cityHere } from "@/near-me";
import { Button, Chip, Icon, T, Tap } from "@/components/ui";
import { useData } from "@/data";
import { GOALS, HACKS, INTERESTS, lacks, LINES, PAGES, ROLES, TIMES, YEARS, type LineKey, type PageKey, type Pages } from "../../../src/shapes.ts";
import { useLeave } from "@/leave";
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

/** What a folded part holds, in a few words. */
const some = (of: unknown[], none: string) => { const n = of.filter(Boolean).length; return n ? `${n} added` : none; };
const bare = (url: string) => url.replace("https://", "");
const list = (typed: string, by: string) => typed.split(by).filter((s) => s.trim());

/** A part of the optional rest: one line that says what is in it, until it is opened. */
function Part({ title, has, forced, children }: { title: string; has: string; forced: boolean; children: ReactNode }) {
  const c = useColors();
  const [picked, setOpen] = useState(false);
  const open = picked || forced;
  return (
    <View style={{ borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low }}>
      <Tap flat label={`${title}. ${has}`} state={{ expanded: open }} onPress={() => setOpen(!open)} style={{ minHeight: 68, flexDirection: "row", alignItems: "center", gap: space.md, paddingHorizontal: space.lg, borderRadius: radius.lg }}>
        <View style={{ flex: 1 }}>
          <T v="title">{title}</T>
          <T v="small" tone="muted" numberOfLines={1}>{has}</T>
        </View>
        <Icon name={open ? "close" : "plus"} size={20} color={c.muted} />
      </Tap>
      {open && <View style={{ gap: space.lg, padding: space.lg, paddingTop: space.sm }}>{children}</View>}
    </View>
  );
}

function Form({ me }: { me: Me }) {
  const c = useColors();
  const inset = useSafeAreaInsets();
  const { save, act, reload } = useAccount();
  const { events } = useData();
  const wanted = me.lookingFor.flatMap((id) => events.find((e) => e.id === id) ?? []);
  const [f, setF] = useState({ college: me.college ?? "", city: me.city ?? "", about: me.about ?? "", skills: me.skills.join(", "), linkedin: bare(me.linkedin ?? "").replace("www.", ""), contact: me.contact ?? "", site: me.site ?? "", headline: me.headline ?? "", course: me.course ?? "", languages: me.languages.join(", "), year: me.year ?? "", hacks: me.hacks ?? "", goal: me.goal ?? "", time: me.time ?? "" });
  const [rows, setRows] = useState(() => Object.fromEntries(LINES.map((l) => [l.key, me[l.key].join("\n")])) as Record<LineKey, string>);
  const [pages, setPages] = useState<Pages>(() => Object.fromEntries(Object.entries(me.pages).map(([k, url]) => [k, bare(url)])));
  // the two most students have; the rest wait as chips until they are wanted
  const [sites, setSites] = useState<PageKey[]>(() => PAGES.map((p) => p.key).filter((k) => k === "x" || (k === "github" && !me.github) || me.pages[k]));
  const [interests, setInterests] = useState(me.interests);
  const [roles, setRoles] = useState(me.roles);
  const [open, setOpen] = useState(me.open || !me.ready);
  const [adult, setAdult] = useState(me.ready);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  // counted as it is typed, the most useful part first
  const total = 11;
  const left = lacks({ ...me, ...f, languages: me.languages, roles, skills: list(f.skills, ","), achievements: list(rows.achievements, "\n"), projects: list(rows.projects, "\n"), pages } as Me);
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const box = (key: keyof typeof f) => ({ value: f[key], onChangeText: (v: string) => setF((now) => ({ ...now, [key]: v })) });
  const wrong = (word: string) => errors.some((e) => e.startsWith(word));
  const known = new Set(f.skills.toLowerCase().split(",").map((s) => s.trim()));
  const offer = [...new Set([...(me.github?.languages ?? []), ...roles.flatMap((r) => OFTEN[r] ?? [])])].filter((l) => !known.has(l.toLowerCase())).slice(0, 10);
  const now = JSON.stringify([f, rows, pages, interests, roles, open, adult]);
  const [before] = useState(now);
  const leave = useLeave(now !== before, "Leave your profile?");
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
    const here = await cityHere();
    setFinding(false);
    if ("why" in here) sorry(here.why);
    else setF((now) => ({ ...now, city: here.city }));
  };
  // the few things a profile is no use without. Said at the field itself, once saving was tried
  const missing = { roles: !roles.length && "Pick at least one.", skills: !list(f.skills, ",").length && "Add at least one skill.", college: !f.college.trim() && "Add your college.", adult: !adult && "Tick this to have a profile." };
  const same = me.ready && now === before && !Object.values(missing).some(Boolean);
  const lack = (key: keyof typeof missing) => tried ? missing[key] : false;
  const send = async () => {
    if (busy || same) return;
    if (Object.values(missing).some(Boolean)) {
      setTried(true);
      sorry("A few things are still needed.");
      if (missing.roles || missing.skills || missing.college) page.current?.scrollTo({ y: 0, animated: true });
      else page.current?.scrollToEnd();
      return;
    }
    setBusy(true);
    const found = await save({ ...f, ...rows, pages, interests, roles, lookingFor: me.lookingFor, ...(open && { open: "on" }), ...(adult && { adult: "on" }) });
    setBusy(false);
    setErrors(found);
    if (found.length) return page.current?.scrollTo({ y: 0, animated: true });
    done();
    say(open ? "Saved. Teams can find you now." : "Profile saved.");
    leave(() => (router.canGoBack() ? router.back() : router.dismissTo("/people")));
  };
  const panel = { padding: space.lg, gap: space.lg, borderRadius: radius.lg, backgroundColor: c.card, boxShadow: c.low };

  return (
    <KeyboardAvoidingView behavior="padding" keyboardVerticalOffset={inset.top + 56} style={{ flex: 1, backgroundColor: c.bg }}>
      {me.ready && <Stack.Screen options={{ headerRight: () => <Button small quiet title="Preview" label="See your profile as others do" onPress={() => router.push({ pathname: "/person/[id]", params: { id: me.id } })} /> }} />}
      <Aurora />
      <ScrollView ref={page} keyboardShouldPersistTaps="handled" contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: space.lg, paddingBottom: space.xl, gap: space.xl }}>
        <View style={{ flexDirection: "row", gap: space.lg, alignItems: "center" }}>
          <Avatar name={me.name} src={me.picture} size={72} />
          <View style={{ flex: 1, gap: 2 }}>
            <T v="headline" numberOfLines={2}>{me.name}</T>
            <T v="small" tone="muted">{left.length ? `Next, add ${left[0]}.` : "Your profile is complete."}</T>
            <View accessibilityLabel={`${total - left.length} of ${total} parts filled`} style={{ height: 6, marginTop: 6, borderRadius: 3, overflow: "hidden", backgroundColor: c.raised }}>
              <View style={{ width: `${Math.round((100 * (total - left.length)) / total)}%`, height: 6, borderRadius: 3, backgroundColor: c.accent }} />
            </View>
          </View>
        </View>

        {errors.length > 0 && <View accessibilityRole="alert" style={{ padding: space.lg, gap: space.xs, borderRadius: radius.md, borderWidth: 1.5, borderColor: c.urgent }}>{errors.map((e) => <T key={e} v="small" tone="urgent">{e}</T>)}</View>}

        <View style={panel}>
          <View style={{ gap: space.md }}>
            <Label text="What do you do on a team?" need />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {ROLES.map((r) => <Chip key={r} title={r} on={roles.includes(r)} onPress={() => (setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r]))} />)}
            </View>
            {lack("roles") && <T v="small" tone="urgent" accessibilityRole="alert">{lack("roles")}</T>}
          </View>
          <Field need label="What are you good at?" {...box("skills")} maxLength={400} placeholder="React, Python, Figma" note={offer.length ? "Tap to add, or type your own with commas." : "Up to ten, with commas between them."} error={lack("skills") || wrong("Skills")} autoCapitalize="none" />
          {offer.length > 0 && (
            <View style={{ marginTop: -space.xs }}>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>{offer.map((l) => <Chip key={l} icon="plus" title={l} onPress={() => (setF((now) => ({ ...now, skills: [now.skills.trim().replace(/,$/, ""), l].filter(Boolean).join(", ") })))} />)}</View>
            </View>
          )}
          <Field need label="College" {...box("college")} maxLength={80} placeholder="COEP Technological University" error={lack("college") || wrong("College")} autoCapitalize="words" />
        </View>

        <View style={panel}>
          <Field label="About you" {...box("about")} maxLength={300} multiline placeholder="What you have built, and what you want to build next" error={wrong("About")} />
          <Field label="Course" {...box("course")} maxLength={80} placeholder="B.Tech, Computer Engineering" error={wrong("Course")} autoCapitalize="words" />
          {one("Year", "year", YEARS)}
          <Field label="City" {...box("city")} maxLength={60} error={wrong("City")} autoCapitalize="words" note="Others see the city, never where you are." />
          <Button quiet icon="locate" title={finding ? "Finding your city" : "Use the city I am in"} onPress={findCity} />
        </View>

        <Part title="More about you" has={some([f.headline, interests.length, f.languages], "Headline, interests, languages")} forced={["Headline", "Languages"].some(wrong)}>
          <Field label="Headline" {...box("headline")} maxLength={100} placeholder="Backend developer who likes maps and buses" error={wrong("Headline")} />
          <View style={{ gap: space.md }}>
            <T v="label">What you like to work on</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              {INTERESTS.map((i) => <Chip key={i} title={i} on={interests.includes(i)} onPress={() => setInterests(interests.includes(i) ? interests.filter((x) => x !== i) : [...interests, i])} />)}
            </View>
          </View>
          <Field label="Languages you speak" {...box("languages")} maxLength={200} placeholder="Marathi, Hindi, English" error={wrong("Languages")} autoCapitalize="words" />
        </Part>

        <Part title="You at a hackathon" has={[f.hacks, f.goal, f.time].filter(Boolean).join(", ") || "How many, why you go, your time"} forced={false}>
          {one("Hackathons so far", "hacks", HACKS)}
          {one("Why you go", "goal", GOALS)}
          {one("Time you can give", "time", TIMES)}
        </Part>

        <Part title="Show your work" has={some(LINES.flatMap((l) => list(rows[l.key], "\n")), "Achievements, projects, experience")} forced={LINES.some((l) => wrong(l.name))}>
          {LINES.map((l) => <Lines key={l.key} label={l.name} one={l.one} max={l.max} placeholder={l.hint} value={rows[l.key]} onChange={(v) => setRows((now) => ({ ...now, [l.key]: v }))} error={wrong(l.name)} />)}
        </Part>

        <Part title="Links" has={some([f.linkedin, me.github, f.site, f.contact, ...Object.values(pages)], "LinkedIn, GitHub, portfolio")} forced={["LinkedIn", "Portfolio", "Contact", "Links", ...PAGES.map((p) => `${p.name}:`)].some(wrong)}>
          <View>
            <T v="small" tone="muted">Your name on the site is enough, or paste the address.{me.github ? ` GitHub is already there as @${me.github.login}.` : ""}</T>
          </View>
          <Field label="LinkedIn" {...box("linkedin")} maxLength={200} placeholder="linkedin.com/in/your-name" error={wrong("LinkedIn")} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          {PAGES.filter((p) => sites.includes(p.key)).map((p) => <Field key={p.key} label={p.name} value={pages[p.key] ?? ""} onChangeText={(v) => setPages((now) => ({ ...now, [p.key]: v }))} maxLength={200} placeholder={`${p.at}your-name`} error={wrong(`${p.name}:`)} autoCapitalize="none" autoCorrect={false} keyboardType="url" />)}
          <Field label="Portfolio or website" {...box("site")} maxLength={200} placeholder="your-name.dev" error={wrong("Portfolio")} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            {PAGES.filter((p) => !sites.includes(p.key) && !(p.key === "github" && me.github)).map((p) => <Chip key={p.key} icon="plus" title={p.name} onPress={() => setSites([...sites, p.key])} />)}
          </View>
          <Field label="Contact link" {...box("contact")} maxLength={200} placeholder="https://" note="WhatsApp, Telegram or Discord. Only people on the same team as you see this." error={wrong("Contact")} autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        </Part>

        <View style={[panel, { gap: space.sm }]}>
          <Switch title="Let people find me" note="Signed-in students can find you, say hi and invite you. Switch it off at any time." on={open} onPress={() => setOpen(!open)} />
          {!me.ready && <Switch box title="I am 18 or older" note="Meeting strangers for a team is only for adults. Everything else in the app works without it." on={adult} onPress={() => setAdult(!adult)} />}
          {lack("adult") && <T v="small" tone="urgent" accessibilityRole="alert">{lack("adult")}</T>}
          {wanted.length > 0 && (
            <View style={{ gap: space.md }}>
              <T v="label">You want a team for</T>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                {wanted.map((e) => <Chip key={e.id} title={e.title} remove onPress={() => act({ do: "unlook", event: e.id }).then(reload)} />)}
              </View>
            </View>
          )}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: space.lg, paddingTop: space.md, paddingBottom: inset.bottom + space.md, borderTopWidth: 1, borderColor: c.edge, alignItems: "center" }}>
        <View style={{ width: "100%", maxWidth: 608, flexDirection: "row", gap: space.sm }}>
          <Button quiet={same} icon={same ? "check" : undefined} title={busy ? "Saving" : same ? "Saved" : "Save profile"} onPress={send} style={{ flex: 1 }} />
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
