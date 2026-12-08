// Where to draw concept diagrams, and how to scale charts.
//
// As with graphs (layout.ts), the model never places anything: it says which
// boxes exist, which region each sits inside and where the arrows go, and the
// positions are computed here. A diagram is laid out ONCE over every box that
// appears in any step, so a box never moves when the next one is added; a box
// that isn't in a step is simply not drawn.
//
// The layout is a small compound layout:
// * a box with boxes inside it is a region, sized to hold its children;
// * siblings with arrows between them (or between their contents) go in
//   columns by longest-path rank, so a chain A -> B -> C reads left to right;
//   a longer chain (a transformer block's six stages) runs top to bottom
//   instead, as such stacks are drawn in textbooks, and stays readable;
// * siblings without arrows go in a row, wrapping after four.

import type { GraphEdge, GraphNode, Series, StructureState } from "./types";
import { unionOf } from "./layout";

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DiagramLayout {
  boxes: Map<string, Rect>;
  /** Boxes that hold other boxes, drawn as regions behind their contents. */
  regions: Set<string>;
  /** Nesting depth of each box (0 at the top level), for drawing order. */
  depth: Map<string, number>;
  /** Height of each region's header (label and note), above its contents. */
  headers: Map<string, number>;
  width: number;
  height: number;
}

const PAD = 14; // inside a region, around its contents
const GAP_X = 64; // between columns: room for an arrow and its label
const GAP_Y = 20;
const ROW_WRAP = 4;
const FLOW_WRAP = 4; // a chain with more stages than this runs downwards
const GAP_FLOW = 40; // between stages of a downward chain
const MARGIN = 12;
export const LABEL_PX = 8.2; // per character, 13px semibold
export const NOTE_PX = 6.3; // per character, 11px
export const NOTE_CHARS = 26; // a note wraps at about this many characters

/** A short note, wrapped into lines of about NOTE_CHARS characters. */
export function wrapNote(note: string | undefined): string[] {
  if (!note) return [];
  const lines: string[] = [];
  let line = "";
  for (const word of note.split(/\s+/).filter(Boolean)) {
    if (line && (line + " " + word).length > NOTE_CHARS) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/** A box's label as lines: models write "Input X\n(3 x d)" for a two-line label. */
export function labelLines(node: GraphNode): string[] {
  return (node.label ?? node.id).split(/\n/).map((l) => l.trim()).filter(Boolean).slice(0, 3);
}
export const LABEL_LINE = 16;

/** Height of a region's header: its label, then its note. */
export function headerHeight(node: GraphNode): number {
  return 28 + (Math.max(1, labelLines(node).length) - 1) * LABEL_LINE + wrapNote(node.value).length * 14;
}

function leafSize(node: GraphNode): { w: number; h: number } {
  const label = labelLines(node);
  const note = wrapNote(node.value);
  const widest = Math.max(...label.map((l) => l.length * LABEL_PX), ...note.map((l) => l.length * NOTE_PX));
  const extra = (Math.max(1, label.length) - 1) * LABEL_LINE;
  return { w: Math.min(240, Math.max(76, widest + 28)), h: 40 + extra + note.length * 14 };
}

/** Longest-path rank from the sources; null on a cycle. */
function ranks(ids: string[], edges: [string, string][]): Map<string, number> | null {
  const indegree = new Map(ids.map((id) => [id, 0]));
  const out = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const [a, b] of edges) {
    out.get(a)!.push(b);
    indegree.set(b, indegree.get(b)! + 1);
  }
  const rank = new Map(ids.map((id) => [id, 0]));
  const queue = ids.filter((id) => indegree.get(id) === 0);
  let seen = 0;
  while (queue.length) {
    const id = queue.shift()!;
    seen++;
    for (const next of out.get(id)!) {
      rank.set(next, Math.max(rank.get(next)!, rank.get(id)! + 1));
      indegree.set(next, indegree.get(next)! - 1);
      if (indegree.get(next) === 0) queue.push(next);
    }
  }
  return seen === ids.length ? rank : null;
}

export function diagramLayout(states: (StructureState | undefined)[]): DiagramLayout {
  const { nodes, edges } = unionOf(states);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // A box's label or note can change between steps: size it for the largest.
  const variants = new Map<string, GraphNode[]>(nodes.map((n) => [n.id, []]));
  for (const state of states) for (const n of state?.nodes ?? []) variants.get(n.id)?.push(n);
  const header = (id: string) => Math.max(...variants.get(id)!.map(headerHeight));

  // Containment: a parent that doesn't exist, or that would put a box inside
  // itself, makes the box top-level.
  const parentOf = new Map<string, string | undefined>();
  for (const node of nodes) {
    let parent = node.parent !== undefined && byId.has(node.parent) ? node.parent : undefined;
    const seen = new Set([node.id]);
    for (let up = parent; up !== undefined; up = byId.get(up)?.parent) {
      if (seen.has(up)) {
        parent = undefined;
        break;
      }
      seen.add(up);
    }
    parentOf.set(node.id, parent);
  }
  const children = new Map<string | undefined, string[]>();
  for (const node of nodes) {
    const p = parentOf.get(node.id);
    if (!children.has(p)) children.set(p, []);
    children.get(p)!.push(node.id);
  }

  /** The chain of boxes from the top level down to `id`. */
  const chain = (id: string): string[] => {
    const out: string[] = [];
    for (let at: string | undefined = id; at !== undefined; at = parentOf.get(at)) out.unshift(at);
    return out;
  };
  const chains = new Map(nodes.map((n) => [n.id, chain(n.id)]));

  /** Arrows between the children of `container`, lifted from anything inside them. */
  const siblingEdges = (container: string | undefined, kids: string[]): [string, string, string?][] => {
    const level = container === undefined ? 0 : chains.get(container)!.length;
    const set = new Set(kids);
    const out = new Map<string, [string, string, string?]>();
    for (const e of edges) {
      const a = chains.get(e.source)?.[level];
      const b = chains.get(e.target)?.[level];
      if (!(a && b && a !== b && set.has(a) && set.has(b))) continue;
      const longest = [out.get(`${a}->${b}`)?.[2], e.weight].reduce<string | undefined>((x, y) => ((y?.length ?? 0) > (x?.length ?? 0) ? y : x), undefined);
      out.set(`${a}->${b}`, [a, b, longest]);
    }
    return [...out.values()];
  };

  const size = new Map<string, { w: number; h: number }>();
  // Children's offsets inside their container's content box.
  const offset = new Map<string, { x: number; y: number }>();

  /** Lay out `kids` side by side; returns the size of the block they make. */
  const arrange = (container: string | undefined, kids: string[]): { w: number; h: number } => {
    for (const kid of kids) measure(kid);
    const links = siblingEdges(container, kids);
    const rank = links.length ? ranks(kids, links.map(([a, b]) => [a, b] as [string, string])) : null;
    // Room between two columns for the longest arrow label crossing that gap.
    const gapAfter = new Map<number, number>();
    if (rank)
      for (const [a, b, label] of links) {
        const c = Math.min(rank.get(a)!, rank.get(b)!);
        const need = label ? label.length * NOTE_PX + 28 : 0;
        gapAfter.set(c, Math.max(gapAfter.get(c) ?? GAP_X, need));
      }
    let columns: string[][];
    if (rank) {
      columns = [];
      for (const kid of kids) (columns[rank.get(kid)!] ??= []).push(kid);
      columns = columns.filter(Boolean);
    } else {
      // No arrows (or a cycle of them): rows of up to four.
      columns = [];
      const rows: string[][] = [];
      kids.forEach((kid, i) => (rows[Math.floor(i / ROW_WRAP)] ??= []).push(kid));
      // Two neighbours with an arrow between them (either way) get room for its label.
      const between = (p: string, q: string) => {
        const labels = links.filter(([a, b]) => (a === p && b === q) || (a === q && b === p)).map(([, , l]) => l ?? "");
        if (labels.length === 0) return GAP_X / 2;
        return Math.max(GAP_X, ...labels.map((l) => l.length * NOTE_PX + 28));
      };
      let y = 0;
      let width = 0;
      for (const row of rows) {
        const h = Math.max(...row.map((k) => size.get(k)!.h));
        let x = 0;
        row.forEach((k, i) => {
          offset.set(k, { x, y: y + (h - size.get(k)!.h) / 2 });
          x += size.get(k)!.w + (i < row.length - 1 ? between(k, row[i + 1]) : 0);
        });
        width = Math.max(width, x);
        y += h + GAP_Y;
      }
      return { w: width, h: y - GAP_Y };
    }
    if (columns.length > FLOW_WRAP) {
      // Downwards: each rank a row, centred under the widest.
      const widths = columns.map((row) => row.reduce((a, k) => a + size.get(k)!.w, 0) + GAP_X / 2 * (row.length - 1));
      const widest = Math.max(...widths);
      let y = 0;
      columns.forEach((row, r) => {
        const h = Math.max(...row.map((k) => size.get(k)!.h));
        let x = (widest - widths[r]) / 2;
        for (const k of row) {
          offset.set(k, { x, y: y + (h - size.get(k)!.h) / 2 });
          x += size.get(k)!.w + GAP_X / 2;
        }
        y += h + (r < columns.length - 1 ? GAP_FLOW : 0);
      });
      return { w: widest, h: y };
    }
    const heights = columns.map((col) => col.reduce((a, k) => a + size.get(k)!.h, 0) + GAP_Y * (col.length - 1));
    const tallest = Math.max(...heights);
    let x = 0;
    columns.forEach((col, c) => {
      const w = Math.max(...col.map((k) => size.get(k)!.w));
      let y = (tallest - heights[c]) / 2;
      for (const k of col) {
        offset.set(k, { x: x + (w - size.get(k)!.w) / 2, y });
        y += size.get(k)!.h + GAP_Y;
      }
      x += w + (c < columns.length - 1 ? (gapAfter.get(c) ?? GAP_X) : 0);
    });
    return { w: x, h: tallest };
  };

  const measure = (id: string): void => {
    if (size.has(id)) return;
    const kids = children.get(id) ?? [];
    const all = variants.get(id)!;
    if (kids.length === 0) {
      const sizes = all.map(leafSize);
      size.set(id, { w: Math.max(...sizes.map((x) => x.w)), h: Math.max(...sizes.map((x) => x.h)) });
      return;
    }
    const inner = arrange(id, kids);
    const labelW = Math.max(
      ...all.map((v) => Math.max(...labelLines(v).map((l) => l.length * LABEL_PX), ...wrapNote(v.value).map((l) => l.length * NOTE_PX))),
    );
    size.set(id, { w: Math.max(inner.w, labelW) + 2 * PAD, h: header(id) + inner.h + PAD });
  };

  const top = children.get(undefined) ?? [];
  const whole = top.length ? arrange(undefined, top) : { w: 0, h: 0 };

  const boxes = new Map<string, Rect>();
  const depth = new Map<string, number>();
  const place = (id: string, x: number, y: number, d: number): void => {
    const { w, h } = size.get(id)!;
    boxes.set(id, { x, y, w, h });
    depth.set(id, d);
    const kids = children.get(id) ?? [];
    for (const kid of kids) {
      const o = offset.get(kid)!;
      place(kid, x + PAD + o.x, y + header(id) + o.y, d + 1);
    }
  };
  // Arrows that would cross a box arc over the top instead: leave room for them.
  const leaves = () => [...boxes].filter(([id]) => (children.get(id) ?? []).length === 0);
  /** Room arcs need: above the drawing, and to its right (with the widest arc label there). */
  const arcsNeeded = (): { top: boolean; right: number } => {
    const need = { top: false, right: 0 };
    for (const e of edges) {
      const a = boxes.get(e.source);
      const b = boxes.get(e.target);
      if (!a || !b || !blockers(a, b, leaves().filter(([id]) => id !== e.source && id !== e.target).map(([, r]) => r)).length) continue;
      if (arcSide(a, b) === "top") need.top = true;
      else need.right = Math.max(need.right, ARC_ROOM + (e.weight ? e.weight.length * NOTE_PX + 8 : 0));
    }
    return need;
  };
  let top0 = MARGIN;
  for (const id of top) {
    const o = offset.get(id)!;
    place(id, MARGIN + o.x, MARGIN + o.y, 0);
  }
  const arcs = arcsNeeded();
  if (arcs.top) {
    top0 += ARC_ROOM;
    for (const r of boxes.values()) r.y += ARC_ROOM;
  }

  return {
    boxes,
    regions: new Set(nodes.filter((n) => (children.get(n.id) ?? []).length > 0).map((n) => n.id)),
    depth,
    headers: new Map(nodes.map((n) => [n.id, header(n.id)])),
    width: whole.w + 2 * MARGIN + arcs.right,
    height: whole.h + MARGIN + top0,
  };
}

const ARC_ROOM = 40;

/** The boxes the straight segment between the centres of `a` and `b` passes through. */
export function blockers(a: Rect, b: Rect, others: Rect[]): Rect[] {
  const ax = a.x + a.w / 2;
  const ay = a.y + a.h / 2;
  const bx = b.x + b.w / 2;
  const by = b.y + b.h / 2;
  return others.filter((r) => {
    if (contains(r, a) || contains(r, b) || contains(a, r) || contains(b, r)) return false;
    for (let i = 1; i < 24; i++) {
      const x = ax + ((bx - ax) * i) / 24;
      const y = ay + ((by - ay) * i) / 24;
      if (x > r.x - 3 && x < r.x + r.w + 3 && y > r.y - 3 && y < r.y + r.h + 3) return true;
    }
    return false;
  });
}

/** Which way a blocked arrow goes around: over the top of a row, or round the right of a column. */
export function arcSide(from: Rect, to: Rect): "top" | "right" {
  const dx = Math.abs(to.x + to.w / 2 - (from.x + from.w / 2));
  const dy = Math.abs(to.y + to.h / 2 - (from.y + from.h / 2));
  return dy > dx ? "right" : "top";
}

export interface ArrowRoute {
  /** SVG path for the shaft, ending where the arrowhead starts. */
  d: string;
  /** The arrowhead's tip, and the unit direction it points. */
  tip: { x: number; y: number };
  dir: { x: number; y: number };
  /** Where the label goes, and which way its text runs from there. */
  label: { x: number; y: number };
  anchor: "middle" | "start";
}

/**
 * A straight arrow, or, when a straight one would cross another box (a
 * residual connection skipping a stage), an arc over the top of everything
 * in between.
 */
export function routeArrow(from: Rect, to: Rect, others: Rect[], a: { x: number; y: number }, b: { x: number; y: number }): ArrowRoute {
  const head = 10;
  const blocked = blockers(from, to, others);
  if (blocked.length === 0) {
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dir = { x: (b.x - a.x) / len, y: (b.y - a.y) / len };
    const tip = { x: b.x - dir.x * 2, y: b.y - dir.y * 2 };
    const end = { x: tip.x - dir.x * head, y: tip.y - dir.y * head };
    // A label on a downward arrow sits beside it, not across it.
    if (Math.abs(dir.y) > 0.8) {
      return { d: `M${a.x},${a.y} L${end.x},${end.y}`, tip, dir, label: { x: (a.x + tip.x) / 2 + 8, y: (a.y + tip.y) / 2 + 4 }, anchor: "start" };
    }
    return { d: `M${a.x},${a.y} L${end.x},${end.y}`, tip, dir, label: { x: (a.x + tip.x) / 2, y: (a.y + tip.y) / 2 - 6 }, anchor: "middle" };
  }
  if (arcSide(from, to) === "right") {
    // Leave from the right of one box and come back into the right of the other.
    const start = { x: from.x + from.w, y: from.y + from.h / 2 };
    const land = { x: to.x + to.w, y: to.y + to.h / 2 };
    const wall = Math.max(start.x, land.x, ...blocked.map((r) => r.x + r.w)) + 22;
    const c = { x: 2 * wall - (start.x + land.x) / 2, y: (start.y + land.y) / 2 };
    const tlen = Math.hypot(land.x - c.x, land.y - c.y) || 1;
    const dir = { x: (land.x - c.x) / tlen, y: (land.y - c.y) / tlen };
    const tip = { x: land.x - dir.x * 2, y: land.y - dir.y * 2 };
    const end = { x: tip.x - dir.x * head, y: tip.y - dir.y * head };
    const peak = { x: 0.25 * start.x + 0.5 * c.x + 0.25 * land.x, y: 0.25 * start.y + 0.5 * c.y + 0.25 * land.y };
    return { d: `M${start.x},${start.y} Q${c.x},${c.y} ${end.x},${end.y}`, tip, dir, label: { x: peak.x + 6, y: peak.y + 4 }, anchor: "start" };
  }
  // Leave from the top of one box and land on the top of the other.
  const start = { x: from.x + from.w / 2, y: from.y };
  const land = { x: to.x + to.w / 2, y: to.y };
  const ceiling = Math.min(start.y, land.y, ...blocked.map((r) => r.y)) - 18;
  const c = { x: (start.x + land.x) / 2, y: 2 * ceiling - (start.y + land.y) / 2 };
  const tlen = Math.hypot(land.x - c.x, land.y - c.y) || 1;
  const dir = { x: (land.x - c.x) / tlen, y: (land.y - c.y) / tlen };
  const tip = { x: land.x - dir.x * 2, y: land.y - dir.y * 2 };
  const end = { x: tip.x - dir.x * head, y: tip.y - dir.y * head };
  const peak = { x: 0.25 * start.x + 0.5 * c.x + 0.25 * land.x, y: 0.25 * start.y + 0.5 * c.y + 0.25 * land.y };
  return { d: `M${start.x},${start.y} Q${c.x},${c.y} ${end.x},${end.y}`, tip, dir, label: { x: peak.x, y: peak.y - 6 }, anchor: "middle" };
}

/** Where the segment from the centre of `a` towards the centre of `b` leaves `a`'s outline. */
export function exitPoint(a: Rect, b: Rect): { x: number; y: number } {
  const cx = a.x + a.w / 2;
  const cy = a.y + a.h / 2;
  const dx = b.x + b.w / 2 - cx;
  const dy = b.y + b.h / 2 - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const t = Math.min(dx ? a.w / 2 / Math.abs(dx) : Infinity, dy ? a.h / 2 / Math.abs(dy) : Infinity);
  return { x: cx + dx * t, y: cy + dy * t };
}

/** Does `outer` contain `inner` (a region and something inside it)? */
export function contains(outer: Rect, inner: Rect): boolean {
  return inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
}

/** The edge an arrow is drawn for, keyed "a->b" as highlights name it. */
export const arrowKey = (e: GraphEdge): string => `${e.source}->${e.target}`;

// ---------------------------------------------------------------------------
// Charts
// ---------------------------------------------------------------------------

export interface ChartFrame {
  /** The x values, from the step with the longest axis. */
  x: string[];
  min: number;
  max: number;
  log: boolean;
  ticks: number[];
}

/** A tidy step for about `count` ticks over `span`: 1, 2 or 5 times a power of ten. */
function niceStep(span: number, count: number): number {
  const raw = span / count;
  const power = 10 ** Math.floor(Math.log10(raw));
  const unit = raw / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
}

/**
 * Axes fixed over every step, so the scale doesn't change as lines grow and
 * the learner sees 2^n leave the others behind rather than the axis shrink.
 */
export function chartFrame(states: (StructureState | undefined)[], log: boolean): ChartFrame {
  let x: string[] = [];
  const values: number[] = [];
  for (const state of states) {
    if ((state?.items?.length ?? 0) > x.length) x = state!.items!;
    for (const s of state?.series ?? []) for (const v of s.values) values.push(Number(v));
  }
  const finite = values.filter(Number.isFinite);
  if (log) {
    const positive = finite.filter((v) => v > 0);
    const lo = positive.length ? 10 ** Math.floor(Math.log10(Math.min(...positive))) : 1;
    const hi = positive.length ? 10 ** Math.ceil(Math.log10(Math.max(...positive))) : 10;
    const top = hi > lo ? hi : lo * 10;
    const ticks: number[] = [];
    const every = Math.max(1, Math.ceil(Math.log10(top / lo) / 6));
    for (let e = Math.log10(lo); e <= Math.log10(top) + 1e-9; e += every) ticks.push(10 ** e);
    return { x, min: lo, max: top, log, ticks };
  }
  const lo = Math.min(0, ...finite);
  const hiRaw = finite.length ? Math.max(...finite) : 1;
  const step = niceStep(hiRaw - lo || 1, 5);
  const hi = Math.ceil(hiRaw / step) * step || step;
  const ticks: number[] = [];
  for (let t = Math.ceil(lo / step) * step; t <= hi + step / 1e6; t += step) ticks.push(Number(t.toPrecision(12)));
  return { x, min: lo, max: hi, log, ticks };
}

/** 0 at the bottom of the axis, 1 at the top. */
export function yFraction(frame: ChartFrame, value: number): number {
  if (frame.log) {
    const v = Math.max(value, frame.min);
    return (Math.log10(v) - Math.log10(frame.min)) / (Math.log10(frame.max) - Math.log10(frame.min) || 1);
  }
  return (value - frame.min) / (frame.max - frame.min || 1);
}

/** A tick label: 1000 -> "1k", 1048576 -> "1M", 0.5 -> "0.5". */
export function tickLabel(value: number): string {
  const abs = Math.abs(value);
  const trim = (n: number) => String(Number(n.toPrecision(3)));
  if (abs >= 1e9) return `${trim(value / 1e9)}B`;
  if (abs >= 1e6) return `${trim(value / 1e6)}M`;
  if (abs >= 1e4) return `${trim(value / 1e3)}k`;
  return String(Number(value.toPrecision(6)));
}

/** "name@i": one point of one line, as highlights name it. */
export function parsePoint(target: string, series: Series[]): { name: string; index: number } | null {
  const at = target.lastIndexOf("@");
  if (at <= 0) return null;
  const name = target.slice(0, at);
  const index = Number(target.slice(at + 1));
  const line = series.find((s) => s.name === name);
  return line && Number.isInteger(index) && index >= 0 && index < line.values.length ? { name, index } : null;
}
