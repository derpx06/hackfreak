/** Filters apply as you tick them, without closing the dropdown. Without this script the form still works. */
import { paintSaved } from "./common.ts";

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

// on small screens the dropdowns sit behind one button
document.documentElement.classList.add("js");
form.querySelector<HTMLButtonElement>(".all")!.addEventListener("click", (event) => {
  const button = event.currentTarget as HTMLButtonElement;
  button.setAttribute("aria-expanded", String(form.classList.toggle("open")));
});

async function apply(url: string, push = true) {
  const turn = ++latest;
  document.querySelector("#results")?.setAttribute("aria-busy", "true");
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
    if (push) history.pushState(null, "", url);
    shown = location.search;
    // said out loud by screen readers; this element is never replaced
    document.getElementById("announce")!.textContent = document.querySelector("#results .count span")?.textContent ?? "";
    paintSaved();
  } catch {
    location.assign(url); // fall back to an ordinary page load
  }
}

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
  for (const drop of form.querySelectorAll("details")) drop.open = false;
  apply(address()).then(() => document.getElementById("results")!.scrollIntoView({ block: "start" }));
});

// narrow a long list of cities or states
form.addEventListener("input", (event) => {
  const box = event.target as HTMLInputElement;
  if (!box.classList.contains("narrow")) return;
  const wanted = box.value.trim().toLowerCase();
  for (const row of box.parentElement!.querySelectorAll<HTMLElement>(".options li")) row.hidden = !row.textContent!.toLowerCase().includes(wanted);
});

document.addEventListener("click", (event) => {
  for (const drop of form.querySelectorAll("details[open]")) if (event.target instanceof Node && event.target.isConnected && !drop.contains(event.target)) (drop as HTMLDetailsElement).open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const drop = form.querySelector<HTMLDetailsElement>("details[open]");
  if (drop) {
    drop.open = false;
    drop.querySelector("summary")!.focus();
  }
});

// "near me": the position is rounded to about a kilometre before it leaves the browser; it stays in the address bar
document.addEventListener("click", (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>("[data-near-me]");
  if (!button) return;
  const note = document.querySelector<HTMLElement>("#near-note")!;
  const failed = () => {
    button.disabled = false;
    note.textContent = "Your location is not available. Pick a city under Distance instead.";
    note.hidden = false;
  };
  if (!navigator.geolocation) return failed();
  button.disabled = true;
  note.hidden = true;
  navigator.geolocation.getCurrentPosition(
    (position) => {
      button.disabled = false;
      const value = `${position.coords.latitude.toFixed(2)},${position.coords.longitude.toFixed(2)}`;
      form.querySelector<HTMLSelectElement>('select[name="near"]')!.add(new Option("My location", value, true, true));
      sortBy("near");
      apply(address());
    },
    failed,
    { timeout: 10_000, maximumAge: 600_000 },
  );
});

addEventListener("popstate", () => location.search !== shown && location.reload());
