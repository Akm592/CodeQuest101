import { describe, expect, it } from "vitest";

import { largestWeight, MAX_NEURONS, NEURON_R, networkLayout, weightWidth } from "./network";
import { timelineFrame } from "./timeline";
import { parseScene } from "./validate";
import type { GraphNode, StructureState } from "./types";

const layer = (id: string, label: string): GraphNode => ({ id, label });
const neuron = (l: number, i: number, value?: string): GraphNode => ({ id: `${l}:${i}`, parent: `L${l}`, ...(value ? { value } : {}) });

describe("network layout", () => {
  const net: StructureState = {
    structure: "mlp",
    nodes: [layer("L0", "Input"), layer("L1", "Hidden (ReLU)"), layer("L2", "Output"), neuron(0, 0, "1"), neuron(0, 1, "0"), neuron(1, 0), neuron(1, 1), neuron(1, 2), neuron(2, 0)],
    edges: [{ source: "0:0", target: "1:0", weight: "0.5" }, { source: "0:1", target: "1:2", weight: "-2" }],
  };

  it("puts layers in columns left to right and centres each column", () => {
    const l = networkLayout([net]);
    expect(l.layers).toEqual(["L0", "L1", "L2"]);
    expect(l.columnX.get("L0")!).toBeLessThan(l.columnX.get("L1")!);
    const ys = (layerId: string) => l.neurons.get(layerId)!.map((id) => l.pos.get(id)!.y);
    const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
    expect(mid(ys("L0"))).toBeCloseTo(mid(ys("L1")));
    expect(ys("L2")[0]).toBeCloseTo(mid(ys("L1")));
    // Neurons in a column never touch.
    const h = ys("L1");
    for (let i = 1; i < h.length; i++) expect(h[i] - h[i - 1]).toBeGreaterThan(2 * NEURON_R + 10);
    for (const p of l.pos.values()) {
      expect(p.x - NEURON_R).toBeGreaterThanOrEqual(0);
      expect(p.x + NEURON_R).toBeLessThanOrEqual(l.width);
      expect(p.y + NEURON_R).toBeLessThanOrEqual(l.height);
    }
  });

  it("caps a layer's neurons, and scales connections by weight", () => {
    const big: StructureState = { structure: "m", nodes: [layer("L0", "x"), ...Array.from({ length: 12 }, (_, i) => neuron(0, i))] };
    expect(networkLayout([big]).neurons.get("L0")).toHaveLength(MAX_NEURONS);
    expect(largestWeight([net])).toBe(2);
    expect(weightWidth("-2", 2)).toBeGreaterThan(weightWidth("0.5", 2));
    expect(weightWidth(undefined, 2)).toBeGreaterThan(0);
  });
});

describe("timeline frame", () => {
  const steps: StructureState[] = [
    { structure: "cpu", items: ["P1", "P2"], spans: [{ lane: "P1", start: 0, end: 2, label: "P1" }] },
    { structure: "cpu", items: ["P1", "P2"], spans: [{ lane: "P1", start: 0, end: 2, label: "P1" }, { lane: "P2", start: 2, end: 7, label: "P2" }] },
  ];

  it("fixes the axis over every step, on round ticks", () => {
    const f = timelineFrame(steps);
    expect(f.min).toBe(0);
    expect(f.max).toBeGreaterThanOrEqual(7);
    expect(f.ticks[0]).toBe(0);
    expect(f.ticks[f.ticks.length - 1]).toBe(f.max);
    expect(f.labels).toEqual(["P1", "P2"]);
    expect(f.x(0)).toBeLessThan(f.x(7));
    expect(f.x(f.max)).toBeLessThanOrEqual(f.width);
    expect(f.laneY("P2")).toBeGreaterThan(f.laneY("P1"));
  });

  it("validates spans, keeping their lanes", () => {
    const parsed = parseScene({
      title: "RR",
      summary: "s",
      structures: [{ id: "cpu", type: "timeline", label: "cpu" }],
      steps: [{ title: "t", explanation: "e", states: [{ structure: "cpu", items: ["P1"], spans: [{ lane: "P1", start: 3, end: 1 }, { lane: "P9", start: 0, end: 1 }, { lane: "P1", start: "x", end: 1 }] }] }],
    });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      const state = parsed.value.steps[0].states[0];
      expect(state.spans).toEqual([{ lane: "P1", start: 1, end: 3 }, { lane: "P9", start: 0, end: 1 }]);
      expect(state.items).toEqual(["P1", "P9"]);
    }
  });
});
