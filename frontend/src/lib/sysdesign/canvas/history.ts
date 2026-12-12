// Undo and redo for the canvas: a stack of past states and a stack of undone
// ones. States are plain data, so a snapshot is just the object.

export interface History<T> {
  past: T[];
  present: T;
  future: T[];
}

/** How many steps back undo can go. */
export const HISTORY_LIMIT = 100;

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] });

/** Record a new state. Pass `merge` for a change that continues the last one (dragging a block, typing a number), so undo takes it back in one step. */
export function push<T>(h: History<T>, next: T, merge = false): History<T> {
  if (next === h.present) return h;
  if (merge && h.past.length) return { past: h.past, present: next, future: [] };
  return { past: [...h.past, h.present].slice(-HISTORY_LIMIT), present: next, future: [] };
}

export function undo<T>(h: History<T>): History<T> {
  if (!h.past.length) return h;
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
}

export function redo<T>(h: History<T>): History<T> {
  if (!h.future.length) return h;
  return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
}
