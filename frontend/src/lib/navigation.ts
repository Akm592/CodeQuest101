// Where a visualizer's Back button should go.
//
// Back means back: when the user arrived from inside the site, it is the same
// as the browser's (or mouse's) back button, so it returns to wherever they
// came from (the home grid, the directory, or another page that linked here),
// at the scroll position they left. Pushing a fresh "/" entry instead lost
// that and made the browser's back button bounce into the visualizer again.
//
// When there is nothing of ours to go back to (a new tab, a shared link), it
// goes to the page's own group (or category) in the directory, replacing the entry so
// the browser's back button doesn't return to the page just left.

import type { CategoryKey, VisualizationKey } from "../components/homepage/catalog";

/** React Router's BrowserRouter numbers its history entries; 0 is the first page this tab loaded. */
export const canGoBack = () => {
  const idx = (window.history.state as { idx?: number } | null)?.idx;
  return typeof idx === "number" && idx > 0;
};

/** The directory section for a page: its group's heading when it has one, else its category's. */
export function directoryFor(key: VisualizationKey, lists: Record<CategoryKey, { key: string; group?: string }[]>): string {
  for (const category of Object.keys(lists) as CategoryKey[]) {
    const viz = lists[category].find((v) => v.key === key);
    if (viz) return `/visualizations#directory-${category}${viz.group ? `-${viz.group}` : ""}`;
  }
  return "/visualizations";
}
