// A scene: the chat's step-by-step visualization format.
//
// Mirrors app/schemas/visualization_schemas.py in the backend, field for field
// (snake_case included, so nothing is renamed in transit). The backend builds
// scenes with Gemini structured output and validates them; validate.ts checks
// them again here before anything is drawn, because a scene can also come from
// an older backend, from stored history, or from the legacy adapter.

export type StructureType =
  | "array"
  | "bars"
  | "hashmap"
  | "set"
  | "stack"
  | "queue"
  | "linked_list"
  | "grid"
  | "variables"
  | "graph"
  | "tree"
  | "board"
  | "diagram"
  | "chart"
  | "sequence"
  | "network"
  | "timeline";

export const STRUCTURE_TYPES: readonly StructureType[] = [
  "array",
  "bars",
  "hashmap",
  "set",
  "stack",
  "queue",
  "linked_list",
  "grid",
  "variables",
  "graph",
  "tree",
  "board",
  "diagram",
  "chart",
  "sequence",
  "network",
  "timeline",
];

export type GraphLayout = "auto" | "layered" | "circle" | "coords";

export type ChartScale = "linear" | "log";

export type HighlightRole = "current" | "compare" | "swap" | "found" | "visited" | "window";

export interface Entry {
  key: string;
  value: string;
}

export interface StructureSpec {
  id: string;
  type: StructureType;
  label: string;
  /** graph: edges have a direction. */
  directed?: boolean;
  /** graph: how to place the nodes. */
  layout?: GraphLayout;
  /** chart: the y axis. */
  scale?: ChartScale;
}

/**
 * A graph or tree node, a diagram box, or a sequence's actor. In a diagram,
 * `parent` is the region the box sits inside and `value` a short note under
 * its label; for an actor, `value` is its state now ("SYN_SENT").
 */
export interface GraphNode {
  id: string;
  label?: string;
  /** Small badge beside the node: a distance, a colour, a result. */
  value?: string;
  /** tree: the parent's id; absent for a root. */
  parent?: string;
  /** binary tree: which child of its parent this is. */
  side?: "left" | "right";
  /** graph with layout "coords". */
  x?: number;
  y?: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  weight?: string;
}

/** A bar on a timeline: something on one lane from `start` to `end`. */
export interface Span {
  lane: string;
  start: number;
  end: number;
  label?: string;
}

/** One line of a chart: a number per x value, from the first (it may stop early). */
export interface Series {
  name: string;
  values: string[];
}

export interface StructureState {
  structure: string;
  items?: string[];
  entries?: Entry[];
  rows?: { cells: string[] }[];
  nodes?: GraphNode[];
  /** diagram: arrows, `weight` being the arrow's label. sequence: the messages so far, oldest first. */
  edges?: GraphEdge[];
  /** chart: the lines; `items` holds the x values. */
  series?: Series[];
  /** timeline: the spans so far; `items` holds the lanes. */
  spans?: Span[];
}

export interface Highlight {
  structure: string;
  target: string;
  role: HighlightRole;
  label?: string;
}

export interface Pointer {
  name: string;
  structure: string;
  target: string;
}

export interface Variable {
  name: string;
  value: string;
}

export interface SceneStep {
  title: string;
  explanation: string;
  code_line?: number;
  states: StructureState[];
  highlights?: Highlight[];
  pointers?: Pointer[];
  variables?: Variable[];
}

export interface Scene {
  title: string;
  summary: string;
  structures: StructureSpec[];
  code?: { language: string; lines: string[] };
  steps: SceneStep[];
}

// ---------------------------------------------------------------------------
// Suggestions
// ---------------------------------------------------------------------------

export interface TraceRequest {
  problem: string;
  input: string;
  approach: string;
}

export interface Suggestion {
  title: string;
  /**
   * "context": trace whatever the conversation is about; the backend picks the
   * example when the button is clicked. "trace": a specific request, from
   * suggestions saved by the first version. "page": a link to one of the
   * site's own visualizers or articles.
   */
  kind: "context" | "trace" | "page";
  trace?: TraceRequest;
  /** For "page": the site path, e.g. "/visualize/pVsNp". */
  path?: string;
}

/**
 * What POST /chat/visualize returns: a scene, or the model declining with a reason.
 * `followUp`: after a concept picture, a tiny case the learner can trace next.
 */
export type SceneOutcome =
  | { feasible: true; scene: Scene; followUp?: TraceRequest }
  | { feasible: false; reason: string };
