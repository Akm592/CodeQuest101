import { describe, expect, it } from "vitest";

import { blockers, chartFrame, contains, diagramLayout, exitPoint, parsePoint, routeArrow, tickLabel, wrapNote, yFraction, type Rect } from "./concepts";
import { parseScene } from "./validate";
import type { GraphEdge, GraphNode, StructureState } from "./types";

const state = (nodes: GraphNode[], edges: GraphEdge[] = []): StructureState => ({ structure: "d", nodes, edges });
const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe("diagram layout", () => {
  const classes = [
    state([{ id: "NP", value: "answers checkable fast" }, { id: "P", parent: "NP" }]),
    state(
      [
        { id: "NP", value: "answers checkable fast" },
        { id: "P", parent: "NP", value: "solvable fast" },
        { id: "NPC", label: "NP-complete", parent: "NP" },
        { id: "SAT", parent: "NPC" },
        { id: "NPH", label: "NP-hard" },
      ],
      [{ source: "NPC", target: "NPH", weight: "are also" }],
    ),
  ];

  it("puts every box inside its region, and siblings never overlap", () => {
    const l = diagramLayout(classes);
    const box = (id: string) => l.boxes.get(id)!;
    expect(contains(box("NP"), box("P"))).toBe(true);
    expect(contains(box("NP"), box("NPC"))).toBe(true);
    expect(contains(box("NPC"), box("SAT"))).toBe(true);
    expect(contains(box("NP"), box("NPH"))).toBe(false);
    expect(overlaps(box("P"), box("NPC"))).toBe(false);
    expect(overlaps(box("NP"), box("NPH"))).toBe(false);
    expect([...l.regions].sort()).toEqual(["NP", "NPC"]);
    expect(l.depth.get("SAT")).toBe(2);
    for (const r of l.boxes.values()) {
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(l.width);
      expect(r.y + r.h).toBeLessThanOrEqual(l.height);
    }
  });

  it("is laid out once over every step, so a box never moves", () => {
    const whole = diagramLayout(classes);
    expect(diagramLayout([classes[1], classes[0]]).boxes.get("NP")).toEqual(whole.boxes.get("NP"));
    expect(whole.boxes.has("NPH")).toBe(true);
  });

  it("reads a chain of arrows left to right, lifting arrows from inside regions", () => {
    const l = diagramLayout([
      state(
        [{ id: "A" }, { id: "B" }, { id: "C" }, { id: "inner", parent: "C" }],
        [
          { source: "B", target: "inner" },
          { source: "A", target: "B" },
        ],
      ),
    ]);
    const x = (id: string) => l.boxes.get(id)!.x;
    expect(x("A")).toBeLessThan(x("B"));
    expect(x("B")).toBeLessThan(x("C"));
  });

  it("survives a box inside itself and a cycle of arrows", () => {
    const l = diagramLayout([
      state(
        [
          { id: "A", parent: "B" },
          { id: "B", parent: "A" },
          { id: "C" },
        ],
        [
          { source: "A", target: "C" },
          { source: "C", target: "A" },
        ],
      ),
    ]);
    expect(l.boxes.size).toBe(3);
    for (const r of l.boxes.values()) expect(Number.isFinite(r.x + r.y + r.w + r.h)).toBe(true);
  });

  it("arcs a skip connection over the box it would cross, with room above", () => {
    const chain = state(
      [{ id: "in", label: "Input X\n(3 x d)" }, { id: "attn", label: "Attention" }, { id: "add", label: "Add & Norm" }],
      [
        { source: "in", target: "attn" },
        { source: "attn", target: "add" },
        { source: "in", target: "add", weight: "residual" },
      ],
    );
    const l = diagramLayout([chain]);
    const box = (id: string) => l.boxes.get(id)!;
    expect(box("in").h).toBeGreaterThan(box("attn").h); // two label lines
    expect(blockers(box("in"), box("add"), [box("attn")])).toHaveLength(1);
    const route = routeArrow(box("in"), box("add"), [box("attn")], { x: 0, y: 0 }, { x: 0, y: 0 });
    expect(route.d).toContain("Q");
    expect(route.label.y).toBeGreaterThan(0); // the arc and its label stay inside the drawing
    expect(route.label.y).toBeLessThan(box("attn").y);
    const straight = routeArrow(box("in"), box("attn"), [box("add")], { x: 1, y: 1 }, { x: 9, y: 1 });
    expect(straight.d).not.toContain("Q");
  });

  it("runs a long chain downwards, with skip connections arcing round the right", () => {
    const ids = ["in", "attn", "add1", "ffn", "add2", "out"];
    const chain = state(
      ids.map((id) => ({ id })),
      [
        ...ids.slice(1).map((id, i) => ({ source: ids[i], target: id })),
        { source: "in", target: "add1", weight: "residual" },
        { source: "add1", target: "add2", weight: "residual" },
      ],
    );
    const l = diagramLayout([chain]);
    const box = (id: string) => l.boxes.get(id)!;
    // Top to bottom, one stage per row, none overlapping.
    for (let i = 1; i < ids.length; i++) expect(box(ids[i]).y).toBeGreaterThan(box(ids[i - 1]).y + box(ids[i - 1]).h);
    expect(l.height).toBeGreaterThan(l.width);
    const route = routeArrow(box("in"), box("add1"), [box("attn")], { x: 0, y: 0 }, { x: 0, y: 0 });
    expect(route.d).toContain("Q");
    expect(route.anchor).toBe("start");
    // The arc and its label stay right of the stage it skips, and inside the drawing.
    expect(route.label.x).toBeGreaterThan(box("attn").x + box("attn").w);
    expect(route.label.x + "residual".length * 6.3).toBeLessThanOrEqual(l.width);
    // Labels on downward arrows sit beside them.
    const down = routeArrow(box("in"), box("attn"), [], { x: 50, y: 40 }, { x: 50, y: 100 });
    expect(down.anchor).toBe("start");
    expect(down.label.x).toBeGreaterThan(50);
  });

  it("keeps a short chain left to right", () => {
    const l = diagramLayout([state([{ id: "a" }, { id: "b" }, { id: "c" }], [{ source: "a", target: "b" }, { source: "b", target: "c" }])]);
    expect(l.boxes.get("b")!.x).toBeGreaterThan(l.boxes.get("a")!.x);
    expect(l.boxes.get("b")!.y).toBe(l.boxes.get("a")!.y);
  });

  it("starts an arrow on the box outline", () => {
    const a = { x: 0, y: 0, w: 100, h: 40 };
    const b = { x: 200, y: 0, w: 100, h: 40 };
    expect(exitPoint(a, b)).toEqual({ x: 100, y: 20 });
  });

  it("wraps long notes into at most three lines", () => {
    expect(wrapNote("solvable in polynomial time by a deterministic machine, the easy ones")).toHaveLength(3);
    expect(wrapNote(undefined)).toEqual([]);
  });
});

describe("chart scaling", () => {
  const growth: StructureState = {
    structure: "g",
    items: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
    series: [
      { name: "n", values: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"] },
      { name: "2^n", values: ["2", "4", "8", "16", "32", "64", "128", "256", "512", "1024"] },
    ],
  };

  it("fixes a linear axis over every step, from zero to a round top", () => {
    const early: StructureState = { ...growth, series: [{ name: "n", values: ["1", "2"] }] };
    const f = chartFrame([early, growth], false);
    expect(f.min).toBe(0);
    expect(f.max).toBeGreaterThanOrEqual(1024);
    expect(f.ticks[0]).toBe(0);
    expect(f.ticks.at(-1)).toBe(f.max);
    expect(f.x).toHaveLength(10);
    expect(yFraction(f, 0)).toBe(0);
    expect(yFraction(f, f.max)).toBe(1);
  });

  it("puts a log axis on powers of ten", () => {
    const f = chartFrame([growth], true);
    expect(f.min).toBe(1);
    expect(f.max).toBe(10000);
    expect(f.ticks).toEqual([1, 10, 100, 1000, 10000]);
    expect(yFraction(f, 100)).toBeCloseTo(0.5);
  });

  it("labels ticks compactly and finds highlighted points", () => {
    expect(tickLabel(1024)).toBe("1024");
    expect(tickLabel(1_048_576)).toBe("1.05M");
    expect(tickLabel(20000)).toBe("20k");
    expect(parsePoint("2^n@9", growth.series!)).toEqual({ name: "2^n", index: 9 });
    expect(parsePoint("2^n@10", growth.series!)).toBeNull();
    expect(parsePoint("n^2@1", growth.series!)).toBeNull();
  });
});

describe("parsing concept scenes", () => {
  const scene = (states: unknown[], structures: unknown[]) => ({
    title: "t",
    summary: "s",
    structures,
    steps: [{ title: "a", explanation: "b", states }],
  });

  it("accepts a diagram and a log-scale chart", () => {
    const parsed = parseScene(
      scene(
        [
          { structure: "d", nodes: [{ id: "NP" }, { id: "P", parent: "NP" }], edges: [{ source: "P", target: "NP", weight: "inside" }] },
          { structure: "c", items: [1, 2], series: [{ name: "n", values: [1, 2] }] },
        ],
        [
          { id: "d", type: "diagram", label: "classes" },
          { id: "c", type: "chart", label: "growth", scale: "log" },
        ],
      ),
    );
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.structures[1].scale).toBe("log");
    expect(parsed.value.steps[0].states[0].edges).toHaveLength(1);
    expect(parsed.value.steps[0].states[1].series).toEqual([{ name: "n", values: ["1", "2"] }]);
  });

  it("rejects a chart line that isn't numbers", () => {
    const parsed = parseScene(
      scene([{ structure: "c", items: ["1"], series: [{ name: "n", values: ["lots"] }] }], [{ id: "c", type: "chart", label: "c" }]),
    );
    expect(parsed).toEqual({ ok: false, error: 'Step 1: the chart\'s line "n" holds a value that isn\'t a number.' });
  });
});
