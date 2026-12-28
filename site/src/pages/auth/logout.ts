import type { APIRoute } from "astro";
import { authConfig, signOut } from "../../../../src/auth.ts";
import { database } from "../../../../src/store.ts";

export const POST: APIRoute = async ({ cookies, redirect }) => {
  if (!authConfig()) return new Response(null, { status: 404 });
  const token = cookies.get("session")?.value;
  if (token) await signOut(await database(), token);
  cookies.delete("session", { path: "/" });
  return redirect("/", 303);
};
