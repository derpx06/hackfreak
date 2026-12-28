/** Glitch keeps you company while something loads. Anything quick finishes before he appears. */
let timer: ReturnType<typeof setTimeout>;
let shownAt = 0;
const box = () => document.querySelector<HTMLElement>(".loader");

/** `full` covers the page, for leaving it; otherwise he floats over it and everything stays usable. */
export function busy(text: string, { kind = "run", delay = 150, full = false }: { kind?: "run" | "search"; delay?: number; full?: boolean } = {}) {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const el = box();
    if (!el) return;
    if (el.hidden) shownAt = Date.now();
    el.dataset.kind = kind;
    el.toggleAttribute("data-full", full);
    el.querySelector("p")!.textContent = text;
    el.hidden = false;
    // a page load the visitor stopped would otherwise leave him running for ever
    timer = setTimeout(() => done(true), 15_000);
  }, delay);
}

/** Once seen he stays long enough not to flicker. */
export function done(atOnce = false) {
  clearTimeout(timer);
  const el = box();
  if (!el || el.hidden) return;
  timer = setTimeout(() => (el.hidden = true), atOnce ? 0 : Math.max(0, 900 - (Date.now() - shownAt)));
}
