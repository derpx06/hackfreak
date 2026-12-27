import { z } from "zod";

const text = z.string().trim().min(1).max(300).nullable();
const url = z.url({ protocol: /^https?$/ });
const when = z.iso.datetime().nullable();
const count = z.int().positive().nullable();

const facts = {
  title: z.string().trim().min(1).max(200),
  organiser: text,
  poster: z.url({ protocol: /^https?$/ }).nullable(),
  mode: z.enum(["online", "in-person", "hybrid"]).nullable(),
  venue: text, // the place as the platform words it
  city: text,
  state: text,
  country: text,
  lat: z.number().min(-90).max(90).nullable().default(null),
  lng: z.number().min(-180).max(180).nullable().default(null),
  startsAt: when,
  endsAt: when,
  registrationDeadline: when,
  isFree: z.boolean().nullable(),
  teamMin: count,
  teamMax: count,
  prize: text,
  audience: text,
};

/** One event as one platform lists it. `rev` lets a source skip refetching unchanged details. */
export const Listing = z.object({ ...facts, source: z.string(), url, rev: text });
export type Listing = z.infer<typeof Listing>;

export const Hackathon = z.object({
  ...facts,
  id: z.string().min(1),
  description: z.string(),
  links: z.array(z.object({ source: z.string(), url })).min(1),
  firstSeenAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
});
export type Hackathon = z.infer<typeof Hackathon>;

export const SourceStatus = z.object({
  status: z.enum(["ok", "held", "failed", "disabled"]),
  fetched: z.int(),
  kept: z.int(),
  bad: z.int(),
  error: z.string().nullable(),
  failures: z.int(),
  lowRuns: z.int(),
  lastOk: z.iso.datetime().nullable(),
});
export type SourceStatus = z.infer<typeof SourceStatus>;

export const Status = z.object({ updatedAt: z.iso.datetime(), sources: z.record(z.string(), SourceStatus) });
export type Status = z.infer<typeof Status>;

export type SourceConfig = Record<string, { enabled: boolean; name: string }>;
