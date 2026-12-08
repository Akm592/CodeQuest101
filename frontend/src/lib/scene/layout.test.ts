import { describe, expect, it } from "vitest";

import dijkstra from "./fixtures/dijkstra.json";
import { edgeMatches, graphLayout, NODE_RADIUS, nodeWidth, tangle, treeEdges, treeLayout } from "./layout";
import type { GraphNode, StructureState } from "./types";

const states = (dijkstra as { steps: { states: StructureState[] }[] }).steps.map((s) => s.states.find((st) => st.structure === "g"));

function minGap(positions: Map<string, { x: number; y: number }>): number {
  const ps = [...positions.values()];
  let best = Infinity;
  for (let i = 0; i < ps.length; i++)
    for (let j = i + 1; j < ps.length; j++) best = Math.min(best, Math.hypot(ps[i].x - ps[j].x, ps[i].y - ps[j].y));
  return best;
}

describe("graph layout", () => {
  it("places every node of the scene, apart and inside the box", () => {
    const layout = graphLayout(states);
    expect([...layout.positions.keys()].sort()).toEqual(["A", "B", "C", "D"]);
    expect(minGap(layout.positions)).toBeGreaterThan(NODE_RADIUS * 2.5);
    for (const p of layout.positions.values()) {
      expect(p.x).toBeGreaterThanOrEqual(NODE_RADIUS);
      expect(p.x).toBeLessThanOrEqual(layout.width - NODE_RADIUS);
      expect(p.y).toBeLessThanOrEqual(layout.height - NODE_RADIUS);
    }
  });

  it("is deterministic", () => {
    expect([...graphLayout(states).positions]).toEqual([...graphLayout(states).positions]);
  });

  it("keeps given coordinates in proportion", () => {
    const cities: StructureState = {
      structure: "m",
      nodes: [{ id: "a", x: 0, y: 0 }, { id: "b", x: 10, y: 0 }, { id: "c", x: 10, y: 5 }],
      edges: [],
    };
    const { positions } = graphLayout([cities]);
    const a = positions.get("a")!;
    const b = positions.get("b")!;
    const c = positions.get("c")!;
    expect(b.x - a.x).toBeCloseTo(2 * (c.y - b.y));
    expect(a.y).toBeCloseTo(b.y);
  });

  it("lays a DAG out in layers, sources on top", () => {
    const dag: StructureState = {
      structure: "d",
      nodes: ["0", "1", "2", "3"].map((id) => ({ id })),
      edges: [{ source: "0", target: "1" }, { source: "0", target: "2" }, { source: "1", target: "3" }, { source: "2", target: "3" }],
    };
    const { positions } = graphLayout([dag], { directed: true });
    expect(positions.get("0")!.y).toBeLessThan(positions.get("1")!.y);
    expect(positions.get("1")!.y).toBeCloseTo(positions.get("2")!.y);
    expect(positions.get("3")!.y).toBeGreaterThan(positions.get("1")!.y);
  });
});

describe("tree layout", () => {
  const bst: GraphNode[] = [
    { id: "5" },
    { id: "3", parent: "5", side: "left" },
    { id: "8", parent: "5", side: "right" },
    { id: "9", parent: "8", side: "right" },
  ];

  it("puts left children left and right children right, a level down", () => {
    const { positions } = treeLayout(bst);
    const at = (id: string) => positions.get(id)!;
    expect(at("3").x).toBeLessThan(at("5").x);
    expect(at("8").x).toBeGreaterThan(at("5").x);
    expect(at("9").x).toBeGreaterThan(at("8").x); // a lone right child still sits right
    expect(at("3").y).toBeGreaterThan(at("5").y);
    expect(at("9").y).toBeGreaterThan(at("8").y);
  });

  it("joins each node to its parent", () => {
    expect(treeEdges(bst)).toEqual([
      { source: "5", target: "3" },
      { source: "5", target: "8" },
      { source: "8", target: "9" },
    ]);
  });

  it("survives a parent cycle", () => {
    const { positions } = treeLayout([{ id: "a", parent: "b" }, { id: "b", parent: "a" }]);
    expect(positions.size).toBe(2);
  });
});

describe("edge targets", () => {
  it("match 'u->v', and either way round when undirected", () => {
    const e = { source: "A", target: "B" };
    expect(edgeMatches("A->B", e, true)).toBe(true);
    expect(edgeMatches("B->A", e, true)).toBe(false);
    expect(edgeMatches("B->A", e, false)).toBe(true);
    expect(edgeMatches("A-B", e, false)).toBe(true);
    expect(edgeMatches("A", e, false)).toBe(false);
  });
});

describe("untangling", () => {
  it("draws the Dijkstra diamond without crossing edges", () => {
    const { positions } = graphLayout(states);
    const edges = states[0]!.edges!;
    expect(tangle(positions, edges)).toBeLessThan(1);
  });
});

describe("tree spacing", () => {
  it("never overlaps long labels", () => {
    const nodes = [
      { id: "r", label: "[]" },
      { id: "a", label: "[2]", parent: "r" },
      { id: "b", label: "[3]", parent: "r" },
      { id: "c", label: "[2, 3] (solution)", parent: "a" },
      { id: "d", label: "[2, 5] (pruned)", parent: "a" },
      { id: "e", label: "[3, 5] (pruned)", parent: "b" },
    ];
    const l = treeLayout(nodes);
    const byDepth = new Map<number, { x: number; w: number }[]>();
    for (const n of nodes) {
      const p = l.positions.get(n.id)!;
      const row = byDepth.get(p.y) ?? [];
      row.push({ x: p.x, w: nodeWidth(n.label) });
      byDepth.set(p.y, row);
      expect(p.x - nodeWidth(n.label) / 2).toBeGreaterThanOrEqual(0);
      expect(p.x + nodeWidth(n.label) / 2).toBeLessThanOrEqual(l.width);
    }
    for (const row of byDepth.values()) {
      row.sort((u, v) => u.x - v.x);
      for (let i = 1; i < row.length; i++) expect(row[i].x - row[i].w / 2).toBeGreaterThanOrEqual(row[i - 1].x + row[i - 1].w / 2);
    }
  });
});
