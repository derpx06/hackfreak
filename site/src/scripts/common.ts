/** Saving, sharing, the countdown and the search shortcut. Saved events stay in this browser only. */
import { countdown } from "../lib/countdown.ts";
import { busy, done } from "./loader.ts";

const KEY = "hacktribe:saved";

function saved(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((id) => typeof id === "string") : [];
  } catch {
    return []; // private windows can refuse storage
  }
}

export function paintSaved() {
  const list = saved();
  for (const button of document.querySelectorAll<HTMLButtonElement>("[data-save]")) button.setAttribute("aria-pressed", String(list.includes(button.dataset.save!)));
  for (const link of document.querySelectorAll<HTMLAnchorElement>("[data-saved-link]")) link.href = `/?saved=${list.map(encodeURIComponent).join(",")}`;
  for (const count of document.querySelectorAll("[data-saved-count]")) count.textContent = list.length ? String(list.length) : "";
}

function toast(text: string) {
  const el = document.querySelector<HTMLElement>(".toast");
  if (!el) return;
  el.textContent = text;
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
      return toast("This browser will not let the site save events.");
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
  if (target.closest("[data-share]")) {
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Link copied");
      }
    } catch {
      // closing the share sheet is not an error
    }
  }
});

document.addEventListener("keydown", (event) => {
  const typing = (event.target as HTMLElement).matches("input, select, textarea");
  // the header's box once the hero's has scrolled away, or on a page that has no other
  const near = document.documentElement.classList.contains("past-stage") ? document.querySelector<HTMLInputElement>(".seek input") : null;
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
        ...countdown(el.dataset.countdown!)
          .split(" ")
          .map((part) => {
            const box = document.createElement("span");
            const number = document.createElement("b");
            number.textContent = part.replace(/\D+$/, "");
            box.append(number, `${part.replace(/^\d+/, "")} `);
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
const THEME = "hacktribe:theme";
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

// the tribe on the search box watches the pointer, and looks down when someone starts typing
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

paintSaved();
// coming back with the back button brings the page as it was left
addEventListener("pageshow", () => {
  done(true);
  paintSaved();
});
