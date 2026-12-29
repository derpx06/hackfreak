/** A hackathon as an event pass: the artwork, a tear line, then the stub with how many days are left. */
import { View } from "react-native";
import Svg, { Line } from "react-native-svg";
import { daysLeft, lastMinute, place, runs } from "@web/view.ts";
import type { Hackathon } from "../../../src/schema.ts";
import { Poster } from "./poster";
import { Icon, T } from "./ui";
import { useTally } from "@/data";
import { radius, space, useColors } from "@/theme";

/** The number on the stub, the words under it, and how loud it should be. */
export function count(e: Hackathon) {
  const left = daysLeft(lastMinute(e.registrationDeadline));
  if (left === null) return { big: "?", small: "no date", urgent: false, said: "Deadline not announced" };
  if (left <= 0) {
    // on the last day the hours are what counts
    const hours = Math.ceil((Date.parse(lastMinute(e.registrationDeadline)!) - Date.now()) / 3_600_000);
    return { big: String(Math.max(hours, 0)), small: hours <= 0 ? "closed" : hours === 1 ? "hour left" : "hours left", urgent: true, said: hours <= 0 ? "Closed" : "Closes today" };
  }
  return { big: left > 99 ? "99+" : String(left), small: left === 1 ? "day left" : "days left", urgent: left <= 3, said: left === 1 ? "Closes tomorrow" : `Closes in ${left} days` };
}

export const whereWhen = (e: Hackathon, away?: number) =>
  [place(e) === "Place not announced" ? null : place(e), away === undefined ? null : `${away < 1 ? "under 1" : Math.round(away)} km`, runs(e)].filter(Boolean).join(" · ") || "Dates not announced";

export const money = (e: Hackathon) => [e.prize?.replace(" in listed cash prizes", " in cash"), e.isFree === true ? "Free entry" : e.isFree === false ? "Paid entry" : null, e.audience ? `${e.audience} only` : null].filter(Boolean).join(" · ") || "Prize not announced";

/** Coloured only when it is time to hurry. `over` is for one on a picture, which is dark in both themes. */
export function Days({ e, size = 76, over }: { e: Hackathon; size?: number; over?: boolean }) {
  const c = useColors();
  const { big, small, urgent } = count(e);
  const [fill, ink] = urgent ? [c.urgentFill, "#ffffff"] : over ? ["rgba(255,255,255,0.16)", "#ffffff"] : [c.raised, c.ink];
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: fill }}>
      <T v="display" maxFontSizeMultiplier={1.1} style={{ color: ink, fontSize: size * 0.43, lineHeight: size * 0.48 }}>{big}</T>
      <T v="tiny" maxFontSizeMultiplier={1.1} style={{ color: ink, fontSize: size * 0.13 }}>{small}</T>
    </View>
  );
}

/** What people make of it. Nothing at all until somebody has said something. */
export function Opinion({ id }: { id: string }) {
  const c = useColors();
  const said = useTally().tally[id];
  if (!said || (!said.score && !said.comments)) return null;
  return (
    <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
      {said.score !== 0 && (
        <View style={{ flexDirection: "row", gap: 2, alignItems: "center" }} accessible accessibilityLabel={`Score ${said.score}`}>
          <View style={said.score < 0 && { transform: [{ rotate: "180deg" }] }}><Icon name="up" size={13} color={said.score > 0 ? c.good : c.muted} /></View>
          <T v="tiny" tone={said.score > 0 ? "good" : "muted"}>{Math.abs(said.score)}</T>
        </View>
      )}
      {said.comments > 0 && (
        <View style={{ flexDirection: "row", gap: 3, alignItems: "center" }} accessible accessibilityLabel={`${said.comments} comments`}>
          <Icon name="chat" size={13} color={c.muted} />
          <T v="tiny" tone="muted">{said.comments}</T>
        </View>
      )}
    </View>
  );
}

/** How round the corners are where a pass tears: two meeting make a notch. */
const NOTCH = 14;

export function Pass({ e, away, fresh, ratio = 1.85 }: { e: Hackathon; away?: number | undefined; fresh?: boolean | undefined; ratio?: number }) {
  const c = useColors();
  return (
    <View style={{ borderRadius: radius.lg, boxShadow: c.low }}>
      <View style={{ borderRadius: radius.lg, borderBottomLeftRadius: NOTCH, borderBottomRightRadius: NOTCH, overflow: "hidden", backgroundColor: c.card }}>
        <Poster src={e.poster} title={e.title} big style={{ aspectRatio: ratio }} />
      </View>
      <View style={{ flexDirection: "row", gap: space.md, padding: space.md, alignItems: "center", backgroundColor: c.card, borderRadius: radius.lg, borderTopLeftRadius: NOTCH, borderTopRightRadius: NOTCH }}>
        <View style={{ position: "absolute", top: -1, left: NOTCH, right: NOTCH }}>
          <Svg width="100%" height={2}>
            <Line x1="0" y1="1" x2="100%" y2="1" stroke={c.muted} strokeOpacity={0.45} strokeWidth={2} strokeDasharray="6 7" />
          </Svg>
        </View>
        <Days e={e} />
        <View style={{ flex: 1, height: 82, justifyContent: "center" }}>
          <T v="title" numberOfLines={2}>{e.title}</T>
          <T v="small" tone="muted" numberOfLines={1}>{whereWhen(e, away)}</T>
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
            <T v="small" tone={e.prize ? "accent" : "muted"} numberOfLines={1} style={{ flexShrink: 1 }}>{fresh ? "New · " : ""}{money(e)}</T>
            <Opinion id={e.id} />
          </View>
        </View>
      </View>
    </View>
  );
}
