// Where to draw a sequence: actors side by side, messages going down in time.
//
// For protocols and conversations (a TCP handshake, a request through a load
// balancer, two-phase commit), the picture that teaches is the classic
// message-sequence chart: one lifeline per actor, and each message an arrow
// one row below the one before, so "what happens first" reads top to bottom.
//
// As everywhere in the player, the layout is computed once for the whole
// scene: an actor keeps its column and message i keeps its row in every step,
// so the next message simply appears below the last.

import type { GraphNode, StructureState } from "./types";
import { LABEL_PX, NOTE_PX } from "./concepts";

export const MAX_ACTORS = 6;
export const MAX_MESSAGES = 20;

const MARGIN = 16;
const MIN_GAP = 150; // between neighbouring lifelines
const HEAD_TOP = 8;
const ROW = 44; // one message per row
const FIRST_ROW = 34; // below the actor boxes
const SELF_W = 28; // how far a message to oneself loops out
const BOTTOM = 18;

export interface SequenceMessage {
  index: number;
  from: string;
  to: string;
  /** The longest label this message has in any step, for spacing. */
  label: string;
}

export interface SequenceLayout {
  actors: string[];
  /** Centre x of each actor's lifeline. */
  x: Map<string, number>;
  /** Width of each actor's box. */
  boxW: Map<string, number>;
  boxTop: number;
  boxH: number;
  /** y of message row i. */
  rowY: (i: number) => number;
  lifelineEnd: number;
  width: number;
  height: number;
}

function boxWidth(variants: GraphNode[]): number {
  const widths = variants.map((n) => Math.max((n.label ?? n.id).length * LABEL_PX, (n.value ?? "").length * NOTE_PX));
  return Math.min(180, Math.max(84, ...widths.map((w) => w + 28)));
}

/** The width a message label needs, plus room for the arrowhead. */
export const messageRoom = (label: string): number => label.length * NOTE_PX + 34;

export function sequenceLayout(states: (StructureState | undefined)[]): SequenceLayout {
  // Actors in first-seen order; every version of each, for sizing.
  const actors: string[] = [];
  const variants = new Map<string, GraphNode[]>();
  let messages: SequenceMessage[] = [];
  for (const state of states) {
    for (const node of state?.nodes ?? []) {
      if (!variants.has(node.id)) {
        if (actors.length >= MAX_ACTORS) continue;
        actors.push(node.id);
        variants.set(node.id, []);
      }
      variants.get(node.id)!.push(node);
    }
    (state?.edges ?? []).slice(0, MAX_MESSAGES).forEach((e, i) => {
      const label = e.weight ?? "";
      if (!messages[i] || label.length > messages[i].label.length) messages[i] = { index: i, from: e.source, to: e.target, label };
    });
  }
  messages = messages.filter((m) => m && variants.has(m.from) && variants.has(m.to));

  const boxW = new Map(actors.map((a) => [a, boxWidth(variants.get(a)!)]));
  const hasState = actors.some((a) => variants.get(a)!.some((n) => n.value));
  const boxH = hasState ? 50 : 36;

  // Lifelines left to right, each far enough from the last for its box, then
  // pushed further apart until every message label fits between its ends.
  const col = new Map(actors.map((a, i) => [a, i]));
  const gaps = actors.slice(1).map((a, i) => Math.max(MIN_GAP, (boxW.get(actors[i])! + boxW.get(a)!) / 2 + 24));
  // A message to oneself loops to the right, with its label beside the loop.
  const selfRoom = new Map<number, number>();
  for (const m of messages) {
    if (m.from !== m.to) continue;
    const c = col.get(m.from)!;
    selfRoom.set(c, Math.max(selfRoom.get(c) ?? 0, SELF_W + 8 + m.label.length * NOTE_PX + 12));
  }
  selfRoom.forEach((room, c) => {
    if (c < gaps.length) gaps[c] = Math.max(gaps[c], room + 24);
  });
  const spans = messages
    .filter((m) => m.from !== m.to)
    .map((m) => {
      const [p, q] = [col.get(m.from)!, col.get(m.to)!].sort((a, b) => a - b);
      return { p, q, need: messageRoom(m.label) };
    })
    .sort((a, b) => a.q - b.q);
  for (const { p, q, need } of spans) {
    const have = gaps.slice(p, q).reduce((a, g) => a + g, 0);
    // Widen every gap the message crosses by the same share.
    if (have < need) for (let g = p; g < q; g++) gaps[g] += (need - have) / (q - p);
  }

  const x = new Map<string, number>();
  let at = MARGIN + (boxW.get(actors[0]) ?? 0) / 2;
  actors.forEach((a, i) => {
    if (i > 0) at += gaps[i - 1];
    x.set(a, at);
  });
  const last = actors[actors.length - 1];
  const right = actors.length ? Math.max(at + boxW.get(last)! / 2, at + (selfRoom.get(actors.length - 1) ?? 0)) : 0;

  const boxTop = HEAD_TOP;
  const firstRow = boxTop + boxH + FIRST_ROW;
  const rows = Math.max(1, messages.length);
  // A message to oneself is a loop: it needs a little more height below its row.
  const lifelineEnd = firstRow + (rows - 1) * ROW + 26;
  return {
    actors,
    x,
    boxW,
    boxTop,
    boxH,
    rowY: (i) => firstRow + i * ROW,
    lifelineEnd,
    width: right + MARGIN,
    height: lifelineEnd + BOTTOM,
  };
}

/** "#3" -> 3: a highlight naming message 3, or null. */
export function messageIndex(target: string): number | null {
  const m = /^#(\d+)$/.exec(target);
  return m ? Number(m[1]) : null;
}

export const SELF_LOOP = { w: SELF_W, h: 18 };
