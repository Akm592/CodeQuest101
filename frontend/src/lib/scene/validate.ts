// Runtime checks for scenes and suggestions arriving from the network.
//
// The old renderer took whatever JSON arrived and drew it: a short table row
// threw inside p5's draw loop every frame, strings fed to the sorting bars gave
// NaN heights, and an unknown type showed a blank canvas. Here anything that
// would draw wrongly is rejected up front with a message the player can show.

import {
  STRUCTURE_TYPES,
  type GraphEdge,
  type GraphLayout,
  type ChartScale,
  type GraphNode,
  type HighlightRole,
  type Scene,
  type SceneStep,
  type StructureState,
  type Suggestion,
} from "./types";

export type ParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

const ROLES: readonly HighlightRole[] = ["current", "compare", "swap", "found", "visited", "window"];

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";
const isStringArray = (v: unknown): v is string[] => Array.isArray(v) && v.every(isString);

// The model is told to send strings, but numbers are an easy slip and harmless.
const toText = (v: unknown): string | null =>
  typeof v === "string" ? v : typeof v === "number" || typeof v === "boolean" ? String(v) : null;

function normaliseItems(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  const out = v.map(toText);
  return out.every((x) => x !== null) ? (out as string[]) : null;
}

const MAX_NODES = 40;
const MAX_SERIES = 6;
const MAX_SPANS = 30;
const SCALES: readonly ChartScale[] = ["linear", "log"];
const LAYOUTS: readonly GraphLayout[] = ["auto", "layered", "circle", "coords"];
const finite = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function normaliseNodes(v: unknown): GraphNode[] | null {
  if (!Array.isArray(v)) return null;
  const seen = new Set<string>();
  const out: GraphNode[] = [];
  for (const raw of v.slice(0, MAX_NODES)) {
    if (!isObject(raw)) continue;
    const id = toText(raw.id);
    if (id === null || seen.has(id)) continue;
    seen.add(id);
    const node: GraphNode = { id };
    const label = toText(raw.label);
    if (label !== null) node.label = label;
    const value = toText(raw.value);
    if (value !== null && value !== "") node.value = value;
    const parent = toText(raw.parent);
    if (parent !== null && parent !== "") node.parent = parent;
    if (raw.side === "left" || raw.side === "right") node.side = raw.side;
    const x = finite(raw.x);
    const y = finite(raw.y);
    if (x !== undefined && y !== undefined) Object.assign(node, { x, y });
    out.push(node);
  }
  // A parent that isn't in the tree, or a node that is its own parent, makes it a root.
  for (const node of out) if (node.parent !== undefined && (!seen.has(node.parent) || node.parent === node.id)) delete node.parent;
  return out;
}

function normaliseEdges(v: unknown): GraphEdge[] {
  if (!Array.isArray(v)) return [];
  const out: GraphEdge[] = [];
  for (const raw of v) {
    if (!isObject(raw)) continue;
    const source = toText(raw.source);
    const target = toText(raw.target);
    if (source === null || target === null) continue;
    const weight = toText(raw.weight);
    out.push(weight !== null && weight !== "" ? { source, target, weight } : { source, target });
  }
  return out;
}

export function parseScene(raw: unknown): ParseResult<Scene> {
  const fail = (error: string): ParseResult<Scene> => ({ ok: false, error });

  if (!isObject(raw)) return fail("The visualization is empty.");
  if (!isString(raw.title)) return fail("The visualization has no title.");
  if (!Array.isArray(raw.structures) || raw.structures.length === 0) {
    return fail("The visualization declares no data structures.");
  }
  if (!Array.isArray(raw.steps) || raw.steps.length === 0) {
    return fail("The visualization has no steps.");
  }

  const types = new Map<string, string>();
  for (const s of raw.structures) {
    if (!isObject(s) || !isString(s.id) || !isString(s.type)) {
      return fail("A data structure is missing its id or type.");
    }
    if (!(STRUCTURE_TYPES as readonly string[]).includes(s.type)) {
      return fail(`This visualization uses a "${s.type}", which can't be drawn yet.`);
    }
    if (types.has(s.id)) return fail(`Two data structures are both called "${s.id}".`);
    types.set(s.id, s.type);
  }

  let code: Scene["code"];
  if (raw.code != null) {
    if (!isObject(raw.code) || !isStringArray(raw.code.lines)) return fail("The code block is malformed.");
    code = { language: isString(raw.code.language) ? raw.code.language : "text", lines: raw.code.lines };
  }

  const steps: SceneStep[] = [];
  for (const [i, rawStep] of raw.steps.entries()) {
    const n = i + 1;
    if (!isObject(rawStep)) return fail(`Step ${n} is malformed.`);
    const explanation = isString(rawStep.explanation) ? rawStep.explanation.trim() : "";
    if (!explanation) return fail(`Step ${n} has no explanation.`);
    if (!Array.isArray(rawStep.states)) return fail(`Step ${n} has no state.`);

    const states: StructureState[] = [];
    for (const st of rawStep.states) {
      if (!isObject(st) || !isString(st.structure) || !types.has(st.structure)) {
        return fail(`Step ${n} refers to a data structure that isn't declared.`);
      }
      const kind = types.get(st.structure);
      const state: StructureState = { structure: st.structure };
      if (kind === "hashmap") {
        if (!Array.isArray(st.entries)) return fail(`Step ${n}: the hash map has no entries.`);
        const entries = st.entries.map((e) =>
          isObject(e) ? { key: toText(e.key), value: toText(e.value) } : null,
        );
        if (entries.some((e) => !e || e.key === null || e.value === null)) {
          return fail(`Step ${n}: a hash map entry is malformed.`);
        }
        state.entries = entries as { key: string; value: string }[];
      } else if (kind === "chart") {
        if (!Array.isArray(st.series)) return fail(`Step ${n}: the chart "${st.structure}" has no lines.`);
        const x = normaliseItems(st.items ?? []);
        if (!x) return fail(`Step ${n}: the chart "${st.structure}" has a malformed x axis.`);
        const series = [];
        for (const raw of st.series.slice(0, MAX_SERIES)) {
          if (!isObject(raw)) continue;
          const name = toText(raw.name);
          const values = normaliseItems(raw.values);
          if (name === null || !values) return fail(`Step ${n}: a line of the chart is malformed.`);
          if (values.some((v) => !Number.isFinite(Number(v)) || v.trim() === "")) {
            return fail(`Step ${n}: the chart's line "${name}" holds a value that isn't a number.`);
          }
          series.push({ name, values: values.slice(0, x.length) });
        }
        state.items = x;
        state.series = series;
      } else if (kind === "timeline") {
        const lanes = normaliseItems(st.items ?? []);
        if (!lanes || !Array.isArray(st.spans)) return fail(`Step ${n}: the timeline "${st.structure}" is malformed.`);
        const spans = [];
        for (const raw of st.spans.slice(0, MAX_SPANS)) {
          if (!isObject(raw)) continue;
          const lane = toText(raw.lane);
          const start = finite(raw.start);
          const end = finite(raw.end);
          if (lane === null || start === undefined || end === undefined) continue;
          if (!lanes.includes(lane)) lanes.push(lane);
          const label = toText(raw.label);
          spans.push({ lane, start: Math.min(start, end), end: Math.max(start, end), ...(label ? { label } : {}) });
        }
        state.items = lanes;
        state.spans = spans;
      } else if (kind === "graph" || kind === "tree" || kind === "diagram" || kind === "sequence" || kind === "network") {
        const nodes = normaliseNodes(st.nodes);
        if (!nodes) return fail(`Step ${n}: the ${kind} "${st.structure}" has no nodes.`);
        state.nodes = nodes;
        if (kind === "graph" || kind === "diagram" || kind === "sequence" || kind === "network") {
          const known = new Set(nodes.map((node) => node.id));
          // An edge to a node that isn't there can't be drawn; skip it rather than fail.
          state.edges = normaliseEdges(st.edges).filter((e) => known.has(e.source) && known.has(e.target));
        }
      } else if (kind === "grid" || kind === "board") {
        if (!Array.isArray(st.rows)) return fail(`Step ${n}: the grid has no rows.`);
        const rows = st.rows.map((r) => (isObject(r) ? normaliseItems(r.cells) : null));
        if (rows.some((r) => r === null)) return fail(`Step ${n}: a grid row is malformed.`);
        state.rows = (rows as string[][]).map((cells) => ({ cells }));
      } else if (kind !== "variables") {
        const items = normaliseItems(st.items);
        if (!items) return fail(`Step ${n}: "${st.structure}" has no items.`);
        if (kind === "bars" && items.some((x) => !Number.isFinite(Number(x)))) {
          return fail(`Step ${n}: the bars hold a value that isn't a number.`);
        }
        state.items = items;
      }
      states.push(state);
    }

    const highlights = Array.isArray(rawStep.highlights)
      ? rawStep.highlights
          .filter((h): h is Record<string, unknown> => isObject(h))
          .filter((h) => isString(h.structure) && types.has(h.structure) && toText(h.target) !== null)
          .filter((h) => (ROLES as readonly unknown[]).includes(h.role))
          .map((h) => ({
            structure: h.structure as string,
            target: toText(h.target) as string,
            role: h.role as HighlightRole,
            label: isString(h.label) ? h.label : undefined,
          }))
      : [];

    const pointers = Array.isArray(rawStep.pointers)
      ? rawStep.pointers
          .filter((p): p is Record<string, unknown> => isObject(p))
          .filter((p) => isString(p.name) && isString(p.structure) && types.has(p.structure) && toText(p.target) !== null)
          .map((p) => ({ name: p.name as string, structure: p.structure as string, target: toText(p.target) as string }))
      : [];

    const variables = Array.isArray(rawStep.variables)
      ? rawStep.variables
          .filter((v): v is Record<string, unknown> => isObject(v) && isString(v.name) && toText(v.value) !== null)
          .map((v) => ({ name: v.name as string, value: toText(v.value) as string }))
      : [];

    const codeLine =
      typeof rawStep.code_line === "number" && code && rawStep.code_line >= 1 && rawStep.code_line <= code.lines.length
        ? rawStep.code_line
        : undefined;

    steps.push({
      title: isString(rawStep.title) && rawStep.title.trim() ? rawStep.title : `Step ${n}`,
      explanation,
      code_line: codeLine,
      states,
      highlights,
      pointers,
      variables,
    });
  }

  return {
    ok: true,
    value: {
      title: raw.title,
      summary: isString(raw.summary) ? raw.summary : "",
      structures: (
        raw.structures as { id: string; type: string; label?: unknown; directed?: unknown; layout?: unknown; scale?: unknown }[]
      ).map(
        (s) => ({
          id: s.id,
          type: s.type as Scene["structures"][number]["type"],
          label: isString(s.label) ? s.label : s.id,
          ...(s.directed === true && { directed: true }),
          ...(LAYOUTS.includes(s.layout as GraphLayout) && { layout: s.layout as GraphLayout }),
          ...(s.type === "chart" && SCALES.includes(s.scale as ChartScale) && { scale: s.scale as ChartScale }),
        }),
      ),
      code,
      steps,
    },
  };
}

/** Keep the well-formed suggestions; drop the rest silently. */
export function parseSuggestions(raw: unknown): Suggestion[] {
  if (!Array.isArray(raw)) return [];
  const out: Suggestion[] = [];
  for (const s of raw) {
    if (!isObject(s) || !isString(s.title) || !s.title.trim()) continue;
    if (s.kind === "context") {
      out.push({ title: s.title, kind: "context" });
    } else if (s.kind === "page" && isString(s.path) && /^\/(visualize|articles)\/[\w:.\-/]+$/.test(s.path)) {
      // Site paths only: a stored or spoofed suggestion must never link off-site.
      out.push({ title: s.title, kind: "page", path: s.path });
    } else if (s.kind === "trace" && isObject(s.trace)) {
      const { problem, input, approach } = s.trace;
      if (isString(problem) && isString(input) && isString(approach)) {
        out.push({ title: s.title, kind: "trace", trace: { problem, input, approach } });
      }
    }
  }
  return out.slice(0, 3);
}
