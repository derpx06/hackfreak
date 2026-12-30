/** Answers for the app: `json` for what anyone may see, `own` for what depends on who asks. */
import { createHash } from "node:crypto";

export function json(request: Request, body: unknown, status = 200): Response {
  const text = JSON.stringify(body);
  const etag = `"${createHash("sha1").update(text).digest("base64url")}"`;
  const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=300", etag,
    // the same for everybody, so Vercel's own cache may answer; it ignores requests that carry a sign-in
    ...(status === 200 && { "vercel-cdn-cache-control": "max-age=120, stale-while-revalidate=3600" }) };
  if (status === 200 && request.headers.get("if-none-match") === etag) return new Response(null, { status: 304, headers });
  return new Response(text, { status, headers });
}

/** Never kept by a shared cache. */
export const own = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "private, no-store" } });
export const NOBODY = () => own({ said: "signin", error: "Please sign in." }, 401);

/** What the app sent, or nothing if it is not a small JSON object. */
export async function body(request: Request): Promise<Record<string, unknown> | null> {
  const text = await request.text();
  if (text.length > 20_000) return null;
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export { brief, mine } from "../../../src/shapes.ts";
