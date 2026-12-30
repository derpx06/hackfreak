/** Who is signed in, and everything they do to the server. */
import * as Crypto from "expo-crypto";
import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import * as WebBrowser from "expo-web-browser";
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import type { Answered, Me } from "../../src/shapes.ts";
import { keepWatch, unread } from "./alerts";
import { call, carry, Refused, SITE, words } from "./api";
import { say, sorry } from "@/components/snack";
import { read, write } from "./store";
import { done, undone } from "./touch";

export type { Me };
type State = { ways: { google: boolean; github: boolean }; me: Me | null; inbox: number; answers: Answered[]; blocked: { id: string; name: string }[] };
export type Answer = { said: string; fine: boolean; text?: string };

/** The same request pressed twice goes out once: the second press gets the first one's answer. */
const under = new Map<string, Promise<unknown>>();
const once = <T,>(key: string, run: () => Promise<T>): Promise<T> => {
  const now = (under.get(key) as Promise<T> | undefined) ?? run().finally(() => under.delete(key));
  under.set(key, now);
  return now;
};

const urlSafe = (base64: string) => base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function useProvided() {
  const [state, setState] = useState<State | null>(null);
  const [failed, setFailed] = useState(false);
  // whether this phone holds a sign-in; null until looked up
  const [held, setHeld] = useState<boolean | null>(null);

  const reload = useCallback(async () => {
    try {
      const token = await SecureStore.getItemAsync("session");
      carry(token);
      setHeld(!!token);
      const next = await call<State>("GET", "me");
      const answers = unread(next.answers);
      setState({ ...next, answers });
      // these show in the app now, so they need not ring as well
      if (answers[0]) write("rung-reply", answers[0].at);
      setFailed(false);
      write("inbox", next.inbox);
      // a session that ran out or was ended elsewhere
      if (!next.me) {
        await SecureStore.deleteItemAsync("session");
        setHeld(false);
      }
      await keepWatch(!!next.me);
    } catch (e) {
      console.warn(`account not read: ${(e as Error).message}`);
      setFailed(true);
    }
  }, []);
  useEffect(() => {
    reload();
    const back = AppState.addEventListener("change", (s) => s === "active" && reload());
    return () => back.remove();
  }, [reload]);

  return useMemo(() => {
    const leave = async () => {
      await SecureStore.deleteItemAsync("session");
      carry(null);
      await reload();
    };
    return {
      ...(state ?? { ways: { google: false, github: false }, me: null, inbox: 0, answers: [], blocked: [] }),
      known: state !== null,
      /** Past the front door: signed in, also without a connection, or on a server that has no sign-in. Null while not known. */
      inside: held === null ? null : held || (state !== null && !state.ways.google && !state.ways.github),
      failed,
      reload,
      /** A post was opened, with replies up to `at`: it no longer counts as new. */
      opened: (post: string, at: string) => {
        write("opened-posts", Object.fromEntries([[post, at], ...Object.entries(read<Record<string, string>>("opened-posts", {})).filter(([id]) => id !== post)].slice(0, 100)));
        setState((s) => (s?.answers.some((a) => a.post === post) ? { ...s, answers: unread(s.answers) } : s));
      },
      /** Opens the phone's browser. What comes back lands on the `signed-in` screen. */
      signIn: async (way: "google" | "github") => {
        const secret = urlSafe(btoa(String.fromCharCode(...Crypto.getRandomBytes(32))));
        // kept, because Android may close the app while the browser is in front
        await SecureStore.setItemAsync("signing-in", secret);
        const challenge = urlSafe(await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, secret, { encoding: Crypto.CryptoEncoding.BASE64 }));
        await WebBrowser.openAuthSessionAsync(`${SITE}/auth/login?with=${way}&app=${challenge}`, "hackzy://signed-in").catch(() => sorry("No browser could be opened."));
      },
      finish: async (code: string): Promise<boolean> => {
        const verifier = await SecureStore.getItemAsync("signing-in");
        await SecureStore.deleteItemAsync("signing-in");
        if (!verifier) return false;
        try {
          const { token } = await call<{ token: string }>("POST", "session", { code, verifier });
          await SecureStore.setItemAsync("session", token);
          await reload();
          return true;
        } catch (e) {
          sorry(words(e));
          return false;
        }
      },
      signOut: async () => {
        await call("DELETE", "session").catch(() => {});
        await leave();
      },
      remove: () => once("remove", async () => {
        await call("DELETE", "me");
        await leave();
      }),
      /** Returns what is wrong, or nothing once it is saved. */
      save: async (form: Record<string, unknown>): Promise<string[]> => {
        try {
          const { me } = await call<{ me: Me }>("PUT", "me", form);
          setState((s) => s && { ...s, me });
          return [];
        } catch (e) {
          return e instanceof Refused && e.body.errors ? e.body.errors : [words(e)];
        }
      },
      /** One action. Says what happened, unless it is there to see. */
      act: (form: Record<string, unknown>, quietly = false): Promise<Answer | null> => once(JSON.stringify(form), async () => {
        try {
          const answer = await call<Answer>("POST", "act", form);
          (answer.fine ? done : undone)();
          if (answer.text && (!quietly || !answer.fine)) (answer.fine ? say : sorry)(answer.text);
          if (answer.said === "profile") router.push("/profile");
          return answer;
        } catch (e) {
          if (e instanceof Refused && e.status === 401) {
            await reload();
            router.push("/signin");
          }
          sorry(words(e));
          return null;
        }
      }),
    };
  }, [state, failed, held, reload]);
}

const Account = createContext<ReturnType<typeof useProvided> | null>(null);
export const AccountProvider = ({ children }: { children: ReactNode }) => <Account value={useProvided()}>{children}</Account>;
export const useAccount = () => use(Account)!;
