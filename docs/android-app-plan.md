# Hackzy for Android: plan

Written 29 December 2026. Nothing here is built yet.

## Decided

| Question | Answer |
|---|---|
| Scope | Everything the website does, built in stages |
| Where students get it | Google Play Store |
| Server while building | The laptop. Hosting is chosen before testers get the app |
| Web address | `hackzy.in`, which the released app talks to |

## Approach

React Native with Expo (SDK 58), in an `app/` folder in this repository, with real native screens in the website's colours and fonts (Bricolage Grotesque and Inter, light and dark).

- **Not a wrapper around the website.** It would be quicker, but Google refuses sign-in inside an embedded web view.
- **Not plain React Native without Expo.** More native setup to maintain, and nothing gained here.

The app reuses the website's own filtering code (`site/src/lib/view.ts`), so both always give the same results. It downloads the open events once and filters on the phone. That makes filters instant, works with no signal, and means **your location never leaves the phone**.

## Screens

| Tab | What is in it |
|---|---|
| Explore | Closing soon, search, list or grid, filters in a bottom sheet (list first, one screen each, chips, Clear all), Near me |
| Saved | Saved hackathons and their deadline reminders |
| People | Teammates by hackathon, role, skill, college or city |
| Inbox | Hellos, invites, chats |
| You | Sign in, profile, GitHub sync, my teams, delete account |

Plus: event page (details, share, add to calendar, map preview and directions, register on the original platform, teams for this event), person page, chat, team form. People and Inbox appear only when sign-in is set up, as on the website.

One thing the app adds: a reminder on the phone before a saved hackathon's registration closes. It needs no server.

## Changes to the website's server

The site has no API today. Add `/api/v1/`, using the same functions the web pages call, so the rules (18+, blocks, daily limits, who may chat) are not written twice.

| Call | Uses |
|---|---|
| `GET events`, `GET events/:id` | `readSite`, `readDetails` |
| `POST session`, `DELETE session` | `signIn`, `signOut` |
| `GET`, `PUT`, `DELETE me` | `saveProfile`, `deleteAccount` |
| `GET people`, `GET people/:id`, `POST people/act` | `people`, `visible`, `reach` |
| `GET teams`, `POST teams/act` | `cards`, `act` |
| `GET inbox`, `GET messages/:id` | `waiting`, `chats`, `thread` |

**Sign-in:** the app opens the phone's browser, you sign in with Google or GitHub as on the website, and the browser hands the app a one-time code. The app swaps it, together with a secret only it holds, for a session kept in the phone's secure storage. The same Google and GitHub keys and callback addresses are used.

**Safety:** `/api/v1/` reads the session only from the request header, never from cookies, so another website cannot act as you. Every input is validated as the web forms are.

## Build order

Each step ends with a check that has to pass before the next.

**Stage 1: browsing**

1. Create `app/`, share the filtering code, set up colours and fonts. Check: it runs on a phone, and dates show in India time.
2. `events` calls, with tests. Check: the API and the website list the same events.
3. Explore, search, filters, Near me, offline copy. Check: same filter gives the same count as the website.
4. Event page, share, calendar, map, saved, reminders. Check: a reminder arrives.

**Stage 2: people**

5. Sign-in and profile. Check: with the built-in pretend providers (`e2e/server.ts`), then with real keys.
6. People, teams, chat, block and report, delete account. Check: two accounts can meet, chat and block each other.

**Stage 3: publishing**

7. Privacy policy and terms pages on the website, and accepting the terms before posting anything (Play asks this of apps where people write to each other).
8. Buy `hackzy.in` and put the server online there (needs a hosting choice and MongoDB Atlas).
9. Icon, screenshots, store text, data safety form, signed build.
10. Closed test with 12 testers for 14 days, then apply for public release.

**Testing throughout:** unit tests for the API and sign-in exchange, and scripted taps (Maestro) through browsing, filtering, sign-in and chat on a real phone. A phone over USB is used rather than the emulator, which takes a lot of memory.

## Not in the first version

- iPhone app.
- Notifications for new messages. They need Google's Firebase; the inbox shows new messages when the app is open. Add it after release if students miss messages.

## Needed from you

| What | When |
|---|---|
| An Android phone with USB debugging on | Step 1 |
| Google and GitHub sign-in keys in `.env` (README has the steps) | Step 5 |
| Play Console account: $25 once, with identity check. Start early | Step 9 |
| A public contact email for the store listing and privacy policy | Step 7 |
| Buy `hackzy.in` (soon, before someone else does) | Now |
| Hosting choice | Step 8 |
| 12 people with Android phones who stay signed up for 14 days | Step 10 |

Proposed app ID: `in.hackzy.app`, to match the domain. It can never be changed after publishing. `in` is a reserved word in Kotlin, so step 1 checks that it builds; `com.hackzy.app` is the fallback.

## Risks

- **Listing terms.** The table under "Before going public" in the README is still empty, and some platforms restrict reuse. A store listing makes the app much more visible, so settle it before step 10.
- **The name.** `hackzy.com` is already registered; `hackzy.in` looked free on 29 December 2026. A quick search found no app or platform called Hackzy, but that is not a full check: search Play and trademarks before step 9.
- **Moderation.** Reports are only seen when you run `npm run reports`. With real users, that has to be often.
