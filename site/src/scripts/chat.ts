/** Sending without leaving the page, and new messages arriving. Without scripts the form simply posts. */
import { toast } from "./common.ts";

const scroller = document.querySelector<HTMLElement>("[data-scroller]")!;
const list = document.querySelector<HTMLElement>("[data-thread]")!;
const form = document.querySelector<HTMLFormElement>("[data-composer]")!;
const box = form.querySelector("textarea")!;
const button = form.querySelector("button")!;

const toEnd = () => scroller.scrollTo({ top: scroller.scrollHeight });
const atEnd = () => scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 80;

/** Brings a part of the page up to date, unless the reader is in the middle of using it. */
function swap(page: Document, selector: string) {
  const now = document.querySelector(selector);
  const next = page.querySelector(selector);
  if (now && next && now.innerHTML !== next.innerHTML && !now.contains(document.activeElement)) now.innerHTML = next.innerHTML;
}

/** Adds what the page from the server has and this one does not. A chat that has closed sends us to the inbox. */
function take(html: string, url: string) {
  if (new URL(url).pathname !== location.pathname) return location.assign(url);
  const page = new DOMParser().parseFromString(html, "text/html");
  // the other chats, and the number in the header
  swap(page, ".inbox");
  swap(page, ".nav-messages");
  const fresh = page.querySelector("[data-thread]");
  if (!fresh) return;
  const have = new Set([...list.children].map((li) => (li as HTMLElement).dataset.id));
  const added = [...fresh.children].filter((li) => !have.has((li as HTMLElement).dataset.id));
  if (!added.length) return;
  const follow = atEnd();
  list.append(...added);
  document.querySelector("[data-hello]")?.remove();
  if (follow) toEnd();
}

// ponytail: the page is asked for again every few seconds while it is in view; a socket when chats get busy
let asking = false;
setInterval(async () => {
  if (asking || document.hidden) return;
  asking = true;
  try {
    const response = await fetch(location.pathname);
    if (response.ok) take(await response.text(), response.url);
  } catch {
    // offline: the banner says so, and the next round tries again
  }
  asking = false;
}, 4000);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.disabled || !box.value.trim()) return;
  button.disabled = true;
  const sent = box.value;
  try {
    const response = await fetch(form.action, { method: "POST", body: new URLSearchParams(new FormData(form) as unknown as Record<string, string>) });
    if (response.status >= 500) throw new Error("not sent");
    const url = new URL(response.url);
    if (!response.ok || url.searchParams.has("said") || url.pathname !== location.pathname) return location.assign(response.url);
    box.value = "";
    grow();
    take(await response.text(), response.url);
    toEnd();
  } catch {
    box.value = sent; // still there to try again
    toast("Not sent. Try again in a moment.", true);
  } finally {
    button.disabled = false;
    box.focus();
  }
});

const grow = () => {
  box.style.height = "";
  box.style.height = `${box.scrollHeight + 2}px`;
};
box.addEventListener("input", grow);
box.addEventListener("keydown", (event) => {
  // Enter sends on a keyboard; on a phone it starts a new line, the button sends
  if (event.key === "Enter" && !event.shiftKey && !event.isComposing && matchMedia("(pointer: fine)").matches) {
    event.preventDefault();
    form.requestSubmit();
  }
});
toEnd();
