// Where to draw graph and tree nodes.
//
// The model only says which nodes exist and how they connect; positions are
// computed here, because models are poor at layout and a node that jumps
// between steps reads as a different node. So:
//
// * a graph is laid out ONCE, over every node and edge that appears in any
//   step, and keeps those positions for the whole scene;
// * a tree is laid out per step (inserting a node reshapes it), and the
//   renderer animates each node from its old position to its new one.
//
// Everything is deterministic: the same scene always looks the same.

import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from "d3";
import type { SimulationLinkDatum, SimulationNodeDatum } from "d3";

import type { GraphEdge, GraphLayout, GraphNode, StructureState } from "./types";

export interface Point {
  x: number;
  y: number;
}

export interface Layout {
  positions: Map<string, Point>;
  width: number;
  height: number;
}

export const NODE_RADIUS = 20;
const PAD = NODE_RADIUS + 22; // room for badges and pointer tags

// ---------------------------------------------------------------------------
// Graphs
// ---------------------------------------------------------------------------

/** Every node and edge that appears in any step, in order of first appearance. */
export function unionOf(states: (StructureState | undefined)[]): { nodes: GraphNode[]; edges: GraphEdge[] } {
  const nodes = new Map<string, GraphNode>();
  const edges = new Map<string, GraphEdge>();
  for (const state of states) {
    for (const node of state?.nodes ?? []) if (!nodes.has(node.id)) nodes.set(node.id, node);
    for (const edge of state?.edges ?? []) {
      const key = `${edge.source}->${edge.target}`;
      if (!edges.has(key)) edges.set(key, edge);
    }
  }
  return { nodes: [...nodes.values()], edges: [...edges.values()] };
}

function isAcyclic(ids: string[], edges: GraphEdge[]): boolean {
  return ranks(ids, edges) !== null;
}

/** Longest-path rank of each node from the sources, or null if there is a cycle. */
function ranks(ids: string[], edges: GraphEdge[]): Map<string, number> | null {
  const indegree = new Map(ids.map((id) => [id, 0]));
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of edges) {
    if (e.source === e.target) return null;
    out.get(e.source)?.push(e.target);
    indegree.set(e.target, (indegree.get(e.target) ?? 0) + 1);
  }
  const rank = new Map(ids.map((id) => [id, 0]));
  const queue = ids.filter((id) => indegree.get(id) === 0);
  let seen = 0;
  while (queue.length) {
    const id = queue.shift()!;
    seen++;
    for (const next of out.get(id) ?? []) {
      rank.set(next, Math.max(rank.get(next)!, rank.get(id)! + 1));
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next) === 0) queue.push(next);
    }
  }
  return seen === ids.length ? rank : null;
}

function layered(ids: string[], edges: GraphEdge[]): Map<string, Point> {
  const rank = ranks(ids, edges) ?? new Map(ids.map((id, i) => [id, i]));
  const layers: string[][] = [];
  for (const id of ids) (layers[rank.get(id)!] ??= []).push(id);
  // Two barycentre passes: order each layer by the mean position of its parents.
  const preds = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of edges) preds.get(e.target)?.push(e.source);
  for (let pass = 0; pass < 2; pass++) {
    for (let l = 1; l < layers.length; l++) {
      const index = new Map((layers[l - 1] ?? []).map((id, i) => [id, i]));
      const centre = (id: string) => {
        const ps = preds.get(id)!.filter((p) => index.has(p));
        return ps.length ? ps.reduce((a, p) => a + index.get(p)!, 0) / ps.length : Infinity;
      };
      layers[l] = [...(layers[l] ?? [])].sort((a, b) => centre(a) - centre(b));
    }
  }
  const widest = Math.max(...layers.map((l) => l?.length ?? 0));
  const positions = new Map<string, Point>();
  layers.forEach((layer, r) =>
    (layer ?? []).forEach((id, i) => positions.set(id, { x: (i - (layer.length - 1) / 2 + widest / 2) * 110, y: r * 100 })),
  );
  return positions;
}

function circle(ids: string[]): Map<string, Point> {
  const r = Math.max(90, ids.length * 22);
  return new Map(
    ids.map((id, i) => {
      const a = -Math.PI / 2 + (2 * Math.PI * i) / ids.length;
      return [id, { x: r * Math.cos(a), y: r * Math.sin(a) }];
    }),
  );
}

type SimNode = SimulationNodeDatum & { id: string };

/** A small deterministic PRNG, so "random" starting orders are the same every time. */
function mulberry32(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function simulate(ids: string[], edges: GraphEdge[], order: string[]): Map<string, Point> {
  const start = circle(order);
  const nodes: SimNode[] = ids.map((id) => ({ id, ...start.get(id)! }));
  const links: SimulationLinkDatum<SimNode>[] = edges
    .filter((e) => e.source !== e.target)
    .map((e) => ({ source: e.source, target: e.target }));
  const sim = forceSimulation(nodes)
    .force("link", forceLink<SimNode, SimulationLinkDatum<SimNode>>(links).id((d) => d.id).distance(110).strength(0.7))
    .force("charge", forceManyBody().strength(-520))
    .force("x", forceX(0).strength(0.06))
    .force("y", forceY(0).strength(0.09))
    .force("collide", forceCollide(NODE_RADIUS * 2.2))
    .stop();
  for (let i = 0; i < 300; i++) sim.tick();
  return new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
}

function segmentsCross(a: Point, b: Point, c: Point, d: Point): boolean {
  const cross = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const d1 = cross(c, d, a);
  const d2 = cross(c, d, b);
  const d3 = cross(a, b, c);
  const d4 = cross(a, b, d);
  return d1 * d2 < 0 && d3 * d4 < 0;
}

/** How tangled a layout looks: edge crossings first, then uneven edge lengths. */
export function tangle(positions: Map<string, Point>, edges: GraphEdge[]): number {
  const segs = edges
    .filter((e) => e.source !== e.target)
    .map((e) => [e.source, e.target, positions.get(e.source)!, positions.get(e.target)!] as const);
  let crossings = 0;
  for (let i = 0; i < segs.length; i++)
    for (let j = i + 1; j < segs.length; j++) {
      const [a, b, p, q] = segs[i];
      const [c, d, r, t] = segs[j];
      if (a === c || a === d || b === c || b === d) continue; // edges sharing a node can't cross
      if (segmentsCross(p, q, r, t)) crossings++;
    }
  const lengths = segs.map(([, , p, q]) => Math.hypot(p.x - q.x, p.y - q.y));
  const mean = lengths.reduce((a, l) => a + l, 0) / (lengths.length || 1);
  const spread = lengths.reduce((a, l) => a + Math.abs(l - mean), 0) / (lengths.length || 1) / (mean || 1);
  return crossings + spread * 0.5;
}

/**
 * A force layout, started from several node orders (the given one, then
 * seeded shuffles), keeping the least tangled. A single start can lock two
 * edges into a crossing the simulation never undoes.
 */
function force(ids: string[], edges: GraphEdge[]): Map<string, Point> {
  const random = mulberry32(ids.length * 7919 + edges.length);
  const tries = ids.length <= 12 ? 12 : 4;
  let best: Map<string, Point> | null = null;
  let bestScore = Infinity;
  for (let t = 0; t < tries; t++) {
    const order = [...ids];
    if (t > 0)
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    const positions = simulate(ids, edges, order);
    const score = tangle(positions, edges);
    if (score < bestScore - 1e-9) {
      best = positions;
      bestScore = score;
    }
    if (bestScore < 0.05) break; // no crossings, even lengths: good enough
  }
  return best!;
}

/** Scale and shift positions into a box with padding; never enlarge more than `maxScale`. */
function fit(raw: Map<string, Point>, maxWidth: number, maxHeight: number, maxScale: number): Layout {
  const points = [...raw.values()];
  if (points.length === 0) return { positions: raw, width: 2 * PAD, height: 2 * PAD };
  const minX = Math.min(...points.map((p) => p.x));
  const maxX = Math.max(...points.map((p) => p.x));
  const minY = Math.min(...points.map((p) => p.y));
  const maxY = Math.max(...points.map((p) => p.y));
  const spanX = maxX - minX;
  const spanY = maxY - minY;
  const scale = Math.min(
    maxScale,
    spanX > 0 ? (maxWidth - 2 * PAD) / spanX : maxScale,
    spanY > 0 ? (maxHeight - 2 * PAD) / spanY : maxScale,
  );
  const positions = new Map<string, Point>();
  for (const [id, p] of raw) positions.set(id, { x: PAD + (p.x - minX) * scale, y: PAD + (p.y - minY) * scale });
  return { positions, width: spanX * scale + 2 * PAD, height: spanY * scale + 2 * PAD };
}

/** Positions for a graph structure, fixed across every step of the scene. */
export function graphLayout(
  states: (StructureState | undefined)[],
  options: { layout?: GraphLayout; directed?: boolean } = {},
): Layout {
  const { nodes, edges } = unionOf(states);
  const ids = nodes.map((n) => n.id);
  const hasCoords = nodes.length > 0 && nodes.every((n) => n.x !== undefined && n.y !== undefined);
  const layout = options.layout ?? "auto";

  if ((layout === "coords" || layout === "auto") && hasCoords) {
    // Cities on a map: keep their real proportions, at any input scale.
    return fit(new Map(nodes.map((n) => [n.id, { x: n.x!, y: n.y! }])), 640, 420, Infinity);
  }
  if (layout === "circle") return fit(circle(ids), 640, 420, 1.4);
  if (layout === "layered" || (layout === "auto" && options.directed && ids.length > 2 && isAcyclic(ids, edges))) {
    return fit(layered(ids, edges), 680, 440, 1.2);
  }
  return fit(force(ids, edges), 640, 420, 1.8);
}

// ---------------------------------------------------------------------------
// Trees
// ---------------------------------------------------------------------------

const TREE_GAP = 14; // between neighbouring nodes
const TREE_DY = 72;
const TREE_PAD = 22; // around the drawing, for badges and pointer tags

/** How wide a node is drawn: a circle for short labels, a pill for longer ones (as renderers-graph draws them). */
export function nodeWidth(text: string): number {
  return text.length <= 3 ? NODE_RADIUS * 2 : Math.min(140, text.length * 8 + 18);
}

/**
 * Tidy positions for one step's tree (or forest). Binary trees (any node with
 * a `side`) are placed in order, so a left child is always left of its parent
 * and a lone right child sits to the right; other trees centre each parent
 * over its children. Spacing follows each node's drawn width, so long labels
 * ("[2, 5] (pruned)") never overlap.
 */
export function treeLayout(nodes: GraphNode[]): Layout {
  const known = new Set(nodes.map((n) => n.id));
  const children = new Map<string, GraphNode[]>(nodes.map((n) => [n.id, []]));
  const roots: GraphNode[] = [];
  for (const node of nodes) {
    if (node.parent !== undefined && known.has(node.parent) && node.parent !== node.id) children.get(node.parent)!.push(node);
    else roots.push(node);
  }
  const binary = nodes.some((n) => n.side !== undefined);
  const width = (n: GraphNode) => nodeWidth(n.label ?? n.id);
  const raw = new Map<string, Point>();
  const visiting = new Set<string>();
  let cursor = 0; // the left edge of the next free slot

  const slot = (node: GraphNode): number => {
    const x = cursor + width(node) / 2;
    cursor += width(node) + TREE_GAP;
    return x;
  };

  const place = (node: GraphNode, depth: number): number => {
    if (visiting.has(node.id) || raw.has(node.id)) return raw.get(node.id)?.x ?? cursor; // cycle guard
    visiting.add(node.id);
    const kids = children.get(node.id)!;
    let x: number;
    if (binary) {
      const left = kids.find((k) => k.side === "left") ?? (kids.length === 2 && !kids[0].side ? kids[0] : undefined);
      const right = kids.find((k) => k !== left && k.side !== "left");
      if (left) place(left, depth + 1);
      x = slot(node);
      if (right) place(right, depth + 1);
    } else if (kids.length === 0) {
      x = slot(node);
    } else {
      const xs = kids.map((k) => place(k, depth + 1));
      x = (Math.min(...xs) + Math.max(...xs)) / 2;
      // A parent wider than its children's span must not overlap the slot after them.
      cursor = Math.max(cursor, x + width(node) / 2 + TREE_GAP);
    }
    raw.set(node.id, { x, y: depth * TREE_DY });
    visiting.delete(node.id);
    return x;
  };

  for (const root of roots) {
    place(root, 0);
    cursor += TREE_GAP * 2; // a little air between trees of a forest
  }
  // Nodes caught in a parent cycle never get reached from a root; place them at the end.
  for (const node of nodes) if (!raw.has(node.id)) raw.set(node.id, { x: slot(node), y: 0 });

  if (raw.size === 0) return { positions: raw, width: 2 * TREE_PAD, height: 2 * TREE_PAD };
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const left = Math.min(...[...raw].map(([id, p]) => p.x - width(byId.get(id)!) / 2));
  const right = Math.max(...[...raw].map(([id, p]) => p.x + width(byId.get(id)!) / 2));
  const bottom = Math.max(...[...raw.values()].map((p) => p.y));
  const positions = new Map([...raw].map(([id, p]) => [id, { x: p.x - left + TREE_PAD, y: p.y + PAD }]));
  return { positions, width: right - left + 2 * TREE_PAD, height: bottom + 2 * PAD };
}

/** The edges of a tree, parent to child, for one step. */
export function treeEdges(nodes: GraphNode[]): GraphEdge[] {
  const known = new Set(nodes.map((n) => n.id));
  return nodes
    .filter((n) => n.parent !== undefined && known.has(n.parent) && n.parent !== n.id)
    .map((n) => ({ source: n.parent!, target: n.id }));
}

/** "u->v" (or "u-v"), as highlights and pointers name an edge. Undirected edges match either way round. */
export function edgeMatches(target: string, edge: GraphEdge, directed: boolean): boolean {
  const sep = target.includes("->") ? "->" : "-";
  const at = target.indexOf(sep);
  if (at <= 0) return false;
  const a = target.slice(0, at).trim();
  const b = target.slice(at + sep.length).trim();
  return (a === edge.source && b === edge.target) || (!directed && a === edge.target && b === edge.source);
}
