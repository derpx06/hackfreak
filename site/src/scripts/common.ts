/** Saving, sharing, the countdown and the search shortcut. Saved events stay in this browser only. */
import { countdownParts } from "../lib/countdown.ts";
import { busy, done } from "./loader.ts";

const KEY = "hackzy:saved";

function saved(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((id) => typeof id === "string") : [];
  } catch {
    return []; // private windows can refuse storage
  }
}

export function paintSaved() {
  let list = saved();
  // the Saved page knows which of them have closed: those drop off, so that the number is what the page shows
  const closed = document.querySelector<HTMLElement>("[data-closed]")?.dataset.closed?.split(",") ?? [];
  if (list.some((id) => closed.includes(id))) {
    list = list.filter((id) => !closed.includes(id));
    try {
      localStorage.setItem(KEY, JSON.stringify(list));
    } catch {
      // they are left out here all the same
    }
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-save]")) button.setAttribute("aria-pressed", String(list.includes(button.dataset.save!)));
  for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-saved-link]")) link.href = `/?saved=${list.map(encodeURIComponent).join(",")}`;
  for (const count of document.querySelectorAll("[data-saved-count]")) count.textContent = list.length ? String(list.length) : "";
}

export function toast(text: string, bad = false) {
  const el = document.querySelector<HTMLElement>(".toast");
  if (!el) return;
  el.textContent = text;
  el.classList.toggle("not", bad);
  el.hidden = true;
  void el.offsetWidth; // so that a second one arrives too
  el.hidden = false;
  clearTimeout(Number(el.dataset.timer));
  el.dataset.timer = String(setTimeout(() => (el.hidden = true), Math.max(2500, text.length * 60)));
}

document.addEventListener("click", async (event) => {
  const target = event.target as HTMLElement;
  const save = target.closest<HTMLButtonElement>("[data-save]");
  if (save) {
    const list = saved();
    const id = save.dataset.save!;
    const on = !list.includes(id);
    try {
      localStorage.setItem(KEY, JSON.stringify(on ? [...list, id].slice(-200) : list.filter((x) => x !== id)));
    } catch {
      return toast("This browser will not let the site save events.", true);
    }
    paintSaved();
    for (const el of [save, ...document.querySelectorAll("[data-saved-count]")]) {
      el.classList.remove("pop");
      void (el as HTMLElement).offsetWidth; // so that it can pop again
      el.classList.add("pop");
    }
    toast(on ? "Saved. You will find it under Saved." : "Removed from saved");
  }
  const note = target.closest<HTMLElement>("[data-note]");
  if (note) toast(note.dataset.note!);
  const sharing = target.closest<HTMLElement>("[data-share], [data-copy]");
  if (sharing) {
    const { url = location.href, text } = sharing.closest<HTMLElement>("[data-url]")?.dataset ?? {};
    try {
      // a phone has its own sheet with every app on it; "Copy link" always copies
      if (sharing.matches("[data-share]") && navigator.share) await navigator.share({ title: document.title, text, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      }
    } catch (error) {
      // closing the share sheet is not an error; a refused clipboard is worth saying
      if ((error as Error).name !== "AbortError") toast("Could not copy. Use the address bar instead.", true);
    }
  }
});

document.addEventListener("keydown", (event) => {
  const typing = (event.target as HTMLElement).matches("input, select, textarea");
  // the box by the filters once the hero's has scrolled away; the header's on a page with neither
  const near = document.documentElement.classList.contains("past-stage") ? document.querySelector<HTMLInputElement>(".find input") : null;
  const box = near ?? document.querySelector<HTMLInputElement>("#q") ?? document.querySelector<HTMLInputElement>(".seek input");
  if (box && !typing && (event.key === "/" || (event.key.toLowerCase() === "k" && (event.ctrlKey || event.metaKey)))) {
    event.preventDefault();
    box.focus();
  }
});

// the time left on an event page, ticking
const timers = [...document.querySelectorAll<HTMLElement>("[data-countdown]")];
if (timers.length)
  setInterval(() => {
    for (const el of timers)
      el.replaceChildren(
        ...countdownParts(el.dataset.countdown!).map(([n, word]) => {
            const box = document.createElement("span");
            const number = document.createElement("b");
            number.textContent = n;
            box.append(number, `${word} `);
            return box;
          }),
      );
  }, 1000);

// another page is on its way; this sits on window so that anything that handles a click itself goes first
addEventListener("click", (event) => {
  const link = (event.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
  if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  if (link.target || link.download || link.origin !== location.origin || link.pathname.endsWith(".ics")) return;
  if (link.hash && link.pathname === location.pathname && link.search === location.search) return;
  busy(link.pathname.startsWith("/event/") ? "Loading the event" : "Loading", { delay: 120, full: true });
});

const offline = () => {
  const note = document.querySelector<HTMLElement>(".offline");
  if (note) note.hidden = navigator.onLine;
};
addEventListener("online", offline);
addEventListener("offline", offline);
offline();

// light or dark: the system's choice until the reader makes one, and again once they agree with it
const THEME = "hackzy:theme";
const night = matchMedia("(prefers-color-scheme: dark)");
const system = () => (night.matches ? "dark" : "light");
function dress(theme: string) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  document.querySelector(".theme")?.setAttribute("aria-pressed", String(theme === "dark"));
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) meta.content = getComputedStyle(document.body).backgroundColor;
}
dress(document.documentElement.dataset.theme ?? system());
document.querySelector(".theme")?.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  try {
    if (next === system()) localStorage.removeItem(THEME);
    else localStorage.setItem(THEME, next);
  } catch {
    // refused: the choice lasts for this page only
  }
  if (document.startViewTransition) document.startViewTransition(() => dress(next));
  else dress(next);
});
night.addEventListener("change", () => {
  let chosen: string | null = null;
  try {
    chosen = localStorage.getItem(THEME);
  } catch {
    // as above
  }
  if (!chosen) dress(system());
});

// the crew on the search box watches the pointer, and looks down when someone starts typing
const peek = document.querySelector<SVGElement>(".crew.peek");
if (peek && matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches) {
  const gaze = (x: number, y: number) => {
    peek.style.setProperty("--lx", x.toFixed(1));
    peek.style.setProperty("--ly", y.toFixed(1));
  };
  document.addEventListener("pointermove", (event) => {
    if (document.activeElement?.id === "q") return;
    const box = peek.getBoundingClientRect();
    const dx = event.clientX - (box.left + box.width / 2);
    const dy = event.clientY - (box.top + box.height / 2);
    const far = Math.hypot(dx, dy) || 1;
    gaze((dx / far) * 3, (dy / far) * 3);
  });
  document.addEventListener("focusin", (event) => (event.target as HTMLElement).id === "q" && gaze(-2.5, 3));
}

// the light behind the page takes its colour from the artwork you are looking at
const glow = document.querySelector<HTMLElement>(".glow");
export function light(src: string | null | undefined) {
  if (!glow || !src || glow.dataset.lit === src) return;
  glow.dataset.lit = src;
  const art = new Image();
  art.alt = "";
  art.referrerPolicy = "no-referrer";
  art.onload = () => {
    if (glow.dataset.lit !== src) return art.remove();
    for (const old of glow.children) if (old !== art) old.classList.remove("on");
    art.classList.add("on");
    setTimeout(() => [...glow.children].slice(0, -1).forEach((old) => old.remove()), 1400);
  };
  art.src = src;
  glow.append(art);
}
export const artOf = (el: Element | null | undefined) => el?.querySelector<HTMLImageElement>("img.front")?.src;
light(glow?.dataset.first || artOf(document.querySelector(".reel li, .event-side")));
let looking: ReturnType<typeof setTimeout>;
document.addEventListener("pointerover", (event) => {
  const card = (event.target as Element).closest(".reel li, .ticket");
  clearTimeout(looking);
  if (card) looking = setTimeout(() => light(artOf(card)), 160);
});

// at the foot they run along the name to wherever the pointer is; not while it is on them, so each can be poked
const word = document.querySelector<HTMLElement>(".word");
const runner = word?.querySelector(".crew");
let resting: ReturnType<typeof setTimeout>;
function follow(event: PointerEvent) {
  if (!word || !runner || (event.target as Element).closest(".crew")) return;
  word.style.setProperty("--at", `${Math.round(event.clientX - word.getBoundingClientRect().left)}px`);
  runner.classList.add("run");
  clearTimeout(resting);
  resting = setTimeout(() => runner.classList.remove("run"), 600);
}
word?.addEventListener("pointermove", follow);
word?.addEventListener("pointerdown", follow);

// the three of them answer a poke
const MOODS = ["joy", "wow", "wink", "love"];
let poked = 0;
const calming = new WeakMap<Element, ReturnType<typeof setTimeout>>();
document.addEventListener("click", (event) => {
  const pal = (event.target as Element).closest(".crew .pal");
  if (!pal) return;
  pal.classList.remove(...MOODS, "poke");
  pal.getBoundingClientRect(); // a fresh start for the jump
  pal.classList.add(MOODS[poked++ % MOODS.length]!, "poke");
  clearTimeout(calming.get(pal));
  calming.set(pal, setTimeout(() => pal.classList.remove(...MOODS, "poke"), 1700));
});

paintSaved();
// coming back with the back button brings the page as it was left
addEventListener("pageshow", () => {
  done(true);
  paintSaved();
});

// the header turns dark with the foot it lies over
const foot = document.querySelector(".foot");
if (foot) new IntersectionObserver((seen) => document.documentElement.classList.toggle("at-foot", seen.at(-1)!.isIntersecting), { rootMargin: "0px 0px -95% 0px" }).observe(foot);

// a field that needs fixing inside a folded part: unfold it, or the browser has nowhere to point
document.addEventListener("invalid", (event) => (event.target as HTMLElement).closest("details")?.setAttribute("open", ""), true);
