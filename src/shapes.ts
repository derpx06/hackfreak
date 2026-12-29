/** People as they are kept, and as the app is told about them. No imports: the app reads this file too. */
export const ROLES = ["Frontend", "Backend", "ML/AI", "Design", "Mobile", "Product/Pitch", "Hardware"] as const;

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
  skills: string[];
  contact: string | null;
  adultAt: string | null; // when they confirmed being 18 or older
  google?: string; // Google's id, once linked or signed in with
  github?: GitHub;
  roles?: string[];
  about?: string | null;
  linkedin?: string | null;
  open?: boolean; // looking for a team, for any hackathon
  lookingFor?: string[]; // and for these ones
  updatedAt?: string;
  banned?: boolean;
  used?: { day: string; n: number };
  sent?: { day: string; n: number };
  said?: { day: string; n: number };
};

/** A person as they appear in a list. */
export const brief = (u: User) => ({ id: u._id, name: u.name, picture: u.picture ?? u.github?.avatar ?? null, college: u.college, city: u.city, roles: u.roles ?? [], skills: u.skills.length ? u.skills : (u.github?.languages ?? []), has: { github: !!u.github, linkedin: !!u.linkedin } });
export type Brief = ReturnType<typeof brief>;

/** Your own profile, all of it. */
export const mine = (u: User, google: boolean) => ({
  id: u._id, name: u.name, picture: u.picture ?? u.github?.avatar ?? null, ready: !!u.adultAt, college: u.college, city: u.city, about: u.about ?? null,
  skills: u.skills, roles: u.roles ?? [], linkedin: u.linkedin ?? null, contact: u.contact, open: !!u.open, lookingFor: u.lookingFor ?? [], github: u.github ?? null, google,
});
export type Me = ReturnType<typeof mine>;

export type Talk = {
  up: number;
  down: number;
  /** this viewer's vote: 1, -1 or 0 */
  mine: number;
  comments: { id: string; text: string; at: string; mine: boolean; user: string | null; name: string; picture: string | null }[];
};
