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

// on small screens the panel is a sheet behind one button; on wide ones it is a row of dropdowns
const root = document.documentElement;
const wide = matchMedia("(min-width: 56rem)");
const drops = () => [...form.querySelectorAll<HTMLDetailsElement>("[data-drop]")];
setTimeout(() => document.documentElement.classList.add("live"), 600);
const opener = form.querySelector<HTMLButtonElement>(".all")!;
const done = form.querySelector<HTMLButtonElement>(".done")!;
let from: HTMLElement = opener;
function sheet(open: boolean) {
  if (open) for (const d of drops()) d.open = ["mode", "city", "when"].includes(d.dataset.drop!) || !!d.querySelector(".badge");
  form.classList.toggle("open", open);
  opener.setAttribute("aria-expanded", String(open));
  document.documentElement.classList.toggle("locked", open);
  (open ? done : from).focus();
}
// the floating button, or the one among the quick choices while the stage is showing
document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>("[data-filters], .filterbar .all");
  if (!button) return;
  from = button;
  sheet(true);
});
done.addEventListener("click", () => sheet(false));
form.addEventListener("click", (event) => event.target === form && sheet(false)); // the dimmed backdrop

// one dropdown at a time, kept inside the window, shut by a click elsewhere or Escape
for (const drop of drops())
  drop.addEventListener("toggle", () => {
    if (!wide.matches || !drop.open) return;
    for (const other of drops()) if (other !== drop) other.open = false;
    drop.classList.remove("flip");
    drop.classList.toggle("flip", drop.querySelector(".panel")!.getBoundingClientRect().right > root.clientWidth - 8);
  });
document.addEventListener("click", (event) => {
  if (wide.matches && !(event.target as HTMLElement).closest(".drop")) for (const d of drops()) d.open = false;
});
wide.addEventListener("change", () => {
  sheet(false);
  for (const d of drops()) d.open = false;
});

// the floating filter button gets out of the way of the foot of the page
new IntersectionObserver(([foot]) => root.classList.toggle("at-foot", foot!.isIntersecting)).observe(document.querySelector(".foot")!);

// the less used sections stay folded away until asked for, or until one of them is in use
const more = form.querySelector<HTMLButtonElement>(".more-filters")!;
more.addEventListener("click", () => more.setAttribute("aria-pressed", String(form.classList.toggle("all-filters"))));

// grid or list, remembered in this browser
function paintView() {
  for (const b of document.querySelectorAll<HTMLButtonElement>("[data-view]")) b.setAttribute("aria-pressed", String((b.dataset.view === "rows") === root.classList.contains("rows")));
}
paintView();
document.addEventListener("click", (event) => {
  const view = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-view]")?.dataset.view;
  if (!view) return;
  const change = () => {
    root.classList.toggle("rows", view === "rows");
    paintView();
  };
  try {
    localStorage.setItem("hacktribe:view", view);
  } catch {
    // refused: the choice lasts for this page only
  }
  // the pictures travel to their new places
  if (document.startViewTransition) document.startViewTransition(change);
  else change();
});

// the stage: swipe, tap a poster at the side, use the arrows, or let the line under the middle one fill
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const faces = (spot: Element) => [...spot.querySelectorAll<HTMLElement>(".face")];
const current = (spot: Element) => faces(spot).findIndex((f) => f.classList.contains("on"));

/** Says which event is in the middle: its poster, its strip and its light. */
function mark(spot: Element, at: number) {
  for (const group of [".face", ".slide", ".glow > *"]) spot.querySelectorAll(group).forEach((el, i) => el.classList.toggle("on", i === at));
}

const middle = (flow: HTMLElement, face: HTMLElement) => face.offsetLeft - (flow.clientWidth - face.offsetWidth) / 2;

let gliding: ReturnType<typeof setTimeout> | undefined;
function show(spot: Element, index: number, glide = true) {
  const all = faces(spot);
  const at = (index + all.length) % all.length;
  const flow = spot.querySelector<HTMLElement>(".flow")!;
  mark(spot, at);
  // while it is on its way, the posters it passes do not count
  clearTimeout(gliding);
  gliding = setTimeout(() => (gliding = undefined), 700);
  flow.scrollTo({ left: middle(flow, all[at]!), behavior: glide && !calm.matches ? "smooth" : "auto" });
}

// a swipe: whichever poster comes to rest in the middle is the one
let settle: ReturnType<typeof setTimeout>;
document.addEventListener(
  "scroll",
  (event) => {
    const flow = event.target;
    if (!(flow instanceof HTMLElement) || !flow.classList.contains("flow") || gliding) return;
    clearTimeout(settle);
    settle = setTimeout(() => {
      const spot = flow.parentElement!;
      const away = faces(spot).map((face) => Math.abs(middle(flow, face) - flow.scrollLeft));
      const at = away.indexOf(Math.min(...away));
      if (at !== current(spot)) mark(spot, at);
    }, 90);
  },
  true,
);

document.addEventListener("click", (event) => {
  const target = event.target as HTMLElement;
  const spot = target.closest(".spot");
  if (!spot) return;
  const button = target.closest<HTMLButtonElement>("button");
  const side = target.closest<HTMLElement>(".face:not(.on)");
  if (button?.dataset.turn) show(spot, current(spot) + Number(button.dataset.turn));
  else if (button?.classList.contains("hold")) button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
  else if (side) {
    // the first tap brings it to the middle; the next one opens it
    event.preventDefault();
    show(spot, faces(spot).indexOf(side));
  }
});
document.addEventListener("animationend", (event) => {
  const spot = event.animationName === "fill" && (event.target as HTMLElement).closest(".spot");
  if (spot) show(spot, current(spot) + 1);
});
// a resize moves the middle
addEventListener("resize", () => document.querySelectorAll(".spot").forEach((spot) => show(spot, current(spot), false)));

// the header wears the stage's colours until the stage has scrolled away
const past = new IntersectionObserver(([stage]) => root.classList.toggle("past-stage", !stage!.isIntersecting), { rootMargin: "-72px 0px 0px" });
past.observe(document.querySelector(".intro")!);

async function apply(url: string, push = true, delay = 150) {
  const turn = ++latest;
  document.querySelector("#results")?.setAttribute("aria-busy", "true");
  busy("Searching", { delay });
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(String(response.status));
    const next = new DOMParser().parseFromString(await response.text(), "text/html");
    if (turn !== latest) return; // a newer choice is on its way
    const intro = document.querySelector(".intro")!;
    const nextIntro = next.querySelector(".intro")!.className;
    const swap = () => {
      intro.className = nextIntro;
      for (const id of ["results", "chips", "spotlight"]) document.getElementById(id)!.replaceWith(next.getElementById(id)!);
      paintView();
      paintSaved();
      const spot = document.querySelector(".spot");
      if (spot) show(spot, current(spot), false);
    };
    // when the hero folds away or comes back, the search box glides there
    if (intro.className !== nextIntro && document.startViewTransition) await document.startViewTransition(swap).updateCallbackDone;
    else swap();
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
    loaded();
  } catch {
    location.assign(url); // fall back to an ordinary page load
  }
}

// the next page joins the list as its end comes near; without this script the links still work
let loading = false;
const nextLink = () => document.querySelector<HTMLAnchorElement>('#results .pages [rel="next"]');
const watcher = new IntersectionObserver((seen) => seen.some((s) => s.isIntersecting) && nextPage(), { rootMargin: "0px 0px 400px" });

function watch() {
  watcher.disconnect(); // observing again reports a link that is still in view
  const link = nextLink();
  if (!link) return;
  link.textContent = "Show more";
  watcher.observe(link);
}

async function nextPage() {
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
    for (const section of next.querySelectorAll("#results .deck > section")) {
      const last = [...results.querySelectorAll(".deck > section")].at(-1)!;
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
  nextPage();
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
const q = document.querySelector<HTMLInputElement>("#q")!;
const seek = document.querySelector<HTMLInputElement>(".seek input")!;
q.addEventListener("input", () => {
  seek.value = q.value;
  clearTimeout(timer);
  timer = setTimeout(() => apply(address()), 350);
});

// the header's box is the same search, for someone far down the list: it brings the results up to them
function find(delay: number) {
  q.value = seek.value;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    await apply(address(), true, delay ? 150 : 0);
    document.getElementById("results")!.scrollIntoView({ block: "start" });
  }, delay);
}
seek.addEventListener("input", () => find(350));
seek.form!.addEventListener("submit", (event) => {
  event.preventDefault();
  find(0);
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
  if (event.key !== "Escape") return;
  if (form.classList.contains("open")) return sheet(false);
  const shut = drops().find((d) => d.open);
  if (wide.matches && shut) {
    shut.open = false;
    shut.querySelector("summary")!.focus();
  }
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
