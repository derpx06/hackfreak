/** People as they are kept, and as the app is told about them. No imports: the app reads this file too. */
export const ROLES = ["Frontend", "Backend", "ML/AI", "Design", "Mobile", "Product/Pitch", "Hardware"] as const;

// what tells you whether somebody fits your team; every one of them is optional
export const YEARS = ["1st year", "2nd year", "3rd year", "4th year", "Postgraduate", "Graduated"] as const;
export const HACKS = ["My first one", "1 to 3", "4 to 9", "10 or more"] as const;
export const GOALS = ["To win", "To learn", "To build something real", "To meet people"] as const;
export const TIMES = ["A few evenings", "Weekends", "All in"] as const;
export const INTERESTS = ["AI and ML", "Web3", "Fintech", "Health", "Climate", "Education", "Games", "Security", "Hardware and IoT", "Social good", "Developer tools", "Open source"] as const;

/** What people type one to a line, and how many lines of it. */
export const LINES = [
  { key: "achievements", name: "Achievements", one: "achievement", max: 10, hint: "Won a college hackathon with a bus app" },
  { key: "projects", name: "Projects", one: "project", max: 6, hint: "Mess menu app: 400 students use it. Flutter, Firebase" },
  { key: "experience", name: "Internships and experience", one: "role", max: 5, hint: "Backend intern at a fintech startup, summer 2026" },
  { key: "certificates", name: "Certificates and courses", one: "certificate", max: 6, hint: "AWS Cloud Practitioner, 2026" },
] as const;
export type LineKey = (typeof LINES)[number]["key"];

/** Where else somebody can be looked up. `at` is the address their name goes on the end of. */
export const PAGES = [
  { key: "github", name: "GitHub", at: "github.com/" },
  { key: "x", name: "X", at: "x.com/", was: "twitter.com/" },
  { key: "devfolio", name: "Devfolio", at: "devfolio.co/@" },
  { key: "leetcode", name: "LeetCode", at: "leetcode.com/u/", was: "leetcode.com/" },
  { key: "codeforces", name: "Codeforces", at: "codeforces.com/profile/" },
  { key: "codechef", name: "CodeChef", at: "codechef.com/users/" },
  { key: "kaggle", name: "Kaggle", at: "kaggle.com/" },
  { key: "huggingface", name: "Hugging Face", at: "huggingface.co/" },
  { key: "behance", name: "Behance", at: "behance.net/" },
  { key: "dribbble", name: "Dribbble", at: "dribbble.com/" },
  { key: "youtube", name: "YouTube", at: "youtube.com/@" },
] as const;
export type PageKey = (typeof PAGES)[number]["key"];
export type Pages = Partial<Record<PageKey, string>>;

/** A name, "@name" or the full address, made into the one address on that site. Null for anything else. */
export function pageUrl(key: PageKey, typed: string): string | null {
  const page: { at: string; was?: string } = PAGES.find((p) => p.key === key)!;
  const plain = typed.trim().replace(/^https?:\/\//i, "").replace(/^(www|m)\./i, "").replace(/[?#].*$/, "").replace(/\/$/, "");
  const start = [page.at, page.was].find((a) => a && plain.toLowerCase().startsWith(a));
  const name = (start ? plain.slice(start.length) : plain).replace(/^@/, "");
  // "github.com" alone is the site, not a person
  if (!/^[\w.-]{1,60}$/.test(name) || !/[a-z0-9]/i.test(name) || name.toLowerCase() === page.at.split("/")[0]) return null;
  return `https://${page.at}${name}`;
}
/** The person's name in such an address. */
export const pageName = (key: PageKey, url: string) => url.slice(`https://${PAGES.find((p) => p.key === key)!.at}`.length);

/** What GitHub shows anyone about the account, as of the last sign-in or sync. No email, no token. */
export type GitHub = {
  id: number;
  login: string;
  avatar: string | null;
  bio: string | null;
  repoCount: number;
  languages: string[];
  repos: { name: string; description: string | null; language: string | null; stars: number; url: string }[];
  syncedAt: string;
};

export type User = {
  _id: string; // a hash of Google's id for the account, or "gh-..." for one that started on GitHub
  name: string;
  picture: string | null;
  college: string | null;
  city: string | null;
  at?: [number, number] | null; // the middle of that city, never where they are themselves
  skills: string[];
  contact: string | null;
  adultAt: string | null; // when they confirmed being 18 or older
  google?: string; // that hash, once linked or signed in with
  github?: GitHub;
  roles?: string[];
  about?: string | null;
  linkedin?: string | null;
  site?: string | null; // GitHub page or portfolio, as typed
  year?: string | null;
  hacks?: string | null; // how many hackathons so far
  goal?: string | null;
  time?: string | null;
  achievements?: string[];
  projects?: string[];
  experience?: string[];
  certificates?: string[];
  headline?: string | null;
  course?: string | null;
  languages?: string[]; // spoken
  interests?: string[];
  pages?: Pages;
  open?: boolean; // looking for a team, for any hackathon
  lookingFor?: string[]; // and for these ones
  updatedAt?: string;
  banned?: boolean;
  used?: { day: string; n: number };
  sent?: { day: string; n: number };
  said?: { day: string; n: number };
};

/** A person as they appear in a list. */
export const brief = (u: User) => ({ id: u._id, name: u.name, picture: u.picture ?? u.github?.avatar ?? null, college: u.college, city: u.city, roles: u.roles ?? [], skills: u.skills.length ? u.skills : (u.github?.languages ?? []), year: u.year ?? null, hacks: u.hacks ?? null, goal: u.goal ?? null, best: u.achievements?.[0] ?? null, has: { github: !!u.github, linkedin: !!u.linkedin } });
export type Brief = ReturnType<typeof brief>;

/** The optional part of a profile, for its own page and form. */
export const more = (u: User) => ({ headline: u.headline ?? null, course: u.course ?? null, languages: u.languages ?? [], interests: u.interests ?? [], achievements: u.achievements ?? [], projects: u.projects ?? [], experience: u.experience ?? [], certificates: u.certificates ?? [], pages: u.pages ?? {} });
export type More = ReturnType<typeof more>;

/** Your own profile, all of it. */
export const mine = (u: User, google: boolean) => ({
  id: u._id, name: u.name, picture: u.picture ?? u.github?.avatar ?? null, ready: !!u.adultAt, college: u.college, city: u.city, about: u.about ?? null,
  skills: u.skills, roles: u.roles ?? [], linkedin: u.linkedin ?? null, site: u.site ?? null, year: u.year ?? null, hacks: u.hacks ?? null, goal: u.goal ?? null, time: u.time ?? null, ...more(u), contact: u.contact, open: !!u.open, lookingFor: u.lookingFor ?? [], github: u.github ?? null, google,
});
export type Me = ReturnType<typeof mine>;

/** Somebody on a team, as another person on or near it sees them. */
export type Person = Pick<User, "name" | "picture" | "college" | "city" | "skills" | "contact"> & { id: string; roles: string[]; github: GitHub | null };

/** One team, cut down to what one viewer may see. */
export type Card = {
  id: string;
  event: string;
  eventTitle: string;
  building: string;
  wanted: string[];
  spots: number;
  open: boolean;
  live: boolean;
  you: "owner" | "member" | "asked" | "invited" | "declined" | null;
  /** the note that came with your invite */
  invite: string;
  owner: Person | null;
  members: Person[];
  requests: (Person & { note: string })[];
  invited: Person[];
};

/** What a profile still lacks, the most useful first: what others look for when they judge a teammate. */
export function lacks(u: Pick<User, "skills" | "college"> & Partial<Pick<User, "roles" | "about" | "linkedin" | "site" | "github" | "year" | "hacks" | "goal" | "achievements" | "projects" | "pages">> | Me): string[] {
  const has: [unknown, string][] = [
    [u.roles?.length, "what you do on a team"],
    [u.skills.length, "your skills"],
    [u.about, "a few words about you"],
    [u.linkedin, "your LinkedIn"],
    [u.github || u.site || (u.pages && Object.values(u.pages).some(Boolean)), "your GitHub or portfolio"],
    [u.hacks, "how many hackathons you have done"],
    [u.goal, "what you want from one"],
    [u.achievements?.length, "something you are proud of"],
    [u.projects?.length, "a project you built"],
    [u.college, "your college"],
    [u.year, "your year"],
  ];
  return has.filter(([there]) => !there).map(([, name]) => name);
}
export const PROFILE_PARTS = 11;

/** Kilometres between two points. */
export function km([lat1, lng1]: readonly [number, number], [lat2, lng2]: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(a));
}

/** What a community post is about. The first is what a post without one becomes. */
export const TOPICS = ["Question", "Idea", "Travel", "Project", "Win", "Review", "Tip"] as const;
export type Topic = (typeof TOPICS)[number];
/** What people score a hackathon on once they have been there, 1 to 5. */
export const SCORES = { run: "Organisation", mentors: "Mentors", judging: "Fair judging", food: "Food and stay" } as const;
export type Scores = Partial<Record<keyof typeof SCORES, number>>;
/** As much of a hackathon as its room needs, also long after it has left the list. */
export type HackBrief = { id: string; title: string; poster: string | null; city: string | null; mode: string | null; startsAt: string | null; endsAt: string | null; registrationDeadline: string | null };
export type RoomCard = { event: HackBrief; posts: number; going: number; you: boolean };
/** `scores` are averages over `reviews` people. */
export type RoomInfo = RoomCard & { reviews: number; scores: Scores };
/** Where a hackathon is: taking registrations, waiting to start, running, or over. */
export type Stage = "open" | "soon" | "on" | "over";
export function stage(e: Pick<HackBrief, "startsAt" | "endsAt" | "registrationDeadline">, now = new Date()): Stage {
  const at = (iso: string | null) => (iso ? Date.parse(iso) : null);
  const [start, end, last] = [at(e.startsAt), at(e.endsAt), at(e.registrationDeadline)];
  const t = now.getTime();
  // with no end given, a hackathon is taken to last two days
  const until = end ?? (start === null ? null : start + 2 * 86_400_000);
  if (until !== null && t > until) return "over";
  if (last !== null && t <= last) return "open";
  if (start !== null && t >= start) return "on";
  return last === null ? "open" : "soon";
}
/** Where a project may be shown: places for code and demos, so a post cannot send people just anywhere. */
export const SHOWCASE = ["github.com", "gitlab.com", "devfolio.co", "devpost.com", "youtube.com", "youtu.be", "figma.com", "huggingface.co", "kaggle.com", "play.google.com", "github.io", "vercel.app", "netlify.app", "streamlit.app", "web.app"] as const;
/** The address of a project there, or null. */
export function projectUrl(typed: string): string | null {
  const address = /^https?:/i.test(typed.trim()) ? typed.trim() : `https://${typed.trim()}`;
  if (address.length > 200 || !URL.canParse(address)) return null;
  const url = new URL(address);
  const ours = SHOWCASE.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  // a site's front page is nobody's project; one hosted under it is
  if (!ours || url.username || url.password || url.port || (url.pathname === "/" && SHOWCASE.some((h) => url.hostname.replace(/^www\./, "") === h))) return null;
  return `https://${url.host}${url.pathname}${/^(www\.)?youtube\.com$|^play\.google\.com$/.test(url.hostname) ? url.search : ""}`;
}
export type Post = { id: string; topic: string; text: string; at: string; mine: boolean; name: string; picture: string | null; from: string | null; user: string | null; event: { id: string; title: string } | null; tech: string[]; link: string | null; best: string | null; scores: Scores | null; likes: number; liked: boolean; replies: number };

export type Talk = {
  up: number;
  down: number;
  /** this viewer's vote: 1, -1 or 0 */
  mine: number;
  comments: { id: string; text: string; at: string; mine: boolean; user: string | null; name: string; picture: string | null }[];
};

/** A post of your own that others replied to; `at` is the latest reply. */
export type Answered = { post: string; text: string; at: string };
