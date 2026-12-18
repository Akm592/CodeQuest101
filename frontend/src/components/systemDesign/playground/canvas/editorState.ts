// State shared by the canvas editor and the pages that use it: the design's
// undo history, the selection, and a few constants. Kept apart from the
// components so React's fast refresh works on them.

import * as React from "react";

import { push, redo, startHistory, undo, type History } from "../../../../lib/sysdesign/canvas/history";
import type { CanvasDesign } from "../../../../lib/sysdesign/canvas/model";

/** Never zoom in past 100% when fitting, or a small design fills the canvas with giant blocks. */
export const FIT_VIEW = { padding: 0.15, maxZoom: 1, duration: 300 };

export const toolBtn = "glass-pill glass-hover inline-flex min-h-9 items-center gap-1.5 px-3 text-sm text-foreground disabled:opacity-50";

export type Selected = { type: "node" | "link"; id: string } | null;

// ---------------------------------------------------------------------------
// History: every edit is undoable; edits with the same key fold into one step.

type Action = { type: "apply"; next: CanvasDesign; key?: string } | { type: "undo" } | { type: "redo" } | { type: "reset"; next: CanvasDesign } | { type: "start"; next: CanvasDesign };

function reducer(state: { h: History<CanvasDesign>; lastKey?: string }, a: Action) {
  switch (a.type) {
    case "apply":
      return { h: push(state.h, a.next, !!a.key && a.key === state.lastKey), lastKey: a.key };
    case "undo":
      return { h: undo(state.h) };
    case "redo":
      return { h: redo(state.h) };
    case "reset":
      return { h: push(state.h, a.next) };
    // A new challenge or problem starts a new history, so undo can't step back into a design that breaks its rules.
    case "start":
      return { h: startHistory(a.next) };
  }
}

export interface CanvasHistory {
  cd: CanvasDesign;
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
  const [state, dispatch] = React.useReducer(reducer, undefined, () => ({ h: startHistory(init()) }));
  const enforceRef = React.useRef(enforce);
  enforceRef.current = enforce;
  const apply = React.useCallback((next: CanvasDesign, key?: string) => dispatch({ type: "apply", next: enforceRef.current ? enforceRef.current(next) : next, key }), []);
  return {
    cd: state.h.present,
    canUndo: state.h.past.length > 0,
    canRedo: state.h.future.length > 0,
    apply,
    undo: React.useCallback(() => dispatch({ type: "undo" }), []),
    redo: React.useCallback(() => dispatch({ type: "redo" }), []),
    reset: React.useCallback((next: CanvasDesign) => dispatch({ type: "reset", next }), []),
    start: React.useCallback((next: CanvasDesign) => dispatch({ type: "start", next }), []),
  };
}

