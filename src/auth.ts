/** Sign in with Google or GitHub (authorization code, state, PKCE), account linking and the sessions that follow. */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { Db } from "mongodb";
import { z } from "zod";
import { clean } from "./pipeline/normalise.ts";
import { users, type GitHub, type Said, type User } from "./teams.ts";

export const SESSION_DAYS = 30;
export const PROVIDERS = ["google", "github"] as const;
export type Provider = (typeof PROVIDERS)[number];

/** Null unless SITE_URL and at least one provider are set; then there is no sign-in and no teams anywhere on the site. */
export function authConfig() {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET, SITE_URL } = process.env;
  const keys = (id?: string, secret?: string) => (id && secret ? { id, secret } : null);
  const google = keys(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);
  const github = keys(GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET);
  if ((!google && !github) || !SITE_URL || !URL.canParse(SITE_URL)) return null;
  const site = new URL(SITE_URL).origin;
  return { google, github, site, secure: site.startsWith("https:") };
}
export type AuthConfig = NonNullable<ReturnType<typeof authConfig>>;

const redirectUri = (config: AuthConfig, provider: Provider) => `${config.site}/auth${provider === "github" ? "/github" : ""}/callback`;

/**
 * The browser tests put fake providers here, from inside the server's own process. It is deliberately
 * not an environment variable or a setting, so no deployment can be pointed at another sign-in server.
 */
const fakes = () => globalThis as { fakeGoogle?: string; fakeGitHub?: string };
function endpoints(provider: Provider) {
  const { fakeGoogle, fakeGitHub } = fakes();
  if (provider === "google")
    return fakeGoogle
      ? { authorize: `${fakeGoogle}/authorize`, token: `${fakeGoogle}/token`, api: "" }
      : { authorize: "https://accounts.google.com/o/oauth2/v2/auth", token: "https://oauth2.googleapis.com/token", api: "" };
  return fakeGitHub
    ? { authorize: `${fakeGitHub}/authorize`, token: `${fakeGitHub}/token`, api: fakeGitHub }
    : { authorize: "https://github.com/login/oauth/authorize", token: "https://github.com/login/oauth/access_token", api: "https://api.github.com" };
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

/** Null when that provider has no keys. */
export function startSignIn(config: AuthConfig, provider: Provider = "google") {
  const keys = config[provider];
  if (!keys) return null;
  const [state, verifier] = [random(), random()];
  const query = new URLSearchParams({
    client_id: keys.id,
    redirect_uri: redirectUri(config, provider),
    state,
    code_challenge: sha256(verifier),
    code_challenge_method: "S256",
    prompt: "select_account",
    // no email from either: we never need it, so we never hold it. GitHub with no scope reads public data only
    ...(provider === "google" && { response_type: "code", scope: "openid profile" }),
  });
  return { url: `${endpoints(provider).authorize}?${query}`, state, verifier };
}

/** Who the provider says this is. */
export type Identity = { sub: string; name: string; picture: string | null } | { github: GitHub; name: string; picture: string | null };

const picture = (url: unknown) => (typeof url === "string" && url.startsWith("https://") ? url : null);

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
  // others see an account's id, and Google's own number opens that person's Google Maps reviews: only its hash is ever kept
  return { sub: sha256(`google ${claims.sub}`), name: clean(claims.name, 80) ?? "Student", picture: picture(claims.picture) };
}

const Repo = z.object({
  name: z.string(),
  description: z.string().nullish(),
  language: z.string().nullish(),
  stargazers_count: z.number().catch(0),
  html_url: z.string(),
  fork: z.boolean().catch(false),
  pushed_at: z.string().nullish(),
});
const Account = z.object({ id: z.number().int().positive(), login: z.string().regex(/^[a-z\d](?:[a-z\d-]{0,38})$/i), name: z.string().nullish(), avatar_url: z.string().nullish(), bio: z.string().nullish(), public_repos: z.number().int().catch(0) });

/** Public profile and the person's own repositories, nothing more: no email, no phone, and the token is dropped. */
export function githubProfile(account: unknown, repos: unknown, now = new Date()): Identity & { github: GitHub } {
  const me = Account.parse(account);
  const own = z
    .array(z.unknown())
    .parse(repos)
    .flatMap((r) => {
      const repo = Repo.safeParse(r);
      return repo.success && !repo.data.fork && repo.data.html_url.startsWith("https://github.com/") ? [repo.data] : [];
    });
  const languages = new Map<string, number>();
  for (const r of own) {
    const language = clean(r.language, 30);
    if (language) languages.set(language, (languages.get(language) ?? 0) + 1);
  }
  const best = [...own].sort((a, b) => b.stargazers_count - a.stargazers_count || (b.pushed_at ?? "").localeCompare(a.pushed_at ?? "")).slice(0, 4);
  const avatar = picture(me.avatar_url);
  return {
    name: clean(me.name, 80) ?? me.login,
    picture: avatar,
    github: {
      id: me.id,
      login: me.login,
      avatar,
      bio: clean(me.bio, 200),
      repoCount: me.public_repos,
      languages: [...languages].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name]) => name),
      repos: best.map((r) => ({ name: clean(r.name, 60) ?? "repository", description: clean(r.description, 140), language: clean(r.language, 30), stars: r.stargazers_count, url: r.html_url })),
      syncedAt: now.toISOString(),
    },
  };
}

export async function finishSignIn(config: AuthConfig, code: string, verifier: string, provider: Provider = "google"): Promise<Identity> {
  const keys = config[provider];
  if (!keys) throw new Error(`${provider} is not set up`);
  const { token, api } = endpoints(provider);
  const response = await fetch(token, {
    method: "POST",
    headers: { accept: "application/json" },
    body: new URLSearchParams({ client_id: keys.id, client_secret: keys.secret, redirect_uri: redirectUri(config, provider), grant_type: "authorization_code", code, code_verifier: verifier }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`token endpoint answered ${response.status}`);
  const answer = (await response.json()) as { id_token?: unknown; access_token?: unknown; error?: unknown };
  if (provider === "google") return checkIdToken(answer.id_token, keys.id);

  if (typeof answer.access_token !== "string") throw new Error(`GitHub gave no token: ${String(answer.error)}`);
  const get = async (path: string) => {
    const r = await fetch(`${api}${path}`, { headers: { authorization: `Bearer ${answer.access_token}`, accept: "application/vnd.github+json", "user-agent": "Hackzy" }, signal: AbortSignal.timeout(10_000) });
    if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
    return r.json() as Promise<unknown>;
  };
  const account = Account.parse(await get("/user"));
  return githubProfile(account, await get(`/users/${account.login}/repos?type=owner&sort=pushed&per_page=100`));
}

/** `_id` is the hash of the cookie's token: a copy of the database opens nobody's account. */
type Session = { _id: string; user: string; expires: Date };
export const sessions = (db: Db) => db.collection<Session>("sessions");

/** The account this identity opens. Google accounts made before linking existed are keyed by Google's id itself. */
const owner = (who: Identity) => ("sub" in who ? { $or: [{ _id: who.sub }, { google: who.sub }] } : { "github.id": who.github.id });

const blank = { college: null, city: null, skills: [], contact: null, adultAt: null };
const duplicate = (e: unknown) => (e as { code?: number }).code === 11000;

async function account(db: Db, who: Identity): Promise<User> {
  const found = await users(db).findOne(owner(who));
  if (found) {
    if (found.banned) throw new Error("banned");
    // Google's name and picture are kept fresh; an account that started on GitHub keeps what it had
    const fresh = "sub" in who ? { google: who.sub, ...(!found._id.startsWith("gh-") && { name: who.name, picture: who.picture }) } : { github: who.github };
    await users(db).updateOne({ _id: found._id }, { $set: fresh });
    return { ...found, ...fresh };
  }
  const made = (_id: string): User => ({ _id, name: who.name, picture: who.picture, ...blank, ...("sub" in who ? { google: who.sub } : { github: who.github }) });
  const first = made("sub" in who ? who.sub : `gh-${who.github.id}`);
  try {
    await users(db).insertOne(first);
    return first;
  } catch (e) {
    if (!duplicate(e)) throw e;
    // two clicks at once, or the id is held by an account that has since removed this GitHub
    const raced = await users(db).findOne(owner(who));
    if (raced) return raced;
    const second = made(`gh-${randomUUID()}`);
    await users(db).insertOne(second);
    return second;
  }
}

async function begin(db: Db, user: string, now: Date): Promise<string> {
  const token = random();
  await sessions(db).insertOne({ _id: sha256(token), user, expires: new Date(now.getTime() + SESSION_DAYS * 86_400_000) });
  return token;
}

export async function signIn(db: Db, who: Identity, now = new Date()): Promise<{ token: string; user: User }> {
  const user = await account(db, who);
  return { token: await begin(db, user._id, now), user };
}

/**
 * The phone app signs in through the phone's browser, which hands it a code by opening an app link. Another app
 * could catch that link, so the code is good once, for two minutes, and only with the secret whose hash the
 * app sent when it started (PKCE again, this time between the app and us).
 */
type Handoff = { _id: string; user: string; challenge: string; expires: Date };
const handoffs = (db: Db) => db.collection<Handoff>("handoffs");
export const isChallenge = (value: unknown): value is string => typeof value === "string" && /^[\w-]{43}$/.test(value);

export async function handOff(db: Db, who: Identity, challenge: string, now = new Date()): Promise<string> {
  const user = await account(db, who);
  const code = random();
  await handoffs(db).insertOne({ _id: sha256(code), user: user._id, challenge, expires: new Date(now.getTime() + 120_000) });
  return code;
}

export async function takeOver(db: Db, code: unknown, verifier: unknown, now = new Date()): Promise<string | null> {
  if (typeof code !== "string" || typeof verifier !== "string") return null;
  // taken out whatever the answer: a wrong secret does not get a second try
  const found = await handoffs(db).findOneAndDelete({ _id: sha256(code) });
  return found && found.expires > now && found.challenge === sha256(verifier) ? begin(db, found.user, now) : null;
}

export const hasGoogle = (user: User) => !!user.google || !user._id.startsWith("gh-");

/** Add a second way in to the account that is signed in. One account per person: nobody else's can be taken. */
export async function link(db: Db, me: User, who: Identity): Promise<Said> {
  const taken = await users(db).findOne({ $and: [owner(who), { _id: { $ne: me._id } }] }, { projection: { _id: 1 } });
  if (taken) return "taken_account";
  if ("sub" in who) {
    if (hasGoogle(me) && (me.google ?? me._id) !== who.sub) return "otheraccount";
  } else if (me.github && me.github.id !== who.github.id) return "otheraccount";
  try {
    await users(db).updateOne({ _id: me._id }, { $set: "sub" in who ? { google: who.sub } : { github: who.github, picture: me.picture ?? who.picture } });
  } catch (e) {
    if (duplicate(e)) return "taken_account";
    throw e;
  }
  return "linked";
}

/** Only while there is still another way in. */
export async function unlinkGitHub(db: Db, me: User): Promise<Said> {
  if (!hasGoogle(me)) return "onlyway";
  await users(db).updateOne({ _id: me._id }, { $unset: { github: "" } });
  return "unlinked";
}

export async function sessionUser(db: Db, token: string, now = new Date()): Promise<User | null> {
  // the TTL index clears old rows only once a minute, so the date is checked here too
  const session = await sessions(db).findOne({ _id: sha256(token), expires: { $gt: now } });
  return session ? users(db).findOne({ _id: session.user, banned: { $ne: true } }) : null;
}

export const signOut = (db: Db, token: string) => sessions(db).deleteOne({ _id: sha256(token) });
