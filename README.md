# HackFreak

Open hackathons from 12 platforms, India first. Every register link goes to the original platform.

## Run everything with one command

```sh
docker compose --profile app up -d --build     # database, cache, website and the daily sync
```

The site is on http://localhost:4321 (`PORT=8080 docker compose ...` for another port). The sync runs at once, then every day at about 8 am and 8 pm India time, and restarts with the machine. `docker compose logs -f sync` shows what it did.

## What the site does

- Search as you type (press `/`), with spelling mistakes forgiven.
- Near me: your position, rounded to about a kilometre, or any city, within 25 to 500 km.
- Filters that combine: mode, city, state, distance, registration and start dates, team size, entry fee, prize, theme, platform. Several values at once, and the address can be shared.
- Save hackathons (kept in your browser), add a deadline to your calendar, share a page.
- A dark card grid with a closing-date radar and a city map, for phone and desktop, keyboard and screen reader friendly. Filtering works without JavaScript.

## Run it

```sh
npm ci
docker compose up -d     # local MongoDB and Redis
cp .env.example .env     # ready for the local databases above
npm run update           # fetch and save once (the first run takes several minutes)
npm run schedule         # or: keep syncing twice a day
npm run build && npm start   # http://localhost:4321 (set PORT=... if that is taken)
```

Needs Node 22.18 or newer.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Unit and database tests (needs `mongod` and `redis-server` installed, or lets the test download MongoDB) |
| `npm run test:e2e` | Browser test at 360px and 1280px (`npx playwright install chromium` once) |
| `npm run check:live` | Calls every source once and shows a sample. Saves nothing |
| `npm run check:links` | Opens 30 random register links |

## How it stays reliable

- One broken source never stops the others; its last good listings stay up.
- A sudden drop in numbers is held back until it repeats 4 runs. An empty reply or a vanished field is never accepted.
- A source that has not answered properly for 14 days is taken off the site, since its dates may have moved.
- A source gets 15 minutes per run, and a site that keeps failing is left alone until the next run.
- A typo in a hand-edited file skips that entry and fails the run loudly; the update itself still saves.
- `/health` answers 503 when the data is more than 36 hours old; point an uptime monitor at it.
- A source with more than 30% unreadable rows is treated as failed.
- Each update is one database transaction, and an empty list never replaces events.
- Every day's events are also copied into the `history` collection (one row per event per India date) and never deleted.
- The site reads memory, then Redis, then MongoDB, and serves the last good copy if the database is down.
- Refusals (401, 403, 405, 429, CAPTCHA, robots.txt) are recorded, never worked around.
- No organiser phone numbers or emails are stored.

## Rules learned from real data

- Unstop lists robo races, pitch contests and lab tests as hackathons. A listing is kept only if its title or description calls itself a hackathon, ideathon, game jam, build sprint or similar. Remove any that slip through with an override (`"hidden": true`).
- A midnight deadline is shown as 11:59 pm the evening before.
- Unstop's "start date" is the day a listing opened. An event's start is taken from its rounds, or shown as not announced.
- Devnovate forbids other sites from showing its images, so its events use the plain card.
- ETHGlobal links end in `/home`; the shorter address answers with a server error.
- WhereUElevate had no open hackathon on 28 December 2026.

## Turn a source off

In `config/sources.json` set `"enabled": false`. To add one, add a file in `src/sources/`, a line in that config, and a sample in `tests/fixtures/`.

## Fix a wrong event

Edit `data/overrides.json`, keyed by any register link. Overrides always win. Times are India time.

```json
{
  "https://example.com/event": { "registrationDeadline": "2027-02-05 18:00", "city": "Pune" },
  "https://example.com/remove-me": { "hidden": true }
}
```

## Add an event by hand

In `data/manual.json`:

```json
[{ "title": "Smart India Hackathon", "url": "https://sih.gov.in", "registrationDeadline": "2027-09-30", "country": "India" }]
```

Commit and push; the next update picks it up (or run the workflow by hand). With Docker, rebuild: `docker compose --profile app up -d --build`.

## Go live

1. Create a **public** GitHub repo and push. Its address is the bot's contact URL.
2. MongoDB Atlas: create a free cluster and a database user with a long random password. Under Network Access allow `0.0.0.0/0` (GitHub's servers have no fixed address).
3. Redis (optional): any hosted Redis, for example Upstash. Without it the site caches in memory.
4. In the repo's Settings → Secrets and variables → Actions add `MONGODB_URI` and `REDIS_URL`.
5. Run the **update** workflow once by hand. From then on it runs itself twice a day. Without the secret, a manual run only rehearses on a throwaway database.
6. On a Node host: `npm ci && npm run build && npm start`, from the repo root, with `MONGODB_URI`, `REDIS_URL`, `HOST=0.0.0.0`, `PORT`, `SITE_URL` (public address) and `REPO_URL`.
7. Visit counts (optional, no cookies): create a Cloudflare Web Analytics site and set `CF_BEACON_TOKEN`.
8. Check 50 events by hand, then share the address.

## Before going public

The rule used: a source is on if its robots.txt allows the page read. **Some terms restrict reuse.** Fill in each line.

| Source | What its terms say (read 28 Dec 2026) | Permission or decision, date |
|---|---|---|
| Unstop | Could not load the terms | |
| Devfolio | No scraping clause found | |
| Hack2Skill | No scraping clause found | |
| Devnovate | Could not load the terms | |
| Commudle | Could not load the terms | |
| WhereUElevate | Forbids mirroring its material | |
| Reskilll | No terms link found | |
| HackerEarth | Use limited to your own internal business purposes | |
| MLH | Content licensed for personal, non-commercial use | |
| ETHGlobal | No scraping clause found | |
| lablab.ai | Not read | |
| Hack Club | Public API; credit given in the footer | |

Left out on purpose: Devpost, Luma, Eventbrite, Meetup, TAIKAI, HackQuest (terms) and DoraHacks (refused the request).
