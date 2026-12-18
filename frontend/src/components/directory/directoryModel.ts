// What the Visualizations directory shows: which pages match the search and
// difficulty filter, how many each topic shows before "Show all", and which
// topic an address like /visualizations#directory-machineLearning-classic opens.

import type { CategoryKey, Visualization } from "../homepage/catalog";

export type Level = Visualization["level"];
export type TopicChoice = "all" | CategoryKey;

/** Cards a topic shows under "All" before "Show all N" (phones show half: see the card's classes). */
export const ALL_CAP = 8;
/** Pages each System Design step shows under "All", and when System Design is chosen. */
export const SD_CAP_ALL = 3;
export const SD_CAP_FULL = 6;
/** Building blocks get theme chips once there are more than this many, in two or more themes. */
export const THEME_AFTER = 6;

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");

/** Every word of the query must appear in the page's title, long title or description. */
export function matches(viz: Visualization, query: string, level: Level | "all"): boolean {
  if (level !== "all" && viz.level !== level) return false;
  const words = norm(query).split(/\s+/).filter(Boolean);
  if (!words.length) return true;
  const text = norm(`${viz.title} ${viz.seoTitle ?? ""} ${viz.description}`);
  return words.every((w) => text.includes(w));
}

/**
 * The topic an address opens, and the element to scroll to. Pages link back
 * here as #directory-<category> or #directory-<category>-<group> (see
 * lib/navigation.ts), so those keep landing on the right topic.
 */
export function parseDirectoryHash(hash: string, categories: readonly CategoryKey[]): { topic: CategoryKey; anchor: string } | null {
  const m = /^#?directory-([A-Za-z]+)(?:-([A-Za-z]+))?$/.exec(hash);
  if (!m) return null;
  const topic = categories.find((c) => c === m[1]);
  return topic ? { topic, anchor: hash.replace(/^#/, "") } : null;
}

/** Themes among some building blocks, in first-seen order; none until there are enough pages to need them. */
export function themesOf(blocks: Visualization[]): string[] {
  if (blocks.length <= THEME_AFTER) return [];
  const themes = [...new Set(blocks.map((b) => b.theme).filter((t): t is string => !!t))];
  return themes.length > 1 ? themes : [];
}
