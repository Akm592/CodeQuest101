import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  analogy,
  ANALOGIES,
  buildNeighbourSteps,
  cosineSimilarity,
  DIMS,
  neighbours,
  pca2,
  REAL_DIMS,
  realPoints,
  TOY,
  toyVector,
} from "./embeddings";

describe("the toy vocabulary", () => {
  it("has one value per named dimension, and no two words share a vector", () => {
    for (const t of TOY) expect(t.v).toHaveLength(DIMS.length);
    expect(new Set(TOY.map((t) => t.v.join(","))).size).toBe(TOY.length);
  });

  it("puts each word's nearest neighbour in its own group", () => {
    for (const t of TOY) {
      const best = neighbours(t.v, TOY, [t.word])[0];
      expect(TOY.find((x) => x.word === best.word)!.group, t.word).toBe(t.group);
    }
  });

  it("solves the page's analogies", () => {
    const expected = ["queen", "princess", "kitten", "king"];
    ANALOGIES.forEach(([a, b, c], i) => expect(analogy(a, b, c).ranked[0].word).toBe(expected[i]));
  });

  it("refuses unknown words", () => {
    expect(() => toyVector("zebra")).toThrow(RangeError);
  });
});

describe("cosine similarity", () => {
  it("ignores length and is 1, 0 and −1 for same, perpendicular and opposite", () => {
    expect(cosineSimilarity([1, 2], [3, 6])).toBeCloseTo(1, 12);
    expect(cosineSimilarity([1, 0], [0, 5])).toBeCloseTo(0, 12);
    expect(cosineSimilarity([1, 1], [-2, -2])).toBeCloseTo(-1, 12);
  });
});

describe("projection to 2-D", () => {
  it("finds the obvious direction on a stretched cloud, and orders the two axes", () => {
    const pts = Array.from({ length: 20 }, (_, i) => [i, 0.1 * ((i * 7) % 5), 0]);
    const p = pca2(pts);
    expect(Math.abs(p.axes[0][0])).toBeGreaterThan(0.99);
    expect(p.explained[0]).toBeGreaterThan(p.explained[1]);
    expect(p.explained[0] + p.explained[1]).toBeLessThanOrEqual(1 + 1e-9);
  });

  it("returns perpendicular unit axes on the real vectors", () => {
    const p = pca2(realPoints().filter((r) => r.kind === "passage").map((r) => r.v));
    const [a, b] = p.axes;
    expect(Math.hypot(...a)).toBeCloseTo(1, 9);
    expect(Math.hypot(...b)).toBeCloseTo(1, 9);
    expect(a.reduce((s, v, i) => s + v * b[i], 0)).toBeCloseTo(0, 6);
  });
});

describe("the real MiniLM vectors", () => {
  const pts = realPoints();
  const passages = pts.filter((p) => p.kind === "passage");

  it("are 384 numbers long and normalised", () => {
    for (const p of pts) {
      expect(p.v).toHaveLength(REAL_DIMS);
      expect(Math.hypot(...p.v)).toBeCloseTo(1, 4);
    }
    expect(passages).toHaveLength(12);
  });

  it("are closer within a topic than across topics, on average", () => {
    let within = 0;
    let wn = 0;
    let across = 0;
    let an = 0;
    passages.forEach((a, i) =>
      passages.slice(i + 1).forEach((b) => {
        const s = cosineSimilarity(a.v, b.v);
        if (a.topic === b.topic) {
          within += s;
          wn++;
        } else {
          across += s;
          an++;
        }
      }),
    );
    expect(within / wn).toBeGreaterThan(across / an);
  });

  it("match the paraphrased question to the returns passage the page names", () => {
    const q = pts.find((p) => p.id === "paraphrase")!;
    const best = [...passages].sort((a, b) => cosineSimilarity(q.v, b.v) - cosineSimilarity(q.v, a.v))[0];
    expect(best.topic).toBe("returns");
  });
});

describe("the stepper", () => {
  it("compares the word with every other word, then ranks them", () => {
    for (const t of TOY) {
      const steps = buildNeighbourSteps(t.word);
      assertStepInvariants(steps);
      expect(steps.filter((s) => s.phase === "compare")).toHaveLength(TOY.length - 1);
      expect(steps.at(-1)!.phase).toBe("rank");
    }
  });
});
