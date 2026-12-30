/** One list of events for the whole app, with the filters applied to it and the saved ones. */
import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { readQuery, type Applied, type Query } from "@web/view.ts";
import type { Hackathon, SourceConfig } from "../../src/schema.ts";
import { ringFor } from "./alerts";
import { get } from "./api";
import { say } from "@/components/snack";
import { done, undone } from "@/touch";
import { allowed, syncReminders } from "./reminders";
import { read, write } from "./store";

type List = { updatedAt: string | null; platforms: SourceConfig; events: Hackathon[] };

export const cleared = (): Query => readQuery(new URLSearchParams());

function useProvided() {
  const [list, setList] = useState<List | null>(() => read<List | null>("list", null));
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState<Query>(cleared);
  const [saved, setSaved] = useState<string[]>(() => read<string[]>("saved", []));
  const [rows, setRows] = useState<boolean>(() => read("rows", false));
  const busy = useRef(false);
  // whether this phone will ring, and a nudge to set the reminders again once it says yes
  const [canRemind, setCanRemind] = useState(true);
  const [asked, setAsked] = useState(0);
  const [reminding, setReminding] = useState<boolean>(() => read("ring-closing", true));

  const refresh = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    try {
      const next = await get<List>("events");
      // an empty answer never replaces a list that has events
      if (next.events.length) {
        setList(next);
        write("list", next);
        ringFor(next).catch((e) => console.warn(`alerts not checked: ${e.message}`));
      }
      setFailed(false);
    } catch (e) {
      console.warn(`list not refreshed: ${(e as Error).message}`);
      setFailed(true);
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    const back = AppState.addEventListener("change", (state) => state === "active" && refresh());
    return () => back.remove();
  }, [refresh]);

  useEffect(() => {
    if (list) syncReminders(reminding ? saved : [], list.events).then(setCanRemind, (e) => console.warn(`reminders not set: ${e.message}`));
  }, [saved, list, asked, reminding]);

  const toggleSaved = useCallback((id: string) => {
    const before = read<string[]>("saved", []);
    const adding = !before.includes(id);
    const keep = (next: string[]) => {
      write("saved", next);
      setSaved(next);
    };
    keep(adding ? [...before, id].slice(-200) : before.filter((x) => x !== id));
    (adding ? done : undone)();
    say(adding ? "Saved to your list" : "Removed from your list", () => keep(before));
    // saved at once; asked about reminders at the moment they mean something
    if (adding && read("ring-closing", true)) allowed(true).then(() => setAsked((n) => n + 1), () => {});
  }, []);

  return useMemo(
    () => ({
      events: list?.events ?? [],
      platforms: list?.platforms ?? {},
      updatedAt: list?.updatedAt ?? null,
      ready: list !== null,
      loading,
      failed,
      refresh,
      query,
      change: (patch: Partial<Query>) => {
        setQuery((q) => ({ ...q, ...patch }));
      },
      clear: () => {
        setQuery(cleared());
      },
      // take one applied filter off and leave the rest
      remove: ({ key, value }: Applied) => {
        setQuery((q) => {
          if (key === "near") return { ...q, near: "", within: 100, sort: q.sort === "near" ? "deadline" : q.sort };
          const now = q[key as keyof Query];
          return { ...q, [key]: Array.isArray(now) ? now.filter((v) => v !== value) : cleared()[key as keyof Query] };
        });
      },
      canRemind: canRemind && reminding,
      reminding,
      remind: (on: boolean) => {
        write("ring-closing", on);
        setReminding(on);
        setAsked((n) => n + 1);
      },
      saved,
      toggleSaved,
      forget: (ids: string[]) => {
        const next = saved.filter((id) => !ids.includes(id));
        write("saved", next);
        setSaved(next);
      },
      rows,
      showRows: (value: boolean) => {
        setRows(value);
        write("rows", value);
      },
    }),
    [list, loading, failed, refresh, query, saved, toggleSaved, rows, canRemind, reminding],
  );
}

/** Votes and comments for the cards. Apart from the rest, so that a vote does not redraw every list. */
type Tally = Record<string, { score: number; comments: number }>;
const Said = createContext<{ tally: Tally; count: () => void }>({ tally: {}, count: () => {} });
export const useTally = () => use(Said);
function SaidProvider({ children }: { children: ReactNode }) {
  const [tally, set] = useState<Tally>({});
  const count = useCallback(() => void get<Tally>("talk").then(set, (e) => console.warn(`votes not read: ${e.message}`)), []);
  useEffect(() => {
    count();
    const back = AppState.addEventListener("change", (state) => state === "active" && count());
    return () => back.remove();
  }, [count]);
  return <Said value={useMemo(() => ({ tally, count }), [tally, count])}>{children}</Said>;
}

const Data = createContext<ReturnType<typeof useProvided> | null>(null);
export const DataProvider = ({ children }: { children: ReactNode }) => <Data value={useProvided()}><SaidProvider>{children}</SaidProvider></Data>;
export const useData = () => use(Data)!;
