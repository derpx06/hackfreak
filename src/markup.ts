/** How a post is written and shown: *bold*, _italic_, "- " for a list, and links to places where projects live. The same signs as on WhatsApp. */

/** Places for code and demos, so a post cannot send people just anywhere. */
const SHOWCASE = ["github.com", "gitlab.com", "devfolio.co", "devpost.com", "youtube.com", "youtu.be", "figma.com", "huggingface.co", "kaggle.com", "play.google.com", "github.io", "vercel.app", "netlify.app", "streamlit.app", "web.app"];
/** The address of a project there, or null. */
export function projectUrl(typed: string): string | null {
  const address = /^https?:/i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`;
  if (address.length > 200 || !URL.canParse(address)) return null;
  const url = new URL(address);
  const ours = SHOWCASE.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  // a site's front page is nobody's project; one hosted under it is
  if (!ours || url.username || url.password || url.port || (url.pathname === "/" && SHOWCASE.some((h) => url.hostname.replace(/^www\./, "") === h))) return null;
  return `https://${url.host}${url.pathname}${/^(www\.)?youtube\.com$|^play\.google\.com$/.test(url.hostname) ? url.search : ""}`;
}

/** `sign` is a mark itself, which only the editor draws. */
export type Span = { text: string; bold?: boolean; italic?: boolean; link?: string; sign?: boolean };
const MARK = /(^|[\s("'*_])([*_])(?=\S)([^\n]*?\S)\2(?=$|[\s).,!?"':;*_])/;
const LINK = /(?:https?:\/\/)?[a-z\d-]+(?:\.[a-z\d-]+)+(?:\/[^\s]*)?/gi;

function links(text: string, look: Omit<Span, "text">): Span[] {
  const out: Span[] = [];
  let at = 0;
  for (const hit of text.matchAll(LINK)) {
    const typed = hit[0].replace(/[.,;:!?)"'*_]+$/, "");
    const link = projectUrl(typed);
    if (!link) continue;
    out.push({ text: text.slice(at, hit.index), ...look }, { text: typed, ...look, link });
    at = hit.index + typed.length;
  }
  return [...out, { text: text.slice(at), ...look }].filter((s) => s.text);
}

/** The text cut where its look changes. Put together again, the pieces are the text exactly. */
export function spans(text: string, look: Omit<Span, "text"> = {}): Span[] {
  const hit = MARK.exec(text);
  if (!hit) return links(text, look);
  const [, lead, mark, inner] = hit as unknown as [string, string, string, string];
  const start = hit.index + lead.length;
  const sign = { text: mark, sign: true };
  return [...links(text.slice(0, start), look), sign, ...spans(inner, { ...look, [mark === "*" ? "bold" : "italic"]: true }), sign, ...spans(text.slice(start + inner.length + 2), look)];
}
/** For a line that shows a post in short. */
export const bare = (text: string) => spans(text).filter((s) => !s.sign).map((s) => s.text).join("");

export type Edit = { text: string; start: number; end: number };
/** Bold or italic for what is selected, or taken off again. With nothing selected, the cursor waits between two marks. */
export function wrap({ text, start, end }: Edit, mark: "*" | "_"): Edit {
  while (start < end && /\s/.test(text[start]!)) start++;
  while (end > start && /\s/.test(text[end - 1]!)) end--;
  const put = (from: number, to: number, middle: string, at: number, to2: number): Edit => ({ text: text.slice(0, from) + middle + text.slice(to), start: at, end: to2 });
  // writing inside the marks: pressed again, the cursor steps out, and a space just typed goes with it
  const before = text.slice(text.lastIndexOf("\n", start - 1) + 1, start);
  if (start === end && text[end] === mark && text[start - 1] !== mark && before.split(mark).length % 2 === 0) {
    const gap = before.length - before.trimEnd().length;
    return put(start - gap, end + 1, mark + " ".repeat(gap), start + 1, start + 1);
  }
  const picked = text.slice(start, end);
  if (text[start - 1] === mark && text[end] === mark) return put(start - 1, end + 1, picked, start - 1, end - 1);
  if (picked.length > 2 && picked.startsWith(mark) && picked.endsWith(mark)) return put(start, end, picked.slice(1, -1), start, end - 2);
  // a mark only works on one line, so each line gets its own
  const lines = picked.split("\n").map((l) => l.replace(/^(- )?(.*\S)?(\s*)$/, (_, dash = "", words = "", rest = "") => (words || picked === "" ? `${dash}${mark}${words}${mark}${rest}` : `${dash}${rest}`))).join("\n");
  return put(start, end, lines, start + 1, start + lines.length - 1);
}
/** Makes the lines touched a list, or plain lines again. */
export function bullets({ text, start, end }: Edit): Edit {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  const stop = text.indexOf("\n", end);
  const to = stop < 0 ? text.length : stop;
  const lines = text.slice(from, to).split("\n");
  const off = lines.every((l) => l.startsWith("- "));
  const next = lines.map((l) => (off ? l.slice(2) : l.startsWith("- ") ? l : `- ${l}`)).join("\n");
  const grown = next.length - (to - from);
  const first = off ? -2 : lines[0]!.startsWith("- ") ? 0 : 2;
  return { text: text.slice(0, from) + next + text.slice(to), start: Math.max(from, start + first), end: Math.max(from, end + grown) };
}
/** Enter inside a list starts the next point; on an empty point it ends the list. Null when nothing has to change. */
export function carryOn(was: string, now: string): Edit | null {
  if (now.length !== was.length + 1) return null;
  let at = 0;
  while (at < was.length && was[at] === now[at]) at++;
  // Enter before another line looks as if it was typed after the line break that was there
  if (was[at - 1] === "\n" && now[at] === "\n" && was[at - 2] !== "\n" && at < was.length) at--;
  if (now[at] !== "\n" || was.slice(at) !== now.slice(at + 1)) return null;
  const from = was.lastIndexOf("\n", at - 1) + 1;
  const line = was.slice(from, at);
  if (!line.startsWith("- ")) return null;
  if (!line.slice(2).trim()) return { text: was.slice(0, from) + now.slice(at + 1), start: from, end: from };
  return { text: `${now.slice(0, at + 1)}- ${now.slice(at + 1)}`, start: at + 3, end: at + 3 };
}
