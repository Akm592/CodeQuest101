// State shared by the canvas editor and the pages that use it: the design's
// undo history, the selection, and a few constants. Kept apart from the
// components so React's fast refresh works on them.

import * as React from "react";

import { push, redo, startHistory, undo, type History } from "../../../../lib/sysdesign/canvas/history";
import type { CanvasDesign, XY } from "../../../../lib/sysdesign/canvas/model";
import type { Design } from "../../../../lib/sysdesign/engine/types";

export const toolBtn = "glass-pill glass-hover inline-flex min-h-9 items-center gap-1.5 px-3 text-sm text-foreground disabled:opacity-50";

export type Selected = { type: "node" | "link"; id: string } | null;

/** What every block and line on the canvas needs to know about the design around it. */
export interface CanvasScene {
  design: Design;
  /** On phones a design reads top to bottom. */
  vertical: boolean;
  /** Blocks run by someone else, which send no requests of their own. */
  fixed?: Set<string>;
  /** Removes one connection. */
  cut: (linkId: string) => void;
}
export const SceneContext = React.createContext<CanvasScene>({ design: { nodes: [] }, vertical: false, cut: () => {} });

// Positions are always stored left to right, so a design looks the same on
// every wide screen. A phone draws the same positions top to bottom: columns
// become rows, scaled so blocks (wide and short) keep their distance.
const ACROSS = 1.4;
const DOWN = 0.6;
export const toView = (p: XY, vertical: boolean): XY => (vertical ? { x: p.y * ACROSS, y: p.x * DOWN } : p);
export const fromView = (p: XY, vertical: boolean): XY => (vertical ? { x: Math.round(p.y / DOWN), y: Math.round(p.x / ACROSS) } : p);

// ---------------------------------------------------------------------------
// History: every edit is undoable; edits with the same key fold into one step.

type Action = { type: "apply"; next: CanvasDesign; key?: string } | { type: "undo" } | { type: "redo" } | { type: "reset"; next: CanvasDesign } | { type: "start"; next: CanvasDesign };

function reducer(state: { h: History<CanvasDesign>; lastKey?: string; arrivals: number }, a: Action) {
  const { arrivals } = state;
  switch (a.type) {
    case "apply":
      return { h: push(state.h, a.next, !!a.key && a.key === state.lastKey), lastKey: a.key, arrivals };
    case "undo":
      return { h: undo(state.h), arrivals };
    case "redo":
      return { h: redo(state.h), arrivals };
    case "reset":
      return { h: push(state.h, a.next), arrivals: arrivals + 1 };
    // A new challenge or problem starts a new history, so undo can't step back into a design that breaks its rules.
    case "start":
      return { h: startHistory(a.next), arrivals: arrivals + 1 };
  }
}

export interface CanvasHistory {
  cd: CanvasDesign;
  /** Goes up each time `reset` or `start` brings in a whole design, so the editor can bring it into view. */
  arrivals: number;
  canUndo: boolean;
  canRedo: boolean;
  /** Record an edit. `enforce` (from the hook's caller) holds locked values first. */
  apply: (next: CanvasDesign, key?: string) => void;
  undo: () => void;
  redo: () => void;
  /** Replace the design as one undoable step. */
  reset: (next: CanvasDesign) => void;
  /** Replace the design and forget the history. */
  start: (next: CanvasDesign) => void;
}

/** The design with undo and redo. `enforce` is read through a ref, so `apply` stays stable for React Flow's handlers. */
export function useCanvasHistory(init: () => CanvasDesign, enforce?: (cd: CanvasDesign) => CanvasDesign): CanvasHistory {
  const [state, dispatch] = React.useReducer(reducer, undefined, () => ({ h: startHistory(init()), arrivals: 0 }));
  const enforceRef = React.useRef(enforce);
  enforceRef.current = enforce;
  const apply = React.useCallback((next: CanvasDesign, key?: string) => dispatch({ type: "apply", next: enforceRef.current ? enforceRef.current(next) : next, key }), []);
  return {
    cd: state.h.present,
    arrivals: state.arrivals,
    canUndo: state.h.past.length > 0,
    canRedo: state.h.future.length > 0,
    apply,
    undo: React.useCallback(() => dispatch({ type: "undo" }), []),
    redo: React.useCallback(() => dispatch({ type: "redo" }), []),
    reset: React.useCallback((next: CanvasDesign) => dispatch({ type: "reset", next }), []),
    start: React.useCallback((next: CanvasDesign) => dispatch({ type: "start", next }), []),
  };
}

