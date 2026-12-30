/** The website's API. A debug build talks to the computer it was built on (`adb reverse`), a release to hackzy.in. */
export const SITE = process.env.EXPO_OS === "web" ? "" : (process.env.EXPO_PUBLIC_SITE_URL ?? (__DEV__ ? "http://localhost:4325" : "https://hackzy.in"));
/** The address worth sending to a friend: null while the site is only on the builder's computer. */
export const PUBLIC_SITE = SITE.startsWith("https:") ? SITE : null;

let token: string | null = null;
export const carry = (next: string | null) => void (token = next);

/** The server answered, and said no. */
export class Refused extends Error {
  constructor(readonly status: number, readonly body: { error?: string; errors?: string[] }) {
    super(body.error ?? body.errors?.join(" ") ?? "Hackzy is not answering right now. Try again in a moment.");
  }
}

export async function call<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 12_000);
  try {
    const response = await fetch(`${SITE}/api/v1/${path}`, {
      method,
      signal: stop.signal,
      // the public list goes without the sign-in, so that a cache on the way may answer it
      headers: { ...(token && path !== "events" && { authorization: `Bearer ${token}` }), ...(method !== "GET" && { "content-type": "application/json" }) },
      ...(method !== "GET" && { body: JSON.stringify(body ?? {}) }),
    });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok) throw new Refused(response.status, answer);
    return answer as T;
  } finally {
    clearTimeout(timer);
  }
}
export const get = <T>(path: string) => call<T>("GET", path);

/** The same list again only if it has changed: the background check asks every hour, and must cost nothing. */
export async function getIfChanged<T>(path: string, etag: string | null): Promise<{ body: T; etag: string | null } | null> {
  const response = await fetch(`${SITE}/api/v1/${path}`, { headers: etag ? { "if-none-match": etag } : {} });
  if (response.status === 304) return null;
  if (!response.ok) throw new Error(`the server answered ${response.status}`);
  return { body: (await response.json()) as T, etag: response.headers.get("etag") };
}
export const words = (e: unknown) => (e instanceof Refused ? e.message : "No connection. Check it, then try again.");
