import { describe, expect, it } from "vitest";

import {
  allSentences,
  bestSentence,
  buildDecodeSteps,
  END,
  greedyWithPenalty,
  keyOf,
  loopText,
  LOOP_MAX_WORDS,
  MODEL,
  pathText,
  penalise,
} from "./decoding";

const answer = (width: number, alpha: number) => pathText(buildDecodeSteps(width, alpha).at(-1)!.answer!);

describe("the hand-written weather model", () => {
  it("has rows that are probabilities adding up to 1", () => {
    for (const [key, row] of Object.entries(MODEL)) {
      expect(row.every(([, p]) => p > 0 && p <= 1), key).toBe(true);
      expect(row.reduce((s, [, p]) => s + p, 0), key).toBeCloseTo(1, 12);
    }
  });

  it("gives a total probability of 1 across every sentence", () => {
    expect(allSentences().reduce((s, p) => s + p.prob, 0)).toBeCloseTo(1, 12);
  });

  it("tells the page's story", () => {
    // Greedy is short-sighted.
    expect(answer(1, 0)).toBe("very nice.");
    // Width 2 does much better but is not exhaustive.
    expect(answer(2, 0)).toBe("sunny and warm");
    // Width 3 finds the raw best, which is the shortest sentence.
    expect(answer(3, 0)).toBe("cold.");
    expect(pathText(bestSentence(0))).toBe("cold.");
    // Length normalisation prefers the longer, likelier-per-word sentence.
    expect(pathText(bestSentence(1))).toBe("sunny and warm");
    expect(answer(3, 1)).toBe("sunny and warm");
  });
});

describe("beam search steps", () => {
  for (const width of [1, 2, 3, 4]) {
    for (const alpha of [0, 0.5, 1]) {
      it(`width ${width}, alpha ${alpha}: never holds more than ${width} paths and ends finished`, () => {
        const steps = buildDecodeSteps(width, alpha);
        expect(steps[0].phase).toBe("start");
        expect(steps.at(-1)!.phase).toBe("done");
        for (const s of steps) {
          expect(s.beam.length).toBeLessThanOrEqual(width);
          expect(s.explanation.length).toBeGreaterThan(0);
          if (s.phase === "prune") expect(s.beam.length + s.dropped.length).toBe(s.candidates.length);
        }
        expect(steps.at(-1)!.beam.every((p) => p.finished)).toBe(true);
      });
    }
  }

  it("a beam wide enough to keep everything finds the best sentence", () => {
    for (const alpha of [0, 0.5, 1]) expect(keyOf(buildDecodeSteps(50, alpha).at(-1)!.answer!.tokens)).toBe(keyOf(bestSentence(alpha).tokens));
  });
});

describe("repetition penalty", () => {
  it("pushes logits towards less likely, either sign", () => {
    expect(penalise(3, 1.5)).toBe(2);
    expect(penalise(-2, 1.5)).toBe(-3);
    expect(penalise(2, 1)).toBe(2);
  });

  it("greedy without a penalty loops until the cap", () => {
    const { words, looped } = greedyWithPenalty(1);
    expect(looped).toBe(true);
    expect(words.length).toBe(LOOP_MAX_WORDS);
    expect(loopText(words).startsWith("I think that I think that")).toBe(true);
  });

  it("a small penalty breaks the loop", () => {
    const { words, looped } = greedyWithPenalty(1.3);
    expect(looped).toBe(false);
    expect(words.at(-1)!.word).toBe(END);
    expect(loopText(words)).toBe("I think that it is good.");
  });
});
