/** People as they are kept, and as the app is told about them. No imports: the app reads this file too. */
export const ROLES = ["Frontend", "Backend", "ML/AI", "Design", "Mobile", "Product/Pitch", "Hardware"] as const;

// what tells you whether somebody fits your team; every one of them is optional
export const YEARS = ["1st year", "2nd year", "3rd year", "4th year", "Postgraduate", "Graduated"] as const;
export const HACKS = ["My first one", "1 to 3", "4 to 9", "10 or more"] as const;
export const GOALS = ["To win", "To learn", "To build something real", "To meet people"] as const;
export const TIMES = ["A few evenings", "Weekends", "All in"] as const;
export const MAX_ACHIEVEMENTS = 5;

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
  _id: string; // Google's id for the account, or "gh-..." for one that started on GitHub
  name: string;
  picture: string | null;
  college: string | null;
  city: string | null;
  at?: [number, number] | null; // the middle of that city, never where they are themselves
  skills: string[];
  contact: string | null;
  adultAt: string | null; // when they confirmed being 18 or older
  google?: string; // Google's id, once linked or signed in with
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

/** Your own profile, all of it. */
export const mine = (u: User, google: boolean) => ({
  id: u._id, name: u.name, picture: u.picture ?? u.github?.avatar ?? null, ready: !!u.adultAt, college: u.college, city: u.city, about: u.about ?? null,
  skills: u.skills, roles: u.roles ?? [], linkedin: u.linkedin ?? null, site: u.site ?? null, year: u.year ?? null, hacks: u.hacks ?? null, goal: u.goal ?? null, time: u.time ?? null, achievements: u.achievements ?? [], contact: u.contact, open: !!u.open, lookingFor: u.lookingFor ?? [], github: u.github ?? null, google,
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
export function lacks(u: Pick<User, "skills" | "college"> & Partial<Pick<User, "roles" | "about" | "linkedin" | "site" | "github" | "year" | "hacks" | "goal" | "achievements">> | Me): string[] {
  const has: [unknown, string][] = [
    [u.roles?.length, "what you do on a team"],
    [u.skills.length, "your skills"],
    [u.about, "a few words about you"],
    [u.linkedin, "your LinkedIn"],
    [u.github || u.site, "your GitHub or portfolio"],
    [u.hacks, "how many hackathons you have done"],
    [u.goal, "what you want from one"],
    [u.achievements?.length, "something you are proud of"],
    [u.college, "your college"],
    [u.year, "your year"],
  ];
  return has.filter(([there]) => !there).map(([, name]) => name);
}
export const PROFILE_PARTS = 10;

/** Kilometres between two points. */
export function km([lat1, lng1]: readonly [number, number], [lat2, lng2]: readonly [number, number]): number {
  const rad = Math.PI / 180;
  const a = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 12_742 * Math.asin(Math.sqrt(a));
}

export type Talk = {
  up: number;
  down: number;
  /** this viewer's vote: 1, -1 or 0 */
  mine: number;
  comments: { id: string; text: string; at: string; mine: boolean; user: string | null; name: string; picture: string | null }[];
};
