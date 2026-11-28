// Cluster colours for the DBSCAN & Hierarchical page.

import { C, CLUSTER } from "../colors";

export const clusterColor = (label: number) => (label < 0 ? C.idle : CLUSTER[label % CLUSTER.length]);

/** Colour a hierarchical cut: singletons grey, each group by its first point so colours stay put as the tree grows. */
export function groupColors(labels: readonly number[]): string[] {
  const first = new Map<number, number>();
  const size = new Map<number, number>();
  labels.forEach((l, i) => {
    if (!first.has(l)) first.set(l, i);
    size.set(l, (size.get(l) ?? 0) + 1);
  });
  const rank = new Map<number, number>();
  [...first.entries()]
    .filter(([l]) => size.get(l)! > 1)
    .sort((a, b) => a[1] - b[1])
    .forEach(([l], r) => rank.set(l, r));
  return labels.map((l) => (rank.has(l) ? CLUSTER[rank.get(l)! % CLUSTER.length] : C.idle));
}
