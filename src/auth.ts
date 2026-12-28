/** Sign in with Google (authorization code, state, PKCE) and the sessions that follow. */
import { createHash, randomBytes } from "node:crypto";
import type { Db } from "mongodb";
import { z } from "zod";
import { clean } from "./pipeline/normalise.ts";
import { users, type User } from "./teams.ts";

export const SESSION_DAYS = 30;

/** Null unless all three are set; then there is no sign-in and no teams anywhere on the site. */
export function authConfig() {
  const { GOOGLE_CLIENT_ID: id, GOOGLE_CLIENT_SECRET: secret, SITE_URL } = process.env;
  if (!id || !secret || !SITE_URL || !URL.canParse(SITE_URL)) return null;
  const site = new URL(SITE_URL).origin;
  return { id, secret, site, redirect: `${site}/auth/callback`, secure: site.startsWith("https:") };
}
export type AuthConfig = NonNullable<ReturnType<typeof authConfig>>;

/**
 * The browser tests put a fake Google here, from inside the server's own process. It is deliberately
 * not an environment variable or a setting, so no deployment can be pointed at another sign-in server.
 */
function google() {
  const fake = (globalThis as { fakeGoogle?: string }).fakeGoogle;
  return fake
    ? { authorize: `${fake}/authorize`, token: `${fake}/token` }
    : { authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token" };
}

const random = () => randomBytes(32).toString("base64url");
const sha256 = (value: string) => createHash("sha256").update(value).digest("base64url");

/** Only a path on this site may be returned to. */
export function safePath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  const url = new URL(value, "http://site.invalid");
  const path = url.pathname + url.search;
  return url.origin === "http://site.invalid" && !path.startsWith("//") ? path : fallback;
}

export function startSignIn(config: AuthConfig) {
  const [state, verifier] = [random(), random()];
  const query = new URLSearchParams({
    client_id: config.id,
    redirect_uri: config.redirect,
    response_type: "code",
    scope: "openid profile", // no email: we never need it, so we never hold it
    state,
    code_challenge: sha256(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { url: `${google().authorize}?${query}`, state, verifier };
}

/**
 * The signature is not checked: this token comes straight from Google over TLS, in answer to our secret,
 * which OpenID Connect Core 3.1.3.7 accepts. Never call this on a token that came from the browser.
 */
export function checkIdToken(token: unknown, clientId: string, now = new Date()) {
  const payload = JSON.parse(Buffer.from(String(token).split(".")[1] ?? "", "base64url").toString("utf8"));
  const claims = z
    .object({
      iss: z.enum(["https://accounts.google.com", "accounts.google.com"]),
      aud: z.literal(clientId),
      exp: z.number().gt(now.getTime() / 1000),
      sub: z.string().min(1).max(255),
      name: z.string().optional(),
      picture: z.string().optional(),
    })
    .parse(payload);
  return {
    sub: claims.sub,
    name: clean(claims.name, 80) ?? "Student",
    picture: claims.picture?.startsWith("https://") ? claims.picture : null,
  };
}

export async function finishSignIn(config: AuthConfig, code: string, verifier: string) {
  const response = await fetch(google().token, {
    method: "POST",
    body: new URLSearchParams({ client_id: config.id, client_secret: config.secret, redirect_uri: config.redirect, grant_type: "authorization_code", code, code_verifier: verifier }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`token endpoint answered ${response.status}`);
  return checkIdToken(((await response.json()) as { id_token?: unknown }).id_token, config.id);
}

/** `_id` is the hash of the cookie's token: a copy of the database opens nobody's account. */
type Session = { _id: string; user: string; expires: Date };
export const sessions = (db: Db) => db.collection<Session>("sessions");

export async function signIn(db: Db, who: ReturnType<typeof checkIdToken>, now = new Date()): Promise<{ token: string; user: User }> {
  const user = (await users(db).findOneAndUpdate(
    { _id: who.sub },
    { $set: { name: who.name, picture: who.picture }, $setOnInsert: { college: null, city: null, skills: [], contact: null, adultAt: null } },
    { upsert: true, returnDocument: "after" },
  ))!;
  const token = random();
  await sessions(db).insertOne({ _id: sha256(token), user: who.sub, expires: new Date(now.getTime() + SESSION_DAYS * 86_400_000) });
  return { token, user };
}

export async function sessionUser(db: Db, token: string, now = new Date()): Promise<User | null> {
  // the TTL index clears old rows only once a minute, so the date is checked here too
  const session = await sessions(db).findOne({ _id: sha256(token), expires: { $gt: now } });
  return session ? users(db).findOne({ _id: session.user }) : null;
}

export const signOut = (db: Db, token: string) => sessions(db).deleteOne({ _id: sha256(token) });
