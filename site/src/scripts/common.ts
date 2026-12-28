/** Saving, sharing and the search shortcut. Saved events stay in this browser only. */
import { countdown } from "../lib/countdown.ts";

const KEY = "hackfreak:saved";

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
    toast(on ? "Saved" : "Removed from saved");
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
    for (const el of timers) el.textContent = countdown(el.dataset.countdown!);
  }, 1000);

paintSaved();
addEventListener("pageshow", paintSaved); // coming back with the back button
