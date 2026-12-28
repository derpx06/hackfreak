/**
 * The designs on trial, switchable while developing (`?design=aura`). Visitors of the built site always get
 * the first one. When one is chosen, delete the rest with this file.
 */
import comic from "../styles/site.css?url";
import core from "../styles/core.css?url";
import aura from "../styles/theme-aura.css?url";
import midnight from "../styles/theme-midnight.css?url";
import bento from "../styles/theme-bento.css?url";
import board from "../styles/theme-board.css?url";

export interface Design {
  label: string;
  css: string[];
  headline: [string, string];
  color: string;
  /** the deadline radar and city map */
  charts: boolean;
  /** filters stay behind a button on wide screens too */
  sheet?: boolean;
  /** each stretch of deadlines is one row to swipe through */
  rails?: boolean;
}

export const DESIGNS: Record<string, Design> = {
  aura: { label: "Aura", css: [core, aura], headline: ["Find your next", "hackathon."], color: "#fbfaff", charts: false, sheet: true },
  midnight: { label: "Midnight", css: [core, midnight], headline: ["Nights worth", "staying up for."], color: "#09090c", charts: false, sheet: true, rails: true },
  bento: { label: "Bento", css: [core, bento], headline: ["Your weekend,", "sorted."], color: "#eef0f6", charts: true },
  board: { label: "Departures", css: [core, board], headline: ["Now departing:", "your next build."], color: "#101113", charts: true },
  comic: { label: "Comic", css: [comic], headline: ["Stay up.", "Ship weird."], color: "#0d0824", charts: true },
};

export const designOf = (name: string | undefined) => (name && Object.hasOwn(DESIGNS, name) ? name : "comic");
