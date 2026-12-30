import { createHash } from "node:crypto";
import { expect, test, type Browser } from "@playwright/test";

test("gives the app every open event the website has, and each one's story", async ({ page, request }) => {
  const list = await request.get("/api/v1/events");
  expect(list.status()).toBe(200);
  const body = await list.json();
  expect(body.platforms.unstop).toEqual({ name: "Unstop" });
  await page.goto("/?world=1");
  await expect(page.locator("#results .count b")).toHaveText(String(body.events.length));

  // unchanged since last time: nothing is sent again
  const again = await request.get("/api/v1/events", { headers: { "if-none-match": list.headers().etag! } });
  expect(again.status()).toBe(304);

  const orbit = body.events.find((e: { title: string }) => e.title === "Code Orbit Online");
  const told = await (await request.get(`/api/v1/events/${orbit.id}`)).json();
  expect(told.about.text).toContain("orbit maths");
  expect(JSON.stringify(told)).not.toContain("98765");
  expect(told.prizes).toEqual(["Winner: ₹10,000"]);
  expect(told.joined).toBe(120);

  expect((await request.get("/api/v1/events/nothing-like-this")).status()).toBe(404);
});

/** Signs in the way the phone app does: through the browser, then a one-time code for a token. */
async function phone(browser: Browser, who: string) {
  const { baseURL } = test.info().project.use;
  const context = await browser.newContext({ baseURL: baseURL! });
  const secret = createHash("sha256").update(who).digest("base64url");
  const challenge = createHash("sha256").update(secret).digest("base64url");
  const get = (url: string) => context.request.get(url, { maxRedirects: 0 });
  const login = await get(`/auth/login?with=google&app=${challenge}`);
  const provider = new URL(login.headers().location!);
  provider.searchParams.set("who", who);
  const back = await get((await get(provider.href)).headers().location!);
  const handed = new URL(back.headers().location!);
  expect(handed.protocol).toBe("hackzy:");
  // the browser itself is not signed in by this
  expect((await context.cookies()).map((c) => c.name)).not.toContain("session");
  const code = handed.searchParams.get("code");
  expect((await context.request.post("/api/v1/session", { data: { code, verifier: "someone else" } })).status()).toBe(400);
  // the first sign-in's cookie is used up, so the same start cannot be used twice
  expect((await get((await get(provider.href)).headers().location!)).headers().location).toContain("said=signinfailed");
  const fresh = new URL((await get(`/auth/login?with=google&app=${challenge}`)).headers().location!);
  fresh.searchParams.set("who", who);
  const last = new URL((await get((await get(fresh.href)).headers().location!)).headers().location!).searchParams.get("code");
  const answer = await context.request.post("/api/v1/session", { data: { code: last, verifier: secret } });
  const { token } = await answer.json();
  const headers = { authorization: `Bearer ${token}` };
  return {
    headers,
    get: async (path: string) => (await context.request.get(`/api/v1/${path}`, { headers })).json(),
    put: async (path: string, data: unknown) => context.request.put(`/api/v1/${path}`, { headers, data }),
    act: async (data: unknown) => (await context.request.post("/api/v1/act", { headers, data })).json(),
    end: async (path: string) => context.request.delete(`/api/v1/${path}`, { headers: { ...headers, "content-type": "application/json" } }),
  };
}

test("lets two people meet, chat, vote and comment from the app, and nobody else in", async ({ browser, request }) => {
  const run = `${test.info().project.name}-${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6)}`;
  const [asha, ravi] = [await phone(browser, `asha-${run}`), await phone(browser, `ravi-${run}`)];
  expect((await asha.get("me")).me).toMatchObject({ ready: false, open: false });
  expect((await asha.put("me", { college: "COEP" })).status()).toBe(422);
  for (const p of [asha, ravi]) expect((await p.put("me", { college: "COEP", city: "Pune", roles: ["Design"], linkedin: "linkedin.com/in/some-one", open: "on", adult: "on" })).status()).toBe(200);
  const [a, r] = [(await asha.get("me")).me.id, (await ravi.get("me")).me.id];

  expect((await asha.get("people")).people.find((p: { id: string }) => p.id === r)).toMatchObject({ reasons: ["Same college", "Same city"], has: { linkedin: true } });
  expect((await asha.act({ do: "send", user: r, text: "hello" })).said).toBe("nochat");
  expect((await asha.act({ do: "hi", user: r, note: "Team up?" })).said).toBe("hi");
  expect((await ravi.get("inbox")).hellos[0]).toMatchObject({ id: a, note: "Team up?" });
  expect((await ravi.act({ do: "yes", user: a })).said).toBe("connected");
  expect((await ravi.act({ do: "send", user: a, text: "Yes!" })).fine).toBe(true);
  expect((await asha.get("me")).inbox).toBe(1);
  expect((await asha.get(`chat/${r}`)).messages).toMatchObject([{ text: "Yes!", mine: false }]);
  expect((await asha.get("me")).inbox).toBe(0);

  const { events } = await asha.get("events");
  const event = events.find((e: { title: string }) => e.title === (test.info().project.name === "phone" ? "Delhi Buildathon" : "Mumbai AI Sprint")).id;
  await asha.act({ do: "vote", event, v: 1 });
  await ravi.act({ do: "comment", event, text: "Mentors were great. Call 98765 43210" });
  const seen = await (await request.get(`/api/v1/talk/${event}`)).json();
  expect(seen).toMatchObject({ up: 1, down: 0, mine: 0, comments: [{ name: "A student", user: null }] });
  expect(JSON.stringify(seen)).not.toContain("98765");
  expect((await asha.get(`talk/${event}`)).comments[0].name).toBe(`ravi-${run}`);

  // a team: started, seen without names by strangers, joined by request and by invite
  const sasha = await phone(browser, `sasha-${run}`);
  await sasha.put("me", { college: "PICT", city: "Pune", roles: ["Backend"], open: "on", adult: "on" });
  const s = (await sasha.get("me")).me.id;
  expect((await asha.act({ do: "create", event, building: "short", spots: 2 })).fine).toBe(false);
  expect(await asha.act({ do: "create", event, building: "A bus tracker for campus", wanted: "React", spots: 2 })).toMatchObject({ said: "created", fine: true });
  const mine = async (p: typeof asha) => (await p.get(`teams?event=${event}`)).teams.find((t: { building: string; you: string }) => t.building === "A bus tracker for campus" && (p !== asha || t.you === "owner"));
  const team = (await mine(asha)).id;
  const outside = (await (await request.get(`/api/v1/teams?event=${event}`)).json()).teams.find((t: { id: string }) => t.id === team);
  expect(outside).toMatchObject({ owner: null, members: [], requests: [], you: null });
  expect((await ravi.act({ do: "request", team, note: "I do React" })).said).toBe("asked");
  expect((await asha.get("me")).inbox).toBe(1);
  expect((await asha.get("inbox")).requests).toMatchObject([{ id: r, team, note: "I do React" }]);
  expect((await sasha.act({ do: "accept", team, user: r })).fine).toBe(false); // the owner's alone
  expect((await asha.get(`people/${s}`)).yours).toMatchObject([{ team, state: "open" }]);
  expect((await asha.act({ do: "accept", team, user: r })).said).toBe("accepted");
  expect((await asha.act({ do: "invite", team, user: s, note: "Backend?" })).said).toBe("invited");
  expect((await sasha.get(`people/${a}`)).invites).toMatchObject([{ team, note: "Backend?" }]);
  expect((await sasha.act({ do: "join", team })).said).toBe("joined");
  expect((await mine(ravi)).members.map((m: { id: string }) => m.id)).toEqual([a, r, s]);
  expect((await ravi.get("teams")).teams[0]).toMatchObject({ id: team, you: "member", spots: 0 });
  await sasha.end("me");

  // no token, no cookie sign-in, no form posts from other sites
  for (const path of ["people", "teams", "inbox", `people/${r}`, `chat/${r}`]) expect((await request.get(`/api/v1/${path}`)).status(), path).toBe(401);
  expect((await request.post("/api/v1/act", { data: { do: "vote", event, v: 1 } })).status()).toBe(401);
  expect((await request.post("/api/v1/act", { form: { do: "vote" } })).status()).toBe(415);

  await ravi.act({ do: "block", user: a });
  expect((await ravi.get("me")).blocked).toEqual([{ id: a, name: `asha-${run}` }]);
  expect((await asha.get(`people/${r}`)).error).toBeTruthy();
  expect((await asha.get(`talk/${event}`)).comments).toEqual([]);
  await ravi.end("me");
  expect((await ravi.get("me")).me).toBeNull();
  await asha.end("session");
  expect((await asha.get("me")).me).toBeNull();
});

test("lets somebody without a profile ask the community, and pick the best answer", async ({ browser, request }) => {
  const run = `${test.info().project.name}-${Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 6)}`;
  const [asha, ravi] = [await phone(browser, `asha-${run}`), await phone(browser, `ravi-${run}`)];
  const event = (await (await request.get("/api/v1/events")).json()).events[0].id;
  expect((await asha.act({ do: "post", topic: "Question", text: `What do I bring? ${run}`, event })).fine).toBe(true);
  const post = (await ravi.get(`community?event=${event}`)).posts.find((p: { text: string }) => p.text.endsWith(run));
  expect(post).toMatchObject({ name: "A student", user: null, topic: "Question", replies: 0 });
  expect((await ravi.act({ do: "going", event })).fine).toBe(true);
  expect((await ravi.get("community")).rooms).toEqual(expect.arrayContaining([expect.objectContaining({ event: expect.objectContaining({ id: event }), you: true })]));
  expect((await asha.get(`community?event=${event}`)).room).toMatchObject({ event: { id: event }, you: false, reviews: 0 });
  expect(await ravi.act({ do: "post", topic: "Review", text: "Good", scores: { run: 5 } })).toMatchObject({ fine: false, said: "noevent" });
  expect(Array.isArray((await ravi.get("community/past?q=hack")).events)).toBe(true);
  expect((await ravi.act({ do: "reply", id: post.id, text: "A charger" })).fine).toBe(true);
  const reply = (await asha.get(`community/${post.id}`)).replies[0];
  expect((await asha.get("me")).answers).toMatchObject([{ post: post.id, at: reply.at }]);
  expect((await ravi.get("me")).answers).toEqual([]);
  expect((await ravi.act({ do: "best", id: reply.id })).fine).toBe(false);
  expect((await asha.act({ do: "best", id: reply.id })).fine).toBe(true);
  expect((await ravi.act({ do: "like", id: post.id, on: true })).fine).toBe(true);
  expect((await ravi.get(`community/${post.id}`)).post).toMatchObject({ best: reply.id, likes: 1, liked: true });
  for (const path of ["community", "community/past?q=hack", `community/${post.id}`]) expect((await request.get(`/api/v1/${path}`)).status()).toBe(401);
  await asha.end("me");
  expect((await ravi.get(`community/${post.id}`)).error).toBeTruthy();
  await ravi.end("me");
});

test("strange and hostile requests get an answer, change nothing and break nothing", async ({ browser, request }) => {
  const run = `${test.info().project.name}-${Math.random().toString(36).slice(2, 8)}`;
  const [asha, ravi] = [await phone(browser, `odd-a-${run}`), await phone(browser, `odd-r-${run}`)];
  // a profile filled to the brim in Hindi still fits
  const full = (n: number, lines = 1) => Array(lines).fill("क".repeat(n)).join("\n");
  const long = { college: full(80), about: full(300), headline: full(100), course: full(80), achievements: full(160, 10), projects: full(160, 6), experience: full(160, 5), certificates: full(160, 6), open: "on", adult: "on" };
  for (const p of [asha, ravi]) expect((await p.put("me", long)).status()).toBe(200);
  const r = (await ravi.get("me")).me.id;
  // nobody can work out a Google account from what the site shows
  expect(r).not.toContain("odd-r");

  const odd: unknown[] = [null, true, -1, 1e21, "", " ", "\u0000", "💥".repeat(300), "../../etc/passwd", "<script>alert(1)</script>", "$where", { $ne: null }, { $gt: "" }, [], [["x"]], "__proto__", "constructor"];
  const doing = ["", "__proto__", "constructor", "create", "request", "cancel", "leave", "accept", "decline", "remove", "close", "open", "delete", "uninvite", "join", "refuse", "look", "unlook", "unblock", "block", "report", "send", "unhi", "yes", "no", "hi", "invite", "vote", "comment", "uncomment", "flag", "going", "post", "reply", "like", "best", "unpost", "flagpost", "blockauthor"];
  const token = { authorization: asha.headers.authorization, "content-type": "application/json" };
  const worked: string[] = [];
  for (const act of doing)
    await Promise.all(odd.map(async (v) => {
      const answer = await request.post("/api/v1/act", { headers: token, data: { do: act, id: v, event: v, team: v, user: v, text: v, note: v, scores: v, tech: v, link: v, building: v, wanted: v, spots: v, reason: v, v, topic: v } });
      expect(answer.status(), `${act} ${JSON.stringify(v)}`).toBe(200);
      const { said } = await answer.json();
      if (["accepted", "joined", "connected", "sent", "blocked", "reported", "deleted", "removed", "created", "voted"].includes(said)) worked.push(`${act}: ${said}`);
    }));
  expect(worked).toEqual([]);

  for (const path of ["people", "teams", "community", "community/past", "talk", "inbox", "me", "events"])
    for (const q of ["?event=%00&topic=%24ne&before=zzz&by=top&q=(((&place=%5B&skill=*&role=x", `?event=${"x".repeat(5000)}&q=${"(".repeat(3000)}`, "?event[$ne]=1&q[$gt]=&before[$gt]="])
      expect((await request.get(`/api/v1/${path}${q}`, { headers: token })).status(), path + q.slice(0, 40)).toBeLessThan(500);
  for (const path of ["people", "chat", "talk", "community", "events"])
    for (const id of ["%00", "%E0%A4%A", "..%2f..%2f.env", "%24ne", "x".repeat(4000), "__proto__"])
      expect((await request.get(`/api/v1/${path}/${id}`, { headers: token })).status(), `${path}/${id.slice(0, 20)}`).toBeLessThan(500);
  for (const path of ["/event/%00", "/event/%E0%A4%A", "/event/x.ics", "/people/%24ne", "/messages/%00", "/auth/callback", "/auth/callback?code=x&state=y", "/auth/github/callback?error=access_denied", "/auth/login?next=//evil.example", "/?page=-1&q=%00", "/?page=999999", "/?near=x,y&city[]=1", "/.env", "/..%2f.env", "/api/v1/nothing"])
    expect((await request.get(path, { maxRedirects: 0 })).status(), path).toBeLessThan(500);

  // without a session, with a made-up one, too big, or not JSON
  expect((await request.post("/api/v1/act", { data: { do: "vote" } })).status()).toBe(401);
  expect((await request.get("/api/v1/inbox", { headers: { authorization: `Bearer ${"a".repeat(43)}` } })).status()).toBe(401);
  expect((await request.post("/api/v1/act", { headers: token, data: { do: "post", text: "x".repeat(30_000) } })).status()).toBe(400);
  expect((await request.post("/api/v1/act", { headers: token, data: "{" })).status()).toBe(400);
  expect((await request.post("/teams/act", { headers: { origin: "https://evil.example" }, form: { do: "delete" } })).status()).toBe(403);
  expect((await request.get("/health")).status()).toBe(200);

  // a message between two others is nobody else's, and a session ends when it is ended
  expect((await request.get(`/api/v1/chat/${r}`, { headers: token })).status()).toBe(404);
  await asha.end("session");
  expect((await request.get("/api/v1/inbox", { headers: token })).status()).toBe(401);
  await ravi.end("me");
});
