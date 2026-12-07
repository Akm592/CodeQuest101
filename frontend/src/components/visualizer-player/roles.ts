// Colours and names for highlight roles, shared by the renderers and the key.

import type { Highlight, HighlightRole } from "../../lib/scene/types";

export const spring = { type: "spring", stiffness: 420, damping: 34 } as const;

// When a step marks one element with several roles, the strongest wins.
export const PRIORITY: HighlightRole[] = ["found", "swap", "compare", "current", "window", "visited"];

export const ROLE_CLASSES: Record<HighlightRole | "none", string> = {
  found: "border-viz-found bg-viz-found/25",
  swap: "border-viz-swap bg-viz-swap/25",
  compare: "border-viz-compare bg-viz-compare/20",
  current: "border-viz-current bg-viz-current/20",
  window: "border-viz-pointer/70 bg-viz-pointer/15",
  visited: "border-viz-visited/60 bg-viz-visited/10",
  none: "border-ink/10 bg-ink/[0.04]",
};

export const ROLE_LABELS: Record<HighlightRole, string> = {
  current: "Current",
  compare: "Compared",
  swap: "Swapped / removed",
  found: "Found / answer",
  visited: "Done",
  window: "In range",
};

/** The same roles for SVG shapes (graph and tree nodes and edges). */
export const ROLE_SVG: Record<HighlightRole | "none", { node: string; edge: string; arrow: string }> = {
  found: { node: "fill-viz-found/25 stroke-viz-found", edge: "stroke-viz-found", arrow: "fill-viz-found" },
  swap: { node: "fill-viz-swap/25 stroke-viz-swap", edge: "stroke-viz-swap", arrow: "fill-viz-swap" },
  compare: { node: "fill-viz-compare/20 stroke-viz-compare", edge: "stroke-viz-compare", arrow: "fill-viz-compare" },
  current: { node: "fill-viz-current/20 stroke-viz-current", edge: "stroke-viz-current", arrow: "fill-viz-current" },
  window: { node: "fill-viz-pointer/15 stroke-viz-pointer/70", edge: "stroke-viz-pointer/70", arrow: "fill-viz-pointer/70" },
  visited: { node: "fill-viz-visited/10 stroke-viz-visited/60", edge: "stroke-viz-visited/60", arrow: "fill-viz-visited/60" },
  none: { node: "fill-transparent stroke-ink/30", edge: "stroke-ink/25", arrow: "fill-ink/30" },
};

/** The strongest role a step gives `target`, if any. */
export function roleOf(highlights: Highlight[], target: string): HighlightRole | null {
  const roles = highlights.filter((h) => h.target === target).map((h) => h.role);
  return PRIORITY.find((r) => roles.includes(r)) ?? null;
}

/** A highlight's optional little tag for `target`. */
export function tagOf(highlights: Highlight[], target: string): string | undefined {
  return highlights.find((h) => h.target === target && h.label)?.label;
}
