/** The signed-in person's own profile. */
import type { APIRoute } from "astro";
import { authConfig, hasGoogle } from "../../../../../src/auth.ts";
import { answers } from "../../../../../src/community.ts";
import { inboxCount } from "../../../../../src/people.ts";
import { database } from "../../../../../src/store.ts";
import { blocks, deleteAccount, saveProfile, users, type User } from "../../../../../src/teams.ts";
import { body, mine as shape, NOBODY, own } from "../../../lib/api.ts";

const mine = (u: User) => shape(u, hasGoogle(u));

export const GET: APIRoute = async ({ locals }) => {
  const auth = authConfig();
  const user = locals.user;
  const ways = { google: !!auth?.google, github: !!auth?.github };
  if (!user) return own({ ways, me: null, inbox: 0, answers: [], blocked: [] });
  const db = await database();
  const ids = (await blocks(db).find({ by: user._id }).toArray()).map((b) => b.user);
  const blocked = ids.length ? await users(db).find({ _id: { $in: ids } }, { projection: { name: 1, adultAt: 1 } }).toArray() : [];
  const [inbox, answered] = await Promise.all([inboxCount(db, user), answers(db, user)]);
  return own({ ways, me: mine(user), inbox, answers: answered, blocked: blocked.map((u) => ({ id: u._id, name: user.adultAt && u.adultAt ? u.name : "A student" })) });
};

export const PUT: APIRoute = async ({ request, locals }) => {
  if (!locals.user) return NOBODY();
  const sent = await body(request);
  if (!sent) return own({ errors: ["Check the form."] }, 400);
  const db = await database();
  const errors = await saveProfile(db, locals.user._id, sent);
  return errors.length ? own({ errors }, 422) : own({ me: mine((await users(db).findOne({ _id: locals.user._id }))!) });
};

export const DELETE: APIRoute = async ({ locals }) => {
  if (!locals.user) return NOBODY();
  await deleteAccount(await database(), locals.user._id);
  return own({});
};
