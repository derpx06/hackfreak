/** Throwaway database with sample events, then the built website on top of it. */
import { spawn, type ChildProcess } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { update } from "../src/run.ts";
import { createStore, readCities } from "../src/store.ts";

if (existsSync("/usr/bin/mongod")) process.env.MONGOMS_SYSTEM_BINARY = "/usr/bin/mongod";
const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
process.env.MONGODB_URI = mongo.getUri("hackfreak_e2e");
delete process.env.REDIS_URL;
let bare: ChildProcess | undefined;
// without this the throwaway database outlives the run and leaves 200 MB in /tmp each time
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, () => (bare?.kill(), void mongo.stop().finally(() => process.exit(0))));

const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString();
const sample = (i: number, over: object) => ({
  url: `https://organiser.example.org/event/${i}`,
  title: `Sample Sprint ${i}`,
  mode: "in-person",
  city: "Pune",
  country: "India",
  registrationDeadline: inDays(i + 1),
  startsAt: inDays(i + 5),
  isFree: true,
  teamMin: 2,
  teamMax: 4,
  ...over,
});
const rows = [
  sample(1, { title: "Code Orbit Online", mode: "online", city: null, country: null, organiser: "Orbit Club", details: { about: "Two days of orbit maths.\n\nContact us\nAsha 98765 43210", prizes: ["Winner: ₹10,000"], participants: 120 } }),
  sample(2, { title: "Delhi Buildathon", city: "New Delhi", poster: "https://organiser.invalid/missing.png" }),
  sample(5, { title: "Poster Jam", poster: "https://organiser.example.org/ok.png", teamMin: 1, teamMax: 1, prize: "₹50,000 in listed cash prizes" }),
  sample(3, { title: "<img src=x onerror=alert(1)> Pwnathon" }),
  sample(4, { title: "Toronto Hack Night", city: "Toronto", country: "CA" }),
  sample(6, { title: "Mumbai AI Sprint", city: "Mumbai", isFree: false }),
  // a few with pictures (which fail to load), enough for the wall on the front page
  ...Array.from({ length: 35 }, (_, i) => sample(i + 10, i < 9 ? { poster: `https://organiser.invalid/wall-${i}.png` } : {})),
];
const store = createStore();
await update({
  store,
  http: {} as never,
  now: new Date(),
  // one source is broken, so the health page has a failure to show
  config: { devfolio: { enabled: true, name: "Devfolio" }, hackerearth: { enabled: true, name: "HackerEarth" } },
  cities: readCities(),
  manual: [],
  overrides: {},
  load: async (name) => ({
    list: async () => {
      if (name === "hackerearth") throw new Error("503");
      return rows;
    },
    parse: (r) => r,
  }),
});
await store.close();

process.env.HOST = "127.0.0.1";
// the same site without sign-in settings, as a deployment without sign-in runs it
bare = spawn(process.execPath, ["site/dist/server/entry.mjs"], { stdio: "inherit", env: { ...process.env, PORT: "4331", GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "", GITHUB_CLIENT_ID: "", GITHUB_CLIENT_SECRET: "" } });

// A stand-in for Google: it asks who you are, then checks the secret and the PKCE proof like the real one.
const codes = new Map<string, { who: string; challenge: string }>();
createServer(async (req, res) => {
  const url = new URL(req.url!, "http://127.0.0.1:4330");
  const ask = url.searchParams;
  if (url.pathname === "/authorize") {
    const who = ask.get("who");
    if (!who) {
      const kept = [...ask].map(([k, v]) => `<input type="hidden" name="${k}" value="${v.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">`).join("");
      return res.writeHead(200, { "content-type": "text/html" }).end(`<form action="/authorize">${kept}<label>Who <input name="who"></label><button>Continue</button></form>`);
    }
    const code = randomUUID();
    codes.set(code, { who, challenge: ask.get("code_challenge")! });
    return res.writeHead(302, { location: `${ask.get("redirect_uri")}?${new URLSearchParams({ code, state: ask.get("state")! })}` }).end();
  }
  let body = "";
  for await (const chunk of req) body += chunk;
  const sent = new URLSearchParams(body);
  const known = codes.get(sent.get("code") ?? "");
  codes.delete(sent.get("code") ?? "");
  if (!known || sent.get("client_secret") !== "e2e-secret" || createHash("sha256").update(sent.get("code_verifier") ?? "").digest("base64url") !== known.challenge)
    return res.writeHead(400).end();
  const claims = { iss: "https://accounts.google.com", aud: "e2e-client", exp: Math.floor(Date.now() / 1000) + 300, sub: `sub-${known.who}`, name: known.who };
  res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id_token: `x.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.x` }));
}).listen(4330, "127.0.0.1");

// And one for GitHub: the same steps, then the two API calls the site makes with the token.
createServer(async (req, res) => {
  const url = new URL(req.url!, "http://127.0.0.1:4332");
  const ask = url.searchParams;
  const json = (body: unknown) => res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
  if (url.pathname === "/authorize") {
    const who = ask.get("who");
    if (!who) {
      const kept = [...ask].map(([k, v]) => `<input type="hidden" name="${k}" value="${v.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}">`).join("");
      return res.writeHead(200, { "content-type": "text/html" }).end(`<form action="/authorize">${kept}<label>Who <input name="who"></label><button>Continue</button></form>`);
    }
    const code = randomUUID();
    codes.set(code, { who, challenge: ask.get("code_challenge")! });
    return res.writeHead(302, { location: `${ask.get("redirect_uri")}?${new URLSearchParams({ code, state: ask.get("state")! })}` }).end();
  }
  if (url.pathname === "/token") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const sent = new URLSearchParams(body);
    const known = codes.get(sent.get("code") ?? "");
    codes.delete(sent.get("code") ?? "");
    if (!known || sent.get("client_secret") !== "e2e-gh-secret" || createHash("sha256").update(sent.get("code_verifier") ?? "").digest("base64url") !== known.challenge) return json({ error: "bad_verification_code" });
    return json({ access_token: `token-${known.who}`, token_type: "bearer" });
  }
  const who = url.pathname === "/user" ? /^Bearer token-(.+)$/.exec(req.headers.authorization ?? "")?.[1] : /^\/users\/([^/]+)\/repos$/.exec(url.pathname)?.[1];
  if (!who) return res.writeHead(401).end();
  if (url.pathname === "/user")
    return json({ id: Number.parseInt(createHash("sha256").update(who).digest("hex").slice(0, 10), 16), login: who, name: null, avatar_url: null, bio: "I like maps", public_repos: 2, email: `${who}@example.com` });
  json(["campus-map", "attendance-bot"].map((name, i) => ({ name, description: "A small project", language: i ? "Python" : "TypeScript", stargazers_count: 3 - i, html_url: `https://github.com/${who}/${name}`, fork: false, pushed_at: inDays(-i) })));
}).listen(4332, "127.0.0.1");
Object.assign(globalThis, { fakeGoogle: "http://127.0.0.1:4330", fakeGitHub: "http://127.0.0.1:4332" });

Object.assign(process.env, { PORT: "4329", GOOGLE_CLIENT_ID: "e2e-client", GOOGLE_CLIENT_SECRET: "e2e-secret", GITHUB_CLIENT_ID: "e2e-gh", GITHUB_CLIENT_SECRET: "e2e-gh-secret", SITE_URL: "http://127.0.0.1:4329", STATUS_PASSWORD: "e2e-status" });
await import("../site/dist/server/entry.mjs" as string);
