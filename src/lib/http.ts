/** Polite fetching: robots.txt, one request per second per site, timeout, retries. Never works around a block. */
export class Blocked extends Error {}
export class HttpError extends Error {
  status: number;
  constructor(status: number, url: string) {
    super(`HTTP ${status} from ${url}`);
    this.status = status;
  }
}

export type Http = { text(url: string): Promise<string>; json(url: string): Promise<any> };

const AGENT = "hackathonfinderbot";
const REFUSALS = [401, 403, 405, 429];
const CHALLENGE = /<title>\s*just a moment|cf-challenge|captcha-delivery/i;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Longest matching rule wins; Allow wins a tie (RFC 9309). */
export function robotsAllows(robots: string, path: string): boolean {
  const groups: { agents: string[]; rules: [boolean, string][] }[] = [];
  let open = false;
  for (const line of robots.split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*([^#]*)/i.exec(line);
    if (!m) continue;
    const key = m[1]!.toLowerCase();
    const value = m[2]!.trim();
    if (key === "user-agent") {
      if (!open) groups.push({ agents: [], rules: [] });
      groups.at(-1)!.agents.push(value.toLowerCase());
      open = true;
      continue;
    }
    if (key !== "allow" && key !== "disallow") continue;
    open = false;
    if (value) groups.at(-1)?.rules.push([key === "allow", value]);
  }
  const named = groups.filter((g) => g.agents.some((a) => a !== "*" && a !== "" && AGENT.includes(a)));
  const rules = (named.length ? named : groups.filter((g) => g.agents.includes("*"))).flatMap((g) => g.rules);
  let best: [boolean, string] = [true, ""];
  for (const [allow, pattern] of rules) {
    const anchored = pattern.endsWith("$");
    const body = (anchored ? pattern.slice(0, -1) : pattern).replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*");
    const wins = pattern.length > best[1].length || (pattern.length === best[1].length && allow);
    if (wins && new RegExp("^" + body + (anchored ? "$" : "")).test(path)) best = [allow, pattern];
  }
  return best[0];
}

export function createHttp(o: {
  contact: string | undefined;
  fetch?: typeof fetch;
  delayMs?: number;
  timeoutMs?: number;
  backoffMs?: number;
}): Http {
  const { contact, delayMs = 1000, timeoutMs = 20_000, backoffMs = 2000 } = o;
  const doFetch = o.fetch ?? fetch;
  if (!contact || !/^https?:\/\/[^/\s]+\.[^\s]+$/.test(contact) || contact.includes("YOUR_NAME"))
    throw new Error(
      "CONTACT_URL is missing. Set it in .env to a public page where site owners can reach you, e.g.\n" +
        "  CONTACT_URL=https://github.com/your-name/hackfreak",
    );
  const headers = { "user-agent": `Mozilla/5.0 (compatible; HackathonFinderBot/1.0; +${contact})` };

  const queue = new Map<string, Promise<number>>();
  const turn = (host: string) => {
    const next = (queue.get(host) ?? Promise.resolve(0)).then(async (last) => {
      const wait = last + delayMs - Date.now();
      if (wait > 0) await sleep(wait);
      return Date.now();
    });
    queue.set(host, next);
    return next;
  };

  // after this many requests in a row have failed, a site is left alone for the rest of the run
  const GIVE_UP = 5;
  const failures = new Map<string, number>();

  /** Retries only network errors, timeouts and 5xx. */
  async function request(url: string): Promise<{ body: string; finalUrl: string }> {
    const { host } = new URL(url);
    if ((failures.get(host) ?? 0) >= GIVE_UP) throw new Error(`${host} keeps failing; not asking again this run`);
    for (let attempt = 1; ; attempt++) {
      await turn(host);
      try {
        const res = await doFetch(url, { headers, signal: AbortSignal.timeout(timeoutMs) });
        if (REFUSALS.includes(res.status)) throw new Blocked(`refused with HTTP ${res.status}: ${url}`);
        if (!res.ok) {
          // a challenge page often comes with a 503: that is a block, not an outage
          const page = (await res.text().catch(() => "")).slice(0, 5000);
          if (res.headers.has("cf-mitigated") || CHALLENGE.test(page)) throw new Blocked(`CAPTCHA or bot challenge: ${url}`);
          throw new HttpError(res.status, url);
        }
        const body = await res.text();
        failures.set(host, 0);
        return { body, finalUrl: res.url || url };
      } catch (e) {
        const permanent = e instanceof Blocked || (e instanceof HttpError && e.status < 500);
        if (!permanent && attempt === 3) failures.set(host, (failures.get(host) ?? 0) + 1);
        if (permanent || attempt === 3) throw e;
        await sleep(backoffMs * attempt);
      }
    }
  }

  const robots = new Map<string, Promise<string>>();
  async function check(url: string) {
    const { origin, pathname, search } = new URL(url);
    let rules = robots.get(origin);
    if (!rules) {
      rules = request(`${origin}/robots.txt`).then(
        (r) => r.body,
        (e) => {
          if (e instanceof HttpError && e.status < 500) return ""; // no robots.txt: no rules
          throw e; // refused or unreachable: do not guess
        },
      );
      robots.set(origin, rules);
    }
    if (!robotsAllows(await rules, pathname + search)) throw new Blocked(`robots.txt disallows ${url}`);
  }

  async function text(url: string) {
    await check(url);
    const { body, finalUrl } = await request(url);
    if (finalUrl !== url) await check(finalUrl); // a redirect must not lead somewhere robots.txt forbids
    if (CHALLENGE.test(body.slice(0, 5000))) throw new Blocked(`CAPTCHA or bot challenge: ${url}`);
    return body;
  }

  return {
    text,
    async json(url) {
      const body = await text(url);
      try {
        return JSON.parse(body);
      } catch {
        throw new Error(`not JSON (the site may have changed): ${url}`);
      }
    },
  };
}
