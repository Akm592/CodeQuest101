// Where to draw a neural network: layers as columns, neurons stacked in each.
//
// Layers are the nodes without a parent; neurons name their layer as parent.
// Positions are fixed over the whole scene, so a forward pass lights neurons
// up in place, layer by layer, without anything moving.

import type { GraphNode, StructureState } from "./types";

export const MAX_LAYERS = 6;
export const MAX_NEURONS = 8;
export const NEURON_R = 20;

const MARGIN = 20;
const COL_GAP = 160;
const ROW_GAP = 66;
const HEADER = 40; // layer names above the columns
const LABEL_ROOM = 16; // a neuron's name under it

export interface NetworkLayout {
  layers: string[];
  /** Neurons of each layer, top to bottom. */
  neurons: Map<string, string[]>;
  pos: Map<string, { x: number; y: number }>;
  /** Centre x of each layer's column. */
  columnX: Map<string, number>;
  width: number;
  height: number;
}

export function networkLayout(states: (StructureState | undefined)[]): NetworkLayout {
  const layers: string[] = [];
  const neurons = new Map<string, string[]>();
  const all: GraphNode[] = states.flatMap((s) => s?.nodes ?? []);
  for (const n of all) {
    if (n.parent === undefined && !neurons.has(n.id) && layers.length < MAX_LAYERS) {
      layers.push(n.id);
      neurons.set(n.id, []);
    }
  }
  const placed = new Set<string>();
  for (const n of all) {
    if (n.parent === undefined || placed.has(n.id)) continue;
    const column = neurons.get(n.parent);
    if (!column || column.length >= MAX_NEURONS) continue;
    column.push(n.id);
    placed.add(n.id);
  }
  const tallest = Math.max(1, ...[...neurons.values()].map((c) => c.length));
  const labelled = all.some((n) => n.parent !== undefined && n.label);
  const pos = new Map<string, { x: number; y: number }>();
  const columnX = new Map<string, number>();
  // Wide enough for the longest layer name over the first and last columns.
  const nameRoom = Math.max(NEURON_R, ...all.filter((n) => n.parent === undefined).map((n) => ((n.label ?? n.id).length * 7.5) / 2));
  layers.forEach((layer, c) => {
    const x = MARGIN + nameRoom + c * COL_GAP;
    columnX.set(layer, x);
    const column = neurons.get(layer)!;
    const offset = ((tallest - column.length) * ROW_GAP) / 2;
    column.forEach((id, i) => pos.set(id, { x, y: HEADER + NEURON_R + offset + i * ROW_GAP }));
  });
  const right = MARGIN + nameRoom + (layers.length - 1) * COL_GAP + nameRoom + MARGIN;
  const height = HEADER + 2 * NEURON_R + (tallest - 1) * ROW_GAP + (labelled ? LABEL_ROOM : 0) + MARGIN;
  return { layers, neurons, pos, columnX, width: right, height };
}

/** Stroke width for a connection: thicker for larger |weight|, relative to the largest in the scene. */
export function weightWidth(weight: string | undefined, largest: number): number {
  const w = Math.abs(Number(weight));
  if (!Number.isFinite(w) || largest <= 0) return 1.25;
  return 0.75 + 3.25 * Math.min(1, w / largest);
}

/** The largest |weight| in any step, so widths don't change scale as weights are learned. */
export function largestWeight(states: (StructureState | undefined)[]): number {
  let largest = 0;
  for (const s of states) for (const e of s?.edges ?? []) {
    const w = Math.abs(Number(e.weight));
    if (Number.isFinite(w)) largest = Math.max(largest, w);
  }
  return largest;
}
