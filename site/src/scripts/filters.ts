/** Filters apply as you tick them, without closing the dropdown. Without this script the form still works. */
import { artOf, light, paintSaved } from "./common.ts";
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
const shut = form.querySelector<HTMLButtonElement>(".shut")!;
const side = form.querySelector<HTMLElement>(".side")!;
const isOpen = () => form.classList.contains("open");
/** While the sheet is up, the page behind it cannot be tabbed or read into. */
const behind = () => {
  for (const el of document.querySelectorAll(".skip, header.bar, .intro, #results, footer.foot")) el.toggleAttribute("inert", isOpen());
};
let from: HTMLElement = opener;
function sheet(open: boolean) {
  // the sheet opens as a plain list of the filters; each one then has the sheet to itself
  for (const d of drops()) d.open = false;
  form.classList.toggle("open", open);
  opener.setAttribute("aria-expanded", String(open));
  document.documentElement.classList.toggle("locked", open);
  behind();
  if (open) {
    side.setAttribute("role", "dialog");
    side.setAttribute("aria-label", "Filters");
  } else side.removeAttribute("role"), side.removeAttribute("aria-label");
  (open ? shut : from).focus();
}
document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLElement>(".filterbar .all, .filterbar .every");
  if (!button) return;
  from = button;
  sheet(true);
});
for (const button of [done, shut]) button.addEventListener("click", () => sheet(false));
form.addEventListener("click", (event) => event.target === form && sheet(false)); // the dimmed backdrop

// one dropdown at a time, kept inside the window, shut by a click elsewhere or Escape
for (const drop of drops())
  drop.addEventListener("toggle", () => {
    if (!drop.open) return;
    if (isOpen()) return void (side.scrollTop = 0);
    if (!wide.matches) return;
    for (const other of drops()) if (other !== drop) other.open = false;
    drop.classList.remove("flip");
    drop.classList.toggle("flip", drop.querySelector(".panel")!.getBoundingClientRect().right > root.clientWidth - 8);
    // with the bar low on the screen the list would open below the edge, so bring it up
    drop.querySelector(".panel")!.scrollIntoView({ block: "nearest" });
  });
document.addEventListener("click", (event) => {
  if (wide.matches && !isOpen() && !(event.target as HTMLElement).closest(".drop")) for (const d of drops()) d.open = false;
});
wide.addEventListener("change", () => {
  sheet(false);
  for (const d of drops()) d.open = false;
});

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
    localStorage.setItem("hackzy:view", view);
  } catch {
    // refused: the choice lasts for this page only
  }
  // the pictures travel to their new places
  if (document.startViewTransition) document.startViewTransition(change);
  else change();
});

// the closing-soon row: moves on by one card, and stops for anyone who is looking at it
const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** True while the filters sit right under the header, so the two can share one sheet of glass. */
function join() {
  const bar = document.querySelector("#filters");
  const head = document.querySelector<HTMLElement>("header.bar")!;
  root.classList.toggle("joined", !!bar && Math.abs(bar.getBoundingClientRect().top - head.offsetHeight) < 3);
}
addEventListener("scroll", join, { passive: true });
addEventListener("resize", join);
join();
const reel = () => document.querySelector<HTMLElement>(".reel");
const stride = (row: HTMLElement) => (row.children[0] as HTMLElement).offsetWidth + parseFloat(getComputedStyle(row).columnGap);
function turn(by: number) {
  const row = reel();
  if (!row) return;
  const end = row.scrollWidth - row.clientWidth;
  // past either end it comes round again
  const left = by > 0 && row.scrollLeft >= end - 4 ? 0 : by < 0 && row.scrollLeft <= 4 ? end : row.scrollLeft + by * stride(row);
  row.scrollTo({ left, behavior: calm.matches ? "auto" : "smooth" });
}
/** Says where the row is: the line under it, the queue beside it, and the light behind the page. */
let shownSlide = 0;
function trace() {
  const row = reel();
  const bar = document.querySelector<HTMLElement>(".track i");
  if (!row || !bar) return;
  bar.style.width = `${(row.clientWidth / row.scrollWidth) * 100}%`;
  bar.style.left = `${(row.scrollLeft / row.scrollWidth) * 100}%`;
  const at = Math.round(row.scrollLeft / stride(row)) || 0;
  const queue = document.querySelector<HTMLElement>(".queue");
  const now = queue?.querySelector<HTMLElement>(`[data-go="${at}"]`);
  if (!queue || !now || now.getAttribute("aria-current") === "true") return;
  queue.querySelector('[aria-current="true"]')?.setAttribute("aria-current", "false");
  now.setAttribute("aria-current", "true");
  // only the queue scrolls to follow, never the page; one row is left above to show what came before
  queue.scrollTo({ top: now.parentElement!.offsetTop - now.offsetHeight, behavior: calm.matches ? "auto" : "smooth" });
  if (at !== shownSlide) light(artOf(row.children[at]));
  shownSlide = at;
}
document.addEventListener("scroll", (event) => (event.target as HTMLElement).classList?.contains("reel") && trace(), true);
addEventListener("resize", trace);
trace();
document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(".spot button");
  if (!button) return;
  const row = reel();
  if (button.dataset.go && row) row.scrollTo({ left: Number(button.dataset.go) * stride(row), behavior: calm.matches ? "auto" : "smooth" });
  if (button.dataset.turn) turn(Number(button.dataset.turn));
  else if (button.classList.contains("hold")) button.setAttribute("aria-pressed", String(button.getAttribute("aria-pressed") !== "true"));
});
setInterval(() => {
  const spot = document.querySelector(".spot");
  const busy = !spot || calm.matches || document.hidden || root.classList.contains("past-stage") || spot.matches(":hover, :focus-within") || spot.querySelector('.hold[aria-pressed="true"]');
  if (!busy) turn(1);
}, 3200);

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
      if (turn !== latest) return; // the glide starts a moment later, and a newer list may be up by then
      intro.className = nextIntro;
      for (const id of ["results", "chips", "spotlight", "sheet-picked"]) document.getElementById(id)!.replaceWith(next.getElementById(id)!);
      paintView();
      paintSaved();
      trace();
      behind();
    };
    // when the hero folds away or comes back, the search box glides there
    if (intro.className !== nextIntro && document.startViewTransition) {
      root.classList.add("glide"); // only the box moves: a page held still for the animation would lose taps
      const glide = document.startViewTransition(swap);
      glide.ready.catch(() => {}); // a skipped animation is not a failure: the new list is what matters
      glide.finished.finally(() => turn === latest && root.classList.remove("glide"));
      await glide.updateCallbackDone;
      if (turn !== latest) return;
    } else swap();
    // the controls follow the address: a chip or "Clear all" changes it without touching them
    const theirs = next.querySelector("#filters")!;
    for (const box of form.querySelectorAll<HTMLInputElement>('input[type="checkbox"], input[type="radio"]'))
      box.checked = !!theirs.querySelector<HTMLInputElement>(`input[name="${box.name}"][value="${CSS.escape(box.value)}"]`)?.checked;
    const place = form.querySelector<HTMLSelectElement>('select[name="near"]')!;
    const wanted = theirs.querySelector<HTMLSelectElement>('select[name="near"]')!.value;
    if (![...place.options].some((o) => o.value === wanted)) place.add(new Option(wanted.includes(",") ? "My location" : wanted, wanted));
    place.value = wanted;
    for (const box of [q, seek]) if (box !== document.activeElement) box.value = new URL(url, location.href).searchParams.get("q") ?? "";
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
    const total = document.querySelector("#results .count b")!.textContent;
    done.textContent = `Show ${total} ${total === "1" ? "hackathon" : "hackathons"}`; // the list has moved here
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
  // three pages come on their own; after that it takes a press, so the foot of the page can be reached
  if (document.querySelectorAll("#results .tickets > li").length < 72) watcher.observe(link);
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
const LIST = "hackzy:list";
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

// a chip or "Clear all" is a link to the list without it: follow it in place
document.addEventListener("click", (event) => {
  const link = (event.target as HTMLElement).closest<HTMLAnchorElement>(".picked a, .applied .clear, #results .count a");
  if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  if (isOpen()) shut.focus(); // the chip is about to be replaced
  apply(link.getAttribute("href")!, true, 0);
});

form.addEventListener("change", (event) => {
  const target = event.target as HTMLInputElement;
  if (target.classList.contains("narrow") || !target.name || target.name === "q") return;
  if (target.name === "near") sortBy(target.value ? "near" : "deadline");
  apply(address());
});

// typing searches after a short pause
let timer: ReturnType<typeof setTimeout>;
const q = document.querySelector<HTMLInputElement>("#q")!;
const seek = document.querySelector<HTMLInputElement>(".find input")!;
q.addEventListener("input", () => {
  seek.value = q.value;
  clearTimeout(timer);
  timer = setTimeout(() => apply(address()), 350);
});

// the box beside the filters is the same search, for someone far down the list: it brings the results up to them
function find(delay: number) {
  q.value = seek.value;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    await apply(address(), true, delay ? 150 : 0);
    document.getElementById("results")!.scrollIntoView({ block: "start" });
  }, delay);
}
seek.addEventListener("input", () => find(350));
seek.addEventListener("keydown", (event) => {
  if (event.key !== "Enter") return;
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
  const shut = drops().find((d) => d.open);
  if (form.classList.contains("open") && !shut) return sheet(false);
  if (shut && (wide.matches || form.classList.contains("open"))) {
    shut.open = false;
    shut.querySelector("summary")!.focus();
  }
});

/** Measure from a city or a position, nearest first. */
async function measureFrom(value: string) {
  const select = form.querySelector<HTMLSelectElement>('select[name="near"]')!;
  if (![...select.options].some((o) => o.value === value)) select.add(new Option(value.includes(",") ? "My location" : value, value));
  select.value = value;
  sortBy("near");
  const below = root.classList.contains("past-stage");
  await reach(value);
  if (below) document.getElementById("results")!.scrollIntoView({ block: "start" });
}
/** An empty page is no answer to "near me": look further, and say so. */
async function reach(value: string) {
  await apply(address(), true, 0);
  if (document.querySelector("#results .count b")?.textContent !== "0") return;
  const wide = form.querySelector<HTMLInputElement>('input[name="within"][value="500"]');
  if (!wide || wide.checked) return;
  wide.checked = true;
  await apply(address(), true, 0);
  const note = document.querySelector<HTMLElement>("#near-note")!;
  note.textContent = `Nothing within 100 km of ${value.includes(",") ? "you" : value}, so this goes out to 500 km.`;
  note.hidden = false;
}
document.addEventListener("click", (event) => {
  const city = (event.target as HTMLElement).closest<HTMLElement>("#near-note [data-from]")?.dataset.from;
  if (!city) return;
  document.querySelector<HTMLElement>("#near-note")!.hidden = true;
  measureFrom(city);
});

// "near me": the position is rounded to about a kilometre before it leaves the browser; it stays in the address bar
document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-near-me]");
  if (!button) return;
  const note = document.querySelector<HTMLElement>("#near-note")!;
  const failed = (error?: GeolocationPositionError) => {
    loaded(true);
    button.disabled = false;
    const why = error?.code === 1 ? "Location is blocked for this site. Allow it in your browser's site settings." : error?.code === 3 ? "Finding you took too long." : "Your browser could not find you. Check that location is switched on.";
    note.replaceChildren(`${why} Pick a city instead: `);
    // the cities with the most events in person, as the City filter counts them
    const count = (row: Element) => Number(row.querySelector("small")?.textContent ?? 0);
    const cities = [...form.querySelectorAll('[data-drop="city"] .options li')].sort((a, b) => count(b) - count(a)).slice(0, 6);
    for (const row of cities) {
      const pick = document.createElement("button");
      pick.type = "button";
      pick.dataset.from = row.querySelector("input")!.value;
      pick.textContent = pick.dataset.from;
      note.append(pick);
    }
    note.hidden = false;
    note.scrollIntoView({ block: "nearest" }); // the button may have been pressed far down the list
  };
  if (!navigator.geolocation) return failed();
  button.disabled = true;
  note.hidden = true;
  busy("Finding where you are", { kind: "search", delay: 0 });
  navigator.geolocation.getCurrentPosition(
    (position) => {
      button.disabled = false;
      const value = `${position.coords.latitude.toFixed(2)},${position.coords.longitude.toFixed(2)}`;
      measureFrom(value);
    },
    failed,
    // for "within 100 km" the last hour is as good as now, and a phone indoors can need a while
    { timeout: 20_000, maximumAge: 3_600_000 },
  );
});

addEventListener("popstate", () => location.search !== shown && location.reload());
