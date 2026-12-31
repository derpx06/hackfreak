# Hackzy

Open hackathons from 21 platforms, India first. Every register link goes to the original platform.

## Run everything with one command

```sh
docker compose --profile app up -d --build     # database, cache, website and the daily sync
```

The site is on http://localhost:4321 (`PORT=8080 docker compose ...` for another port). The sync runs at once, then every day at about 8 am and 8 pm India time, and restarts with the machine. `docker compose logs -f sync` shows what it did.

## What the site does

- Search as you type (press `/`), with spelling mistakes forgiven.
- Near me: your position, rounded to about a kilometre, or any city, within 25 to 500 km.
- Filters that combine: mode, city, state, distance, registration and start dates, team size, entry fee, prize, theme, platform. Several values at once, and the address can be shared. What is applied shows as chips that come off one at a time or all at once; "All filters" opens them as a list, one screen each.
- Save hackathons (kept in your browser), add a deadline to your calendar, and send one to your team on WhatsApp, Telegram, LinkedIn, X or email.
- Events held in person show a small Google Maps preview with directions. The preview loads from Google, so Google sees that visit to that page; nothing else on the site does this.
- Find teammates (when sign-in is set up): sign in with Google or GitHub, sync your public projects, add LinkedIn, and switch on "Looking for a team" for any hackathon or chosen ones. Browse people by hackathon, role, skill, college or city, best fit first with the reason shown, or nearest to your city, or those who do what you do not. Year, achievements, hackathons so far and what you go for are optional.
- Say hi, or invite someone to your team. Chat opens only after they say yes. Block and report on every profile and chat.
- Teams: start one on an event, ask to join, accept or decline.
- A grid or list of events under a "Closing soon" feature with the next ones queued beside it, search and filters, in light and dark, for phone and desktop, keyboard and screen reader friendly. Filtering works without JavaScript.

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

## Android app

In `app/`, built with Expo. It reads the same events through `/api/v1/` and filters them with the website's own code, on the phone.

- **Explore**: search, filters, near me, saved hackathons with a reminder before each closes, and the event page.
- **Settings**: everything that can be set, in one place: your account, light or dark, and each kind of notification (new hackathons, closing reminders, messages).
- **Alerts** (in Settings): a notification when a new hackathon fits your rules (online or in person, near you, cities, free or paid, prize, themes, quiet at night). The rules and your place stay on the phone; the app asks for the list every hour or so in the background, which Android may delay to save battery.
- **Votes and comments** on every hackathon. Links, emails and phone numbers are taken out of comments, and one that three people report is hidden from then on (`npm run reports` shows you who and why).
- **People** (a side feature; hackathons come first): the app asks for a Google or GitHub sign-in once, when the website has keys for it. A profile is asked for only when somebody looks for a team. Each hackathon has one "Find a team" row, which opens the people who want it and the teams with room: list yourself, start a team, invite, ask to join, answer, chat, block and report. People can be sorted by best fit, nearest city or who fills your gaps. The rules are the website's own.

Signing in needs nothing beyond the website's own keys (below): the app opens the website's sign-in in the phone's browser and gets a one-time code back.

With the website running on this computer (`PORT=4325 npm start` after `npm run build`) and a phone plugged in with USB debugging on:

```sh
cd app
npm ci
adb reverse tcp:4325 tcp:4325   # the phone's localhost:4325 is now this computer's
adb reverse tcp:8081 tcp:8081
JAVA_HOME=/usr/lib/jvm/java-17-openjdk npx expo run:android
```

A release build talks to `https://hackzy.in` instead; `EXPO_PUBLIC_SITE_URL` overrides either.

### For Google Play

Raise `versionCode` in `app/app.json` for every upload, then `sh app/release.sh`. It writes `app/android/app/build/outputs/bundle/release/app-release.aab`, signed with the key in `~/hackzy-keys`: `hackzy.jks` (alias `hackzy`) and `password.txt`. Keep a copy of that folder somewhere safe, never in the repo. To make a new one: `keytool -genkeypair -keystore hackzy.jks -alias hackzy -keyalg RSA -keysize 2048 -validity 10000`.

Play asks for a privacy policy and an address where an account can be deleted: `https://hackzy.in/privacy` and `https://hackzy.in/delete-account`. Set `SUPPORT_EMAIL` on the server to show a contact address on those pages; without it they point to the GitHub issues.

The listing text, pictures and the answers to Play's forms are in `docs/play-store.md`.

Google reviews the app behind its sign-in, so give them a test account under "App access" in the Play Console.

## Sign-in, teammates and chat

Off until `SITE_URL` and the two keys of at least one provider are set; without them there is no sign-in and nothing about people.

To try it all without any keys, on made-up events with a pretend sign-in: `npm run build && node e2e/server.ts`, then open http://127.0.0.1:4329 (needs `mongod`, or downloads it; nothing is kept).

### Google

In [Google Cloud Console](https://console.cloud.google.com):

1. Pick or create a project (top bar), then open **Google Auth Platform** (search for it).
2. **Get started**: app name `Hackzy`, your support email, audience **External**, your contact email, accept the policy, **Create**.
3. **Data Access** → **Add or remove scopes**: tick `openid` and `.../auth/userinfo.profile` only, **Update**, **Save**. The site never asks for email addresses.
4. **Audience** → **Publish app**. While it stays in "Testing", only the test users you list there can be relied on.
5. **Clients** → **Create client** → application type **Web application**. Under **Authorised redirect URIs** add, exactly:
   - `http://localhost:4321/auth/callback` for your machine
   - `https://hackzy.in/auth/callback` for the live site
6. **Create**, then copy the client ID and the client secret at once: the secret is shown only at this step.

### GitHub

1. On GitHub: your picture → **Settings** → **Developer settings** → **OAuth apps** → **New OAuth App**.
2. Application name `Hackzy`, Homepage URL your site's address.
3. **Authorization callback URL**: `http://localhost:4321/auth/github/callback`. **Add callback URL** for the live one, `https://hackzy.in/auth/github/callback`. Leave device flow off.
4. **Register application**, copy the Client ID, then **Generate a new client secret** and copy it at once.

The site asks GitHub for no permissions beyond public data, reads the profile and repositories once, and throws the token away.

### Then

Put the keys in `.env` (never commit it), or in your host's environment:

```sh
GOOGLE_CLIENT_ID=....apps.googleusercontent.com
GOOGLE_CLIENT_SECRET=...
GITHUB_CLIENT_ID=...
GITHUB_CLIENT_SECRET=...
SITE_URL=http://localhost:4321   # the address people type, the same as in the callback URLs
```

Then `npm run build && npm start`, or `docker compose --profile app up -d --build`. Google may take a few minutes to accept a new redirect URI. Browse at the `SITE_URL` address itself (`localhost`, not `127.0.0.1`), or sign-in will not finish.

What is stored: `users` (the provider's account id, name, picture, what they typed on their profile, public GitHub facts, when they confirmed being 18+), `sessions` (a hash of the cookie, 30 days), `teams`, `links` (who said hi to whom), `messages`, `blocks` and `reports`. No email addresses, phone numbers from providers or access tokens. "Delete my account" removes a person's records; reports made about them and blocks made against them stay.

- People and teams are for those who confirm they are 18 or older (India's DPDP Act needs a parent's consent below that).
- Someone is listed only after switching on "Looking for a team". Contact links are shown only to members of the same team.
- Chat needs a yes: an accepted hello, or a place on the same team. Messages are not end-to-end encrypted: whoever runs the database can read them.
- Limits per person per day: 20 hellos, invites, team posts and requests; 300 messages.
- Accounts are not matched by email, so sign in the same way each time, or connect the second provider from your profile first.

**Reports are yours to read.** `npm run reports` lists open ones with the last 30 messages; `npm run reports -- ban <user id>` signs that person out, removes them everywhere and stops them coming back; `-- done <report id>` closes one. Nothing emails you, so run it often. A team post is reported as a GitHub issue; the part after `#team-` is its id (`db.teams.deleteOne({ _id: "<id>" })`).

## Commands

| Command | What it does |
|---|---|
| `npm test` | Unit and database tests (needs `mongod` and `redis-server` installed, or lets the test download MongoDB) |
| `npm run test:e2e` | Browser test at 360px and 1280px (`npx playwright install chromium` once) |
| `npm run check:live` | Calls every source once and shows a sample. Saves nothing |
| `npm run check:links` | Opens 30 random register links |
| `npm run reports` | Reports people have sent, and banning |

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

The website and the back end are one program, so there is one thing to deploy and one address. The app uses that same address. Two ways:

**Free: Vercel for the site, Atlas for the database, GitHub for the sync.** Enough for a few thousand people a month. Vercel pauses a free project that passes 1 million requests or 4 hours of computing in a month, and the app stops with it, so move to a server before that.

1. **MongoDB Atlas**: a free cluster, in Mumbai if offered. Make two database users with long random passwords, both "Read and write to any database": one for the site, one for GitHub. Under Network Access allow `0.0.0.0/0`, since neither Vercel nor GitHub has a fixed address. Put `/hackzy` before the `?` of the connection address.
2. **Redis** (optional): a free one from redis.io or Upstash. It keeps the site up when the database is not.
3. **GitHub**: Settings → Secrets and variables → Actions. Secrets `MONGODB_URI` and `REDIS_URL`; variable `SITE_URL`. Then Actions → **update** → Run workflow, once. It fills the database, makes its indexes, and runs itself twice a day from then on. **health** asks the site how it is every half hour, and GitHub emails you when it does not answer.
4. **Vercel**: Add New → Project → this repo. Leave the root directory and build settings alone (`vercel.json` has them). Under Environment Variables, for Production only, set `MONGODB_URI`, `REDIS_URL`, `SITE_URL=https://hackzy.in`, the sign-in keys, `SUPPORT_EMAIL`, `STATUS_PASSWORD` and `REPO_URL`. Deploy, then Settings → Domains → add the address and copy the record it shows to where you bought the domain.
5. **Backups**: free Atlas has none to rely on. In `.env` on your own computer put `LIVE_MONGODB_URI` (the Atlas address) and `BACKUP_PASSWORD` (long, and written down somewhere else too). With Docker running, `npm run backup` then writes a locked copy to `backups/`; run it often, at least weekly. To put one back: `npm run backup -- restore backups/FILE`.

**On a small server, with the database on Atlas and the work done by GitHub.** 1 GB of memory is enough; 2 GB leaves room for another service. Do steps 1 and 3 above first.

1. Ubuntu 24.04, ports 22, 80 and 443 open, a fixed address, and a key of its own for signing in as `ubuntu`. Copy `deploy/setup.sh` there and run `sudo sh setup.sh` once.
2. Put `/opt/hackzy/.env` on it: `MONGODB_URI`, `SITE_URL=https://hackzy.in`, `DOMAIN=hackzy.in`, the sign-in keys, `SUPPORT_EMAIL`, `STATUS_PASSWORD` and `REPO_URL`.
3. Point A records for the address and its `www` at the server.
4. On GitHub add the variable `SERVER` (the server's address) and the secrets `SERVER_KEY` (the private key) and `SERVER_HOST` (the output of `ssh-keyscan -t ed25519 ADDRESS`). From then on every push that passes the tests goes live by itself, and one that does not start is replaced by the version before it.

After changing `.env`: `cd /opt/hackzy && docker compose up -d`. To see what it says: `docker compose logs -f web`.

**On a server (VPS): everything on one machine.** 2 GB of memory is enough to start; 4 GB is comfortable. Remove the `MONGODB_URI` secret from GitHub, so that only the server syncs.

1. Point the domain's A record at the server's address, and open ports 80 and 443.
2. Install Docker, then `git clone` this repo there and `cp .env.example .env`. In `.env` set `SITE_URL=https://hackzy.in`, the Google and/or GitHub keys (see above), `STATUS_PASSWORD` and `SUPPORT_EMAIL`.
3. `docker compose --profile app --profile live up -d --build`

That runs the website with HTTPS, the database, the cache, the sync at 8 am and 8 pm India time, and a daily backup in `backups/` (copy those off the server now and then). To update: `git pull` and the same command again. To restore: `docker compose exec -T mongo mongorestore --drop --gzip --archive < backups/hackzy-DATE.gz`.

Either way: visit counts (optional, no cookies) need a Cloudflare Web Analytics site and `CF_BEACON_TOKEN`. Check 50 events by hand, then share the address.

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
| DoraHacks | Read through its own public feed, which asks for one visit every 6 hours at most. Terms page not found | |
| Luma | Read through its own city calendar subscriptions. Terms allow use "through our publicly supported interfaces" (30 Dec 2026) | |
| KnowAFest | Not checked in full | |
| TechGig | Terms page not found | |
| DevSpot | Not read | |
| HackIndia | Not read | |
| Hackathons UK | Not read | |
| HackerRank | Only `/contests`, the page its robots.txt opens. Terms not read | |
| AngelHack | Not read | |

Left out on purpose:

- **Devpost**: its terms forbid using "scripts, robots" to "scrape, crawl or spider the Site" and it refuses our bot on its hackathon page (403, 30 Dec 2026). A hackathon hosted there can be added by hand in `data/manual.json`, or automatically once Devpost agrees.
- **Eventbrite, Meetup, TAIKAI, HackQuest**: terms.
- **Other listing sites** (hackathon.com, hackathons.space, hackathonmap.com): they copy from the platforms above.
