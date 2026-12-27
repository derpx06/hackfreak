/**
 * City name to coordinates, from GeoNames (cities with 1000+ people, via all-the-cities).
 * Used only for "near me". A platform's own coordinates always come first.
 */
// @ts-expect-error: the package ships no types
import allCities from "all-the-cities";
import type { Cities } from "./normalise.ts";

type Row = { name: string; altName?: string; country: string; population: number; loc: { coordinates: [number, number] } };

const key = (s: string) => s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[^a-z0-9]+/g, " ").trim();

let index: Map<string, Row[]> | null = null;
function lookup(name: string): Row[] {
  if (!index) {
    index = new Map();
    const names = new Intl.DisplayNames(["en"], { type: "region" });
    for (const row of allCities as Row[]) {
      // only codes that are in use, so a retired "UK" or "DD" cannot take the place of GB or DE
      const country = names.of(row.country);
      if (country) codes.set(key(country), row.country);
      const k = key(row.name);
      const list = index.get(k);
      if (list) list.push(row);
      else index.set(k, [row]);
    }
  }
  return index.get(key(name)) ?? [];
}

const codes = new Map<string, string>(); // country name to code, filled with the city index

/** [latitude, longitude] of the city, or null. An unknown country means India first, then the biggest match. */
// places the dataset lacks; a region gets its capital's point
const EXTRA: Record<string, [number, number]> = { goa: [15.491, 73.828], dharwad: [15.459, 75.008], kharghar: [19.047, 73.07], kurukshetra: [29.969, 76.878], surathkal: [13.006, 74.794] };

export function locate(city: string | null, country: string | null, cities: Cities): [number, number] | null {
  if (!city) return null;
  const extra = EXTRA[key(city)];
  if (extra && (!country || country === "India")) return extra;
  const spellings = [city, ...Object.entries(cities).filter(([, clean]) => clean === city).map(([alias]) => alias)];
  const found = spellings.flatMap(lookup);
  const code = country ? codes.get(key(country)) : null;
  if (country && !code) return null;
  const matches = found.filter((r) => !code || r.country === code);
  matches.sort((a, b) => Number(b.country === (code ?? "IN")) - Number(a.country === (code ?? "IN")) || b.population - a.population);
  const hit = matches[0];
  return hit ? [round(hit.loc.coordinates[1]), round(hit.loc.coordinates[0])] : null;
}

export const round = (n: number) => Math.round(n * 1000) / 1000;
