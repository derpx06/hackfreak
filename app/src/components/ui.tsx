/** The few pieces every screen is made of. */
import { useState, type ReactNode } from "react";
import { Text, View, type AccessibilityState, type StyleProp, type TextProps, type ViewStyle } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { PATHS } from "@web/icons.ts";
import { Glide, Springy } from "@/motion";
import { tick } from "@/touch";
import { font, radius, type as scale, useColors, type Colors } from "@/theme";

type TextTone = "ink" | "muted" | "accent" | "urgent" | "good" | "accentInk";

export function T({ v = "body", tone = "ink", style, ...rest }: TextProps & { v?: keyof typeof scale; tone?: TextTone }) {
  const c = useColors();
  const t = scale[v];
  return <Text {...rest} style={[{ color: c[tone as keyof Colors] as string, fontFamily: font[t.family], fontSize: t.size, lineHeight: t.line, letterSpacing: t.track, includeFontPadding: false }, style]} />;
}

export function Icon({ name, size = 20, color, fill = "none" }: { name: keyof typeof PATHS; size?: number; color?: string; fill?: string }) {
  const c = useColors();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d={PATHS[name]} stroke={color ?? c.ink} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" fill={fill} />
    </Svg>
  );
}

/** The logo: three dots of one crew. */
export const Mark = ({ size = 28 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 32 32">
    <Circle cx={16} cy={9} r={7} fill="#8a6bff" />
    <Circle cx={8.5} cy={22} r={7} fill="#ff5c7a" />
    <Circle cx={23.5} cy={22} r={7} fill="#21b98a" />
  </Svg>
);

type Press = { onPress: () => void; label?: string; role?: "button" | "link" | "checkbox" | "radio" | "switch" | "tab"; state?: AccessibilityState; style?: StyleProp<ViewStyle>; children: ReactNode; flat?: boolean };
/** Everything that can be tapped answers the touch: small things sink, wide rows only ripple (`flat`). */
export function Tap({ onPress, label, role = "button", state, style, children, flat }: Press) {
  const c = useColors();
  return (
    <Springy flat={flat} onPress={onPress} accessibilityRole={role} accessibilityLabel={label} accessibilityState={state} android_ripple={!flat ? undefined : { color: c.dark ? "rgba(179,162,255,0.16)" : "rgba(84,54,224,0.12)", foreground: true }} style={[{ overflow: "hidden" }, style]}>
      {children}
    </Springy>
  );
}

/** A round 48dp target around one icon. */
export function IconButton({ name, label, onPress, color, bg, fill, state, size = 48, style }: { name: keyof typeof PATHS; label: string; onPress: () => void; color?: string; bg?: string; fill?: string; state?: AccessibilityState; size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Tap onPress={onPress} label={label} state={state} style={[{ width: size, height: size, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: bg }, style]}>
      <Icon name={name} color={color} fill={fill} />
    </Tap>
  );
}

export function Button({ title, icon, onPress, quiet, danger, small, label, style }: { title: string; small?: boolean; label?: string; icon?: keyof typeof PATHS; onPress: () => void; quiet?: boolean; danger?: boolean; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const ink = danger ? "#ffffff" : quiet ? c.ink : c.accentInk;
  return (
    <Tap onPress={onPress} label={label} style={[{ minHeight: small ? 44 : 52, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: small ? 16 : 22, borderRadius: radius.full, backgroundColor: danger ? c.urgentFill : quiet ? c.raised : c.accent, boxShadow: quiet ? c.low : `${c.low}, inset 0 1px 0 rgba(255,255,255,0.35)` }, style]}>
      {icon && <Icon name={icon} color={ink} size={18} />}
      <T v="label" style={{ color: ink, textAlign: "center", flexShrink: 1 }} numberOfLines={1}>{title}</T>
    </Tap>
  );
}

/** A filter as a sticker: filled with colour when on, or with a cross when it is something applied. */
export function Chip({ title, on, onPress, remove, icon, tint }: { title: string; on?: boolean; onPress: () => void; remove?: boolean; icon?: keyof typeof PATHS; tint?: readonly [string, string] }) {
  const c = useColors();
  const [fill, ink] = on && tint ? tint : [on || remove ? c.soft : c.card, c.ink];
  const lead = on && !remove ? "check" : icon;
  return (
    <Tap onPress={() => (tick(), onPress())} label={remove ? `Remove ${title}` : title} state={{ selected: !!on }} style={{ minWidth: 48, minHeight: 40, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 7, paddingHorizontal: 14, borderRadius: radius.full, backgroundColor: fill, borderWidth: 1, borderColor: on || remove ? "transparent" : c.line, boxShadow: c.low }}>
      {lead && <Icon name={lead} size={15} color={on ? ink : (tint?.[0] ?? c.accent)} />}
      <T v="small" style={{ color: ink }}>{title}</T>
      {remove && <Icon name="close" size={14} color={c.muted} />}
    </Tap>
  );
}

/** One of a few, side by side; the mark slides over to the one picked. */
export function Segments({ at, onPick, of }: { at: string; onPick: (key: string) => void; of: readonly (readonly [string, string])[] }) {
  const c = useColors();
  const [width, setWidth] = useState(0);
  const one = (width - 8) / of.length;
  return (
    <View accessibilityRole="tablist" onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ flexDirection: "row", padding: 4, borderRadius: radius.full, backgroundColor: c.raised, alignSelf: "stretch", maxWidth: 460, boxShadow: "inset 0 1px 3px rgba(20,8,60,0.12)" }}>
      {width > 0 && <Glide style={{ position: "absolute", top: 4, left: 4, width: one, height: 44, borderRadius: radius.full, backgroundColor: c.dark ? "#3d3560" : c.card, boxShadow: c.low, transform: [{ translateX: one * Math.max(0, of.findIndex(([key]) => key === at)) }] }} />}
      {of.map(([key, name]) => (
        <Tap key={key} role="tab" state={{ selected: key === at }} onPress={() => (tick(), onPick(key))} style={{ flex: 1, height: 44, alignItems: "center", justifyContent: "center", borderRadius: radius.full }}>
          <T v="label" numberOfLines={1} tone={key === at ? "ink" : "muted"}>{name}</T>
        </Tap>
      ))}
    </View>
  );
}

export function Tag({ title, tone = "muted", icon }: { title: string; tone?: "muted" | "good" | "accent"; icon?: keyof typeof PATHS }) {
  const c = useColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.full, backgroundColor: c.raised, maxWidth: "100%" }}>
      {icon && <Icon name={icon} size={12} color={c[tone]} />}
      <T v="tiny" tone={tone} numberOfLines={1} style={{ flexShrink: 1 }}>{title}</T>
    </View>
  );
}
