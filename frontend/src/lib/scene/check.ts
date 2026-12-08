// A deterministic look at a scene before the learner sees it.
//
// Research on generated teaching animations (TheoremExplainAgent, OmniManim)
// keeps finding the same thing: models get the idea right and the geometry
// wrong, and they can't see their own output. Here the app measures the
// picture with the same layout code the renderers use, and reports what a
// learner would notice: a drawing shrunk until its text is unreadable, text
// spilling out of its box, a highlight on nothing, steps that show the same
// picture twice. Problems the model can fix (`fix`) go back to it through the
// repair loop; the rest are only notes.

import { diagramLayout, labelLines, LABEL_PX } from "./concepts";
import { edgeMatches, nodeWidth, treeEdges, treeLayout } from "./layout";
import { networkLayout } from "./network";
import { sequenceLayout } from "./sequence";
import type { Scene, StructureSpec, StructureState } from "./types";

/** About how wide the player's drawing area is on a laptop. */
export const PANEL_W = 656;
/** Below this, 11px text is drawn at under 8px. */
export const MIN_SCALE = 0.72;

export interface Problem {
  message: string;
  /** Something the model can change in its program; otherwise only a note. */
  fix: boolean;
}

const statesOf = (scene: Scene, id: string): (StructureState | undefined)[] =>
  scene.steps.map((step) => step.states.find((s) => s.structure === id));

/** How wide the structure is drawn, for the pieces whose width depends on the content. */
function drawnWidth(spec: StructureSpec, states: (StructureState | undefined)[]): number | null {
  switch (spec.type) {
    case "diagram":
      return diagramLayout(states).width;
    case "sequence":
      return sequenceLayout(states).width;
    case "network":
      return networkLayout(states).width;
    case "tree":
      return Math.max(0, ...states.map((s) => treeLayout(s?.nodes ?? []).width));
    default:
      return null;
  }
}

const quote = (s: string) => `"${s.length > 30 ? s.slice(0, 29) + "…" : s}"`;

function checkStructure(spec: StructureSpec, states: (StructureState | undefined)[], out: Problem[]): void {
  const name = `'${spec.id}'`;
  const present = states.filter((s): s is StructureState => s !== undefined);

  const width = drawnWidth(spec, states);
  if (width !== null && width > PANEL_W && PANEL_W / width < MIN_SCALE) {
    const advice: Record<string, string> = {
      diagram: "put fewer boxes side by side (a long chain of 5+ stages is drawn top to bottom by itself), or shorten labels and notes",
      sequence: "use fewer actors or shorter message labels",
      network: "use fewer layers",
      tree: "show fewer nodes per level (prune more, or use a smaller example) and shorter node labels",
    };
    out.push({
      fix: true,
      message: `${spec.type} ${name} is ${Math.round(width)}px wide but the panel is ${PANEL_W}px, so it shrinks to ${Math.round((100 * PANEL_W) / width)}% and its text becomes hard to read: ${advice[spec.type]}.`,
    });
  }

  // Text that spills out of the shape it sits in.
  const longLabels = new Set<string>();
  for (const s of present) {
    for (const n of s.nodes ?? []) {
      if (spec.type === "diagram") {
        for (const line of labelLines(n)) if (line.length * LABEL_PX + 28 > 240) longLabels.add(line);
      } else if (spec.type === "tree" || spec.type === "graph") {
        // 13px monospace is about 7.8px a character; a pill stops growing at nodeWidth's cap.
        const text = n.label ?? n.id;
        if (text.length * 7.8 + 4 > nodeWidth(text)) longLabels.add(text);
      } else if (spec.type === "network" && n.parent !== undefined && (n.value ?? "").length > 5) {
        out.push({ fix: true, message: `network ${name}: the value ${quote(n.value!)} of a neuron doesn't fit inside it: round shown values (round(v, 2)).` });
        return;
      }
    }
  }
  if (longLabels.size > 0) {
    const where = spec.type === "diagram" ? "box labels" : "node labels";
    out.push({
      fix: true,
      message: `${spec.type} ${name}: ${[...longLabels].slice(0, 3).map(quote).join(", ")} ${longLabels.size === 1 ? "is" : "are"} too long for ${where} and spill out of their shapes: shorten them${spec.type === "diagram" ? ' (or split a label over two lines with "\\n", or move detail into the note)' : " (put detail in the node's value or the explanation)"}.`,
    });
  }

  // Declared, never drawn.
  const empty = (s: StructureState) =>
    !(s.items?.length || s.entries?.length || s.rows?.length || s.nodes?.length || s.series?.length || s.spans?.length);
  if (spec.type !== "variables" && present.length > 0 && present.every(empty)) {
    out.push({ fix: true, message: `${spec.type} ${name} stays empty in every step: fill it, or don't register it.` });
  }
}

/** Ids a highlight or pointer can name in a state, beyond indices and keys. */
function targetsOf(spec: StructureSpec, s: StructureState | undefined): ((t: string) => boolean) | null {
  if (!s) return () => false;
  const nodes = new Set((s.nodes ?? []).map((n) => n.id));
  // Edges as the renderers match them: a tree's come from its parents; an undirected graph's either way round.
  const edges = spec.type === "tree" ? treeEdges(s.nodes ?? []) : (s.edges ?? []);
  const directed = spec.type !== "graph" && spec.type !== "tree" ? true : spec.type === "tree" ? false : !!spec.directed;
  const arrow = (t: string) => edges.some((e) => edgeMatches(t, e, directed));
  const index = (t: string, length: number) => /^\d+$/.test(t) && Number(t) < length;
  switch (spec.type) {
    case "graph":
    case "tree":
    case "diagram":
    case "network":
      return (t) => nodes.has(t) || arrow(t);
    case "sequence":
      return (t) => nodes.has(t) || (/^#\d+$/.test(t) && Number(t.slice(1)) < (s.edges ?? []).length);
    case "timeline":
      return (t) => (s.items ?? []).includes(t) || (/^#\d+$/.test(t) && Number(t.slice(1)) < (s.spans ?? []).length);
    case "hashmap":
      return (t) => (s.entries ?? []).some((e) => e.key === t);
    case "array":
    case "bars":
    case "stack":
    case "queue":
    case "linked_list":
    case "set":
      return (t) => index(t, (s.items ?? []).length);
    default:
      return null; // grids, boards, charts, variables: the renderer reads these itself
  }
}

// The code line is part of the picture: moving it is a step the learner sees.
const fingerprint = (step: Scene["steps"][number]) =>
  JSON.stringify([step.states, step.highlights ?? [], step.pointers ?? [], step.variables ?? [], step.code_line ?? null]);

export function checkScene(scene: Scene): Problem[] {
  const out: Problem[] = [];
  for (const spec of scene.structures) checkStructure(spec, statesOf(scene, spec.id), out);

  // Highlights that land on nothing are silently not drawn: the explanation then points at nothing.
  const specs = new Map(scene.structures.map((s) => [s.id, s]));
  const missed: string[] = [];
  scene.steps.forEach((step, i) => {
    for (const h of step.highlights ?? []) {
      const spec = specs.get(h.structure);
      const has = spec && targetsOf(spec, step.states.find((s) => s.structure === h.structure));
      if (has && !has(h.target)) missed.push(`step ${i + 1} highlights '${h.target}' in '${h.structure}', which isn't there then`);
    }
  });
  if (missed.length) out.push({ fix: true, message: `${missed.slice(0, 3).join("; ")}${missed.length > 3 ? ` (and ${missed.length - 3} more)` : ""}.` });

  // Two steps in a row with the same picture: the learner clicks and nothing happens.
  const same: number[] = [];
  for (let i = 1; i < scene.steps.length; i++) if (fingerprint(scene.steps[i]) === fingerprint(scene.steps[i - 1])) same.push(i + 1);
  if (same.length) {
    out.push({
      fix: same.length >= 2,
      message: `step${same.length > 1 ? "s" : ""} ${same.join(", ")} show${same.length > 1 ? "" : "s"} exactly the same picture as the step before: change something visible in each step (a highlight, a value, a new part), or merge them.`,
    });
  }

  if (scene.steps.length < 3) out.push({ fix: false, message: `only ${scene.steps.length} step(s): the idea may not build up.` });
  return out;
}

/** The problems the model should fix, as the repair request's error text; null if there are none. */
export function repairNote(problems: Problem[]): string | null {
  const fixes = problems.filter((p) => p.fix);
  if (fixes.length === 0) return null;
  return (
    "The program ran, but the picture has problems a learner would see:\n" +
    fixes.map((p) => `- ${p.message}`).join("\n") +
    "\nChange the program to fix them. Keep the same idea, example and steps otherwise."
  );
}
