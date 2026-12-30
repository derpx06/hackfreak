/** Where somebody lands who has just signed in: the hackathons. A profile is asked for only when they look for a team. */
import { router } from "expo-router";
import type { Me } from "../../src/shapes.ts";

export const arrive = (me: Me | null) => {
  // nothing of the front door stays behind the app: Back would open it, and it would send people here again on every return
  if (router.canDismiss()) router.dismissAll();
  router.replace(me ? "/" : "/signin");
};
