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
  el.dataset.timer = String(setTimeout(() => (el.hidden = true), 2500));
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
  const box = document.querySelector<HTMLInputElement>("#q");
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
  busy(link.pathname.startsWith("/event/") ? "Fetching the details" : "On the way", { delay: 120, full: true });
});

const offline = () => {
  const note = document.querySelector<HTMLElement>(".offline");
  if (note) note.hidden = navigator.onLine;
};
addEventListener("online", offline);
addEventListener("offline", offline);
offline();

// the pictures around the headline drift a little with the mouse
const hero = document.querySelector<HTMLElement>(".intro");
if (hero && matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches)
  hero.addEventListener("pointermove", (event) => {
    hero.style.setProperty("--mx", ((event.clientX / innerWidth) * 2 - 1).toFixed(2));
    hero.style.setProperty("--my", ((event.clientY / innerHeight) * 2 - 1).toFixed(2));
  });

paintSaved();
// coming back with the back button brings the page as it was left
addEventListener("pageshow", () => {
  done(true);
  paintSaved();
});
