# Google Play: what to paste and what to answer

Pictures are in `docs/play/`: `icon-512.png`, `feature-graphic.png`, eight `phone-*.png`, six `tablet-*.png` (use them for both 7 and 10 inch).
They are the app's real screens with made-up hackathons, posters and people, because Google may refuse other companies' logos. `tools/play-pictures.ts` makes them again.

Descriptions for people who cannot see them, in order:

- **Phone:** 1. Home screen with search, filters and hackathons closing soon. 2. A hackathon's page with its closing date, place and time left. 3. Saved hackathons, with a reminder before each closes. 4. The list of filters: mode, city, state, distance, dates and team. 5. Students to team up with, and why each one fits. 6. A chat between two teammates. 7. Hackathon discussions and the latest posts. 8. A hackathon's page in dark mode.
- **Tablet:** 1. Home screen with hackathons in two columns. 2. A hackathon's page with prize, team size and dates. 3. Filters beside the list. 4. Students to team up with, in two columns. 5. Hackathon discussions and the latest posts. 6. The discussion of one hackathon.
- **Feature graphic:** The Hackzy logo: find your next hackathon, find the team to build with.

## Store listing

- **App name:** Hackzy: Hackathons & Teams
- **Category:** Education. **Contact email:** the same as `SUPPORT_EMAIL`. **Website:** https://hackzy.in
- **Short description:** Open hackathons from many platforms, and teammates to build with.
- **Full description:**

> Hackzy gathers open hackathons from many platforms, India first, so you do not have to check each one.
>
> FIND ONE THAT FITS
> • Filter by city, online or in person, dates, theme, team size and free entry
> • See what is near you
> • Prizes, team size, dates and place where the organiser has given them, and "Not announced" where not
> • Register on the organiser's own page
>
> NEVER MISS A DEADLINE
> • Save hackathons and get a reminder before registration closes
> • Alerts for new ones that match what you pick
>
> FIND A TEAM, IF YOU WANT ONE
> • Say what you do in under a minute, and see your best matches first
> • See who has the skills your team is missing
> • Start a team, invite people and chat
>
> A DISCUSSION FOR EVERY HACKATHON
> • Say you are going, and see how many others are
> • Ask about the rules, share a cab, test an idea before you build it
> • Show what you built, and mark the answer that helped
> • Read reviews from people who were there: organisation, mentors, judging, food
>
> Profiles, teams and chat are for people who are 18 or older. Hackzy is not run by the hackathons it lists: always confirm dates on the official page.

## App content

- **Privacy policy:** https://hackzy.in/privacy
- **Delete account address:** https://hackzy.in/delete-account
- **Ads:** no. **Government, health or financial app:** no. **News app:** no.
- **Target age:** 18 and over.
- **App access:** everything is behind sign-in. Give the reviewers a Google account made only for this, with a finished profile and without two-step sign-in.
- **Content rating:** people can write to each other and see what others post: yes. There is reporting, blocking and hiding after three reports. Shares exact location with others: no. Buying: no. Violence, sex, drugs, gambling: no.

## Data safety

Collected: yes. Encrypted on the way: yes. People can ask for deletion: yes. Sold or shared for ads: no.

| Play's name | Collected | Required | Why |
|---|---|---|---|
| Name | yes | yes | App functionality, account management |
| User IDs | yes | yes | App functionality, account management |
| Photos (the account picture's address) | yes | yes | App functionality |
| Other personal info (college, course, links, skills) | yes | optional | App functionality |
| Other in-app messages | yes | optional | App functionality |
| Other user-generated content (posts, reviews, comments, teams) | yes | optional | App functionality |
| App interactions (votes, likes, hackathons you say you are going to) | yes | optional | App functionality |
| Approximate location | no: "Near me" stays on the phone | | |
| Email address, contacts, precise location, device IDs | no | | |

Name, picture and profile are seen by other signed-in people only as `/privacy` describes. Read this table again whenever the app starts keeping something new.

## Order of work

1. Site live on https://hackzy.in with sign-in keys.
2. Signing key and `sh app/release.sh` (README, "For Google Play"). Add the release key's fingerprint wherever a sign-in provider asks for one; the browser sign-in used here does not need it.
3. Internal testing first, on a real phone, against the live site.
4. A personal account opened after November 2023 needs a closed test with 12 people for 14 days before it can go public.
