import { describe, expect, it } from "vitest";
import { Blocked, createHttp, robotsAllows } from "../src/lib/http.ts";

function server(answers: (() => Response)[], robots = "") {
  const calls: { url: string; agent: string }[] = [];
  const fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, agent: (init.headers as Record<string, string>)["user-agent"]! });
    if (url.endsWith("/robots.txt")) return new Response(robots);
    return (answers.shift() ?? (() => new Response("ok")))();
  }) as unknown as typeof globalThis.fetch;
  return { calls, http: createHttp({ contact: "https://github.com/x/y", fetch, delayMs: 0, backoffMs: 0 }) };
}

describe("robots.txt", () => {
  const rules = "User-agent: OtherBot\nDisallow: /\n\nUser-agent: *\nDisallow: /api/\nAllow: /api/public/\nDisallow: /*.pdf$";
  it("uses the longest matching rule of our group", () => {
    expect(robotsAllows(rules, "/api/secret")).toBe(false);
    expect(robotsAllows(rules, "/api/public/x")).toBe(true);
    expect(robotsAllows(rules, "/a.pdf")).toBe(false);
    expect(robotsAllows("User-agent: HackathonFinderBot\nDisallow: /", "/x")).toBe(false);
  });
});

describe("polite fetch", () => {
  it("refuses to start without a contact address", () => expect(() => createHttp({ contact: undefined })).toThrow(/CONTACT_URL/));
  it("says who it is", async () => {
    const { http, calls } = server([]);
    await http.text("https://a.org/x");
    expect(calls[1]!.agent).toBe("Mozilla/5.0 (compatible; HackathonFinderBot/1.0; +https://github.com/x/y)");
  });
  it.each([401, 403, 405, 429])("never retries a refusal (%i)", async (status) => {
    const { http, calls } = server([() => new Response("", { status })]);
    await expect(http.text("https://a.org/x")).rejects.toThrow(Blocked);
    expect(calls).toHaveLength(2);
  });
  it("tries 5xx three times", async () => {
    const down = () => new Response("", { status: 503 });
    const { http, calls } = server([down, down, down]);
    await expect(http.text("https://a.org/x")).rejects.toThrow("503");
    expect(calls).toHaveLength(4);
  });
  it("does not request what robots.txt disallows", async () => {
    const { http, calls } = server([], "User-agent: *\nDisallow: /x");
    await expect(http.text("https://a.org/x")).rejects.toThrow(/robots/);
    expect(calls).toHaveLength(1);
  });
  it("stops at a CAPTCHA page", async () => {
    const { http } = server([() => new Response("<title>Just a moment...</title>")]);
    await expect(http.text("https://a.org/x")).rejects.toThrow(Blocked);
  });
});
