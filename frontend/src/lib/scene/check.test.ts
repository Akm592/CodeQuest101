import { describe, expect, it } from "vitest";

import { checkScene, PANEL_W, repairNote } from "./check";
import type { Scene, SceneStep, StructureSpec } from "./types";

const scene = (structures: StructureSpec[], steps: SceneStep[]): Scene => ({ title: "t", summary: "s", structures, steps });
const step = (title: string, states: SceneStep["states"], extra: Partial<SceneStep> = {}): SceneStep => ({ title, explanation: "e", states, ...extra });
const diagram: StructureSpec = { id: "d", type: "diagram", label: "d" };

describe("layout check", () => {
  const small = [{ id: "a", label: "Attention" }, { id: "b", label: "Add & Norm" }];

  it("passes a tidy scene", () => {
    const s = scene([diagram], [1, 2, 3].map((i) => step(`s${i}`, [{ structure: "d", nodes: small.slice(0, Math.min(i, 2)), edges: [] }], { highlights: [{ structure: "d", target: "a", role: i === 3 ? "found" : "current" }] })));
    expect(checkScene(s)).toEqual([]);
    expect(repairNote(checkScene(s))).toBeNull();
  });

  it("flags a drawing so wide it shrinks to unreadable, with advice", () => {
    const boxes = Array.from({ length: 4 }, (_, i) => ({ id: `r${i}`, label: `Region ${i}` }));
    const inner = boxes.flatMap((r, i) => Array.from({ length: 3 }, (_, j) => ({ id: `${r.id}x${j}`, label: `A fairly long box ${i}${j}`, parent: r.id })));
    const s = scene([diagram], [step("x", [{ structure: "d", nodes: [...boxes, ...inner], edges: boxes.slice(1).map((r, i) => ({ source: boxes[i].id, target: r.id })) }]), step("y", [{ structure: "d", nodes: [...boxes, ...inner], edges: [] }], { code_line: 2 })]);
    const problems = checkScene(s);
    const wide = problems.find((p) => p.message.includes("px wide"));
    expect(wide?.fix).toBe(true);
    expect(wide?.message).toContain(`panel is ${PANEL_W}px`);
    expect(repairNote(problems)).toMatch(/^The program ran, but the picture has problems/);
  });

  it("flags text that spills out of its shape", () => {
    const s = scene(
      [diagram, { id: "t", type: "tree", label: "t" }],
      [step("x", [
        { structure: "d", nodes: [{ id: "o", label: "Output('bank') = [20.8, 15.95] weighted" }] },
        { structure: "t", nodes: [{ id: "r", label: "qs([3, 6, 1, 8, 2, 9, 4])" }, { id: "c", label: "[2, 3] (Solution)", parent: "r" }] },
      ])],
    );
    const messages = checkScene(s).filter((p) => p.fix).map((p) => p.message);
    expect(messages.some((m) => m.startsWith("diagram 'd'") && m.includes("Output('bank')"))).toBe(true);
    // The tree's long label is flagged; "[2, 3] (Solution)" fits its pill and is not.
    const tree = messages.find((m) => m.startsWith("tree 't'"))!;
    expect(tree).toContain("qs([3, 6, 1");
    expect(tree).not.toContain("Solution");
  });

  it("flags highlights on nothing, and repeated pictures, but not a step that moves the code line", () => {
    const states = [{ structure: "d", nodes: small, edges: [{ source: "a", target: "b" }] }];
    const s = scene([diagram], [
      step("1", states, { highlights: [{ structure: "d", target: "a->b", role: "current" }], code_line: 1 }),
      step("2", states, { highlights: [{ structure: "d", target: "a->b", role: "current" }], code_line: 2 }),
      step("3", states, { highlights: [{ structure: "d", target: "zzz", role: "current" }] }),
      step("4", states, { highlights: [{ structure: "d", target: "zzz", role: "current" }] }),
      step("5", states, { highlights: [{ structure: "d", target: "zzz", role: "current" }] }),
    ]);
    const messages = checkScene(s).map((p) => p.message);
    expect(messages.some((m) => m.includes("step 3 highlights 'zzz'"))).toBe(true);
    expect(messages.some((m) => m.startsWith("steps 4, 5 show exactly the same picture"))).toBe(true);
    expect(messages.some((m) => m.includes("step 2 "))).toBe(false);
  });

  it("matches tree edges and undirected graph edges either way round", () => {
    const tree: StructureSpec = { id: "t", type: "tree", label: "t" };
    const graph: StructureSpec = { id: "g", type: "graph", label: "g" };
    const s = scene([tree, graph], [1, 2, 3].map((i) => step(`${i}`, [
      { structure: "t", nodes: [{ id: "r" }, { id: "c", parent: "r" }] },
      { structure: "g", nodes: [{ id: "A" }, { id: "B" }], edges: [{ source: "A", target: "B" }] },
    ], { highlights: [{ structure: "t", target: "r->c", role: "found" }, { structure: "g", target: "B->A", role: "current" }], code_line: i })));
    expect(checkScene(s)).toEqual([]);
  });
});
