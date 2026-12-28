/** Filters apply as you tick them, without closing the dropdown. Without this script the form still works. */
import { paintSaved } from "./common.ts";
import { busy, done as loaded } from "./loader.ts";

const form = document.querySelector<HTMLFormElement>("#filters")!;
let latest = 0;
let shown = location.search;

function address(): string {
  const params = new URLSearchParams();
  for (const [name, value] of new FormData(form)) if (typeof value === "string" && value) params.append(name, value);
  // leave the usual choices out of the address
  if (!params.get("near") || params.get("within") === "100") params.delete("within");
  if (params.get("sort") === (params.get("near") ? "near" : "deadline")) params.delete("sort");
  const query = params.toString();
  return query ? `/?${query}` : "/";
}

/** Picking a place means "nearest first"; clearing it goes back to deadlines. */
function sortBy(value: string) {
  const radio = form.querySelector<HTMLInputElement>(`input[name="sort"][value="${value}"]`);
  if (radio) radio.checked = true;
}

// on small screens the panel is a sheet behind one button
document.documentElement.classList.add("js");
setTimeout(() => document.documentElement.classList.add("live"), 600);
const opener = form.querySelector<HTMLButtonElement>(".all")!;
const done = form.querySelector<HTMLButtonElement>(".done")!;
function sheet(open: boolean) {
  form.classList.toggle("open", open);
  opener.setAttribute("aria-expanded", String(open));
  document.documentElement.classList.toggle("locked", open);
  (open ? done : opener).focus();
}
opener.addEventListener("click", () => sheet(true));
done.addEventListener("click", () => sheet(false));
form.addEventListener("click", (event) => event.target === form && sheet(false)); // the dimmed backdrop

async function apply(url: string, push = true, delay = 150) {
  const turn = ++latest;
  document.querySelector("#results")?.setAttribute("aria-busy", "true");
  busy("Sniffing out hackathons", { delay });
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    const next = new DOMParser().parseFromString(await response.text(), "text/html");
    if (turn !== latest) return; // a newer choice is on its way
    for (const id of ["results", "chips"]) document.getElementById(id)!.replaceWith(next.getElementById(id)!);
    for (const drop of form.querySelectorAll<HTMLDetailsElement>("[data-drop]")) {
      const fresh = next.querySelector<HTMLElement>(`[data-drop="${drop.dataset.drop}"]`)!;
      drop.querySelector("summary")!.innerHTML = fresh.querySelector("summary")!.innerHTML;
      // the open dropdown keeps its place; only its counts move
      if (!drop.open) drop.querySelector(".panel")!.innerHTML = fresh.querySelector(".panel")!.innerHTML;
      else
        for (const input of drop.querySelectorAll<HTMLInputElement>('.options input')) {
          const match = fresh.querySelector(`input[name="${input.name}"][value="${CSS.escape(input.value)}"]`);
          input.closest("label")!.querySelector("small")!.textContent = match?.closest("label")!.querySelector("small")!.textContent ?? "0";
        }
    }
    for (const badge of form.querySelectorAll("[data-picked]")) badge.textContent = next.querySelector("[data-picked]")!.textContent;
    done.textContent = `Show ${document.querySelector("#results .count b")!.textContent}`; // the list has moved here
    if (push) history.pushState(null, "", url);
    shown = location.search;
    watch();
    // said out loud by screen readers; this element is never replaced
    document.getElementById("announce")!.textContent = document.querySelector("#results .count span")?.textContent ?? "";
    paintSaved();
    loaded();
  } catch {
    location.assign(url); // fall back to an ordinary page load
  }
}

// the next page joins the list as its end comes near; without this script the links still work
let loading = false;
const nextLink = () => document.querySelector<HTMLAnchorElement>('#results .pages [rel="next"]');
const watcher = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && more(), { rootMargin: "0px 0px 400px" });

function watch() {
  watcher.disconnect(); // observing again reports a link that is still in view
  const link = nextLink();
  if (!link) return;
  link.textContent = "Show more";
  watcher.observe(link);
}

async function more() {
  const link = nextLink();
  if (!link || loading) return;
  loading = true;
  link.classList.add("loading"); // the button shows that it is working
  const turn = latest;
  let failed = false;
  try {
    const response = await fetch(link.href);
    if (!response.ok) throw new Error(String(response.status));
    const next = new DOMParser().parseFromString(await response.text(), "text/html");
    if (turn !== latest) return; // the filters changed meanwhile
    const results = document.getElementById("results")!;
    for (const section of next.querySelectorAll("#results > section")) {
      const last = [...results.querySelectorAll(":scope > section")].at(-1)!;
      // a deadline group cut in two by the page break becomes one again
      if (last.querySelector("h2")?.textContent === section.querySelector("h2")?.textContent) last.querySelector("ul")!.append(...section.querySelector("ul")!.children);
      else last.after(section);
    }
    const following = next.querySelector('#results .pages [rel="next"]');
    if (following) link.setAttribute("href", following.getAttribute("href")!);
    else {
      link.remove();
      results.querySelector(".end")?.removeAttribute("hidden");
    }
    const total = results.querySelector(".count b")!.textContent;
    document.getElementById("announce")!.textContent = `Showing ${results.querySelectorAll(".tickets > li").length} of ${total}`;
    paintSaved();
  } catch {
    failed = true;
    link.textContent = "Next"; // back to an ordinary link
    watcher.disconnect();
  } finally {
    link.classList.remove("loading");
    loading = false;
    if (!failed) watch();
  }
}

document.addEventListener("click", (event) => {
  const link = (event.target as HTMLElement).closest('#results .pages [rel="next"]');
  if (!link || link.textContent !== "Show more" || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  more();
});

// back from an event page: put the list back as it was, unless the browser already kept the whole page
const LIST = "hacktribe:list";
addEventListener("pagehide", () => {
  try {
    sessionStorage.setItem(LIST, JSON.stringify({ search: location.search, html: document.getElementById("results")!.innerHTML, y: scrollY }));
  } catch {
    // storage full or refused: coming back starts from the top of the list
  }
});
if ((performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "back_forward") {
  const kept = JSON.parse(sessionStorage.getItem(LIST) ?? "null");
  if (kept?.search === location.search) {
    document.getElementById("results")!.innerHTML = kept.html;
    paintSaved();
    scrollTo(0, kept.y);
  }
}
watch();

form.addEventListener("change", (event) => {
  const target = event.target as HTMLInputElement;
  if (target.classList.contains("narrow") || target.name === "q") return;
  if (target.name === "near") sortBy(target.value ? "near" : "deadline");
  apply(address());
});

// typing searches after a short pause
let timer: ReturnType<typeof setTimeout>;
document.querySelector<HTMLInputElement>("#q")!.addEventListener("input", () => {
  clearTimeout(timer);
  timer = setTimeout(() => apply(address()), 350);
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  clearTimeout(timer);
  if (form.classList.contains("open")) sheet(false);
  // pressing Search is a request to be shown searching
  apply(address(), true, 0).then(() => document.getElementById("results")!.scrollIntoView({ block: "start" }));
});

// narrow a long list of cities or states
form.addEventListener("input", (event) => {
  const box = event.target as HTMLInputElement;
  if (!box.classList.contains("narrow")) return;
  const wanted = box.value.trim().toLowerCase();
  for (const row of box.parentElement!.querySelectorAll<HTMLElement>(".options li")) row.hidden = !row.textContent!.toLowerCase().includes(wanted);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && form.classList.contains("open")) sheet(false);
});

// "near me": the position is rounded to about a kilometre before it leaves the browser; it stays in the address bar
document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-near-me]");
  if (!button) return;
  const note = document.querySelector<HTMLElement>("#near-note")!;
  const failed = () => {
    loaded(true);
    button.disabled = false;
    note.textContent = "Your location is not available. Pick a city under Distance instead.";
    note.hidden = false;
  };
  if (!navigator.geolocation) return failed();
  button.disabled = true;
  note.hidden = true;
  busy("Finding where you are", { kind: "search", delay: 0 });
  navigator.geolocation.getCurrentPosition(
    (position) => {
      button.disabled = false;
      const value = `${position.coords.latitude.toFixed(2)},${position.coords.longitude.toFixed(2)}`;
      form.querySelector<HTMLSelectElement>('select[name="near"]')!.add(new Option("My location", value, true, true));
      sortBy("near");
      apply(address(), true, 0);
    },
    failed,
    { timeout: 10_000, maximumAge: 600_000 },
  );
});

addEventListener("popstate", () => location.search !== shown && location.reload());
