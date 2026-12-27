/** Run by GitHub Actions: one issue per source that failed 2 runs in a row, closed when it recovers. */
import { pathToFileURL } from "node:url";
import type { Status } from "./schema.ts";
import { closeCache, createStore } from "./store.ts";

export const titleFor = (name: string) => `Source not updating: ${name}`;

export function plan(status: Status, open: { number: number; title: string }[]) {
  const create: { title: string; body: string }[] = [];
  const close: number[] = [];
  for (const [name, s] of Object.entries(status.sources)) {
    const existing = open.find((i) => i.title === titleFor(name));
    if (s.failures >= 2 && !existing)
      create.push({ title: titleFor(name), body: `\`${name}\` has not updated for ${s.failures} runs. The site still shows its last good listings.\n\nLast error: ${s.error ?? "none"}\nLast good run: ${s.lastOk ?? "never"}` });
    if (existing && (s.status === "ok" || s.status === "disabled")) close.push(existing.number);
  }
  return { create, close };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { GITHUB_TOKEN: token, GITHUB_REPOSITORY: repo } = process.env;
  if (!token || !repo) throw new Error("GITHUB_TOKEN and GITHUB_REPOSITORY are required");
  const api = async (path: string, method = "GET", body?: object) => {
    const res = await fetch(`https://api.github.com/repos/${repo}${path}`, { method, headers: { authorization: `Bearer ${token}`, accept: "application/vnd.github+json" }, body: body && JSON.stringify(body) });
    if (!res.ok) throw new Error(`GitHub ${method} ${path}: ${res.status}`);
    return res.json() as Promise<any>;
  };
  const store = createStore();
  const { status } = await store.load();
  await store.close();
  await closeCache();
  if (status) {
    const { create, close } = plan(status, await api("/issues?state=open&per_page=100"));
    for (const issue of create) await api("/issues", "POST", issue);
    for (const number of close) await api(`/issues/${number}`, "PATCH", { state: "closed" });
    console.log(`opened ${create.length}, closed ${close.length}`);
  }
}
