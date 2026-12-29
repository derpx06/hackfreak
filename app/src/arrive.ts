/** Where somebody lands who has just signed in: the hackathons. A profile is asked for only when they look for a team. */
import { router } from "expo-router";
import type { Me } from "../../src/shapes.ts";

export const arrive = (me: Me | null) => router.replace(me ? "/" : "/signin");
