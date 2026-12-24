import { describe, expect, it } from "vitest";

import { BATCH_WORDS, evaluate, FACTORS, fillExperts, IDLE_SHARE, makeModel, modelSize, placeWords, PUSHES, routeSentence, routeSteps, SPREADS, STARTS, TOTAL_STEPS, train, WORDS } from "./moe";

describe("one word through the layer", () => {
  it("keeps the two best experts and shares that add up to 1", () => {
    for (const w of WORDS) {
      const last = routeSteps(w).at(-1)!;
      const best = [...w.scores].sort((a, b) => b - a).slice(0, 2);
      expect(last.chosen.map((i) => w.scores[i])).toEqual(best);
      expect(last.shares[0] + last.shares[1]).toBeCloseTo(1, 12);
      expect(last.shares[0]).toBeCloseTo(1 / (1 + Math.exp(best[1] - best[0])), 12);
    }
  });

  it("sends “bank” to experts 4 and 1, 69% and 31%", () => {
    const last = routeSteps(WORDS[1]).at(-1)!;
    expect(last.chosen).toEqual([3, 0]);
    expect(last.shares.map((s) => Math.round(s * 100))).toEqual([69, 31]);
  });
});

describe("the whole sentence", () => {
  it("gives every word 2 experts and leaves experts 7 and 8 with none, as the page says", () => {
    const { picks, load } = routeSentence();
    expect(picks.every((p) => p.length === 2)).toBe(true);
    expect(load).toEqual([2, 2, 1, 2, 2, 1, 0, 0]);
  });
});

describe("the tiny model", () => {
  it("gives the same result in many small pieces as in one go, without changing its input", () => {
    const start = makeModel(4);
    const copy = structuredClone(start);
    let m = start;
    for (let i = 0; i < 8; i++) m = train(m, 0.1, 25);
    expect(m).toEqual(train(start, 0.1, 200));
    expect(start).toEqual(copy);
  });

  // The page states these results in words, so they are checked here.
  it("shares the work and lowers the error with a gentle push, over the page's 30 starts", () => {
    const runs = Array.from({ length: STARTS }, (_, i) => PUSHES.map((p) => evaluate(train(makeModel(i + 1), p.alpha, TOTAL_STEPS))));
    const allBusy = (k: number) => runs.filter((r) => r[k].share.every((s) => s >= IDLE_SHARE)).length;
    expect(allBusy(0)).toBe(0);
    expect(allBusy(1)).toBe(30);
    expect(runs.filter((r) => r[1].loss < r[0].loss).length).toBe(28);
    expect(runs.filter((r) => r[1].loss < r[2].loss).length).toBeGreaterThan(24);
    expect(runs[3].map((r) => r.loss.toFixed(3))).toEqual(["0.212", "0.130", "0.191"]);
  }, 60_000);
});

describe("expert capacity", () => {
  it("counts skipped words and empty places", () => {
    for (const s of SPREADS) expect(s.load.reduce((a, b) => a + b, 0)).toBe(BATCH_WORDS);
    expect(fillExperts([4, 4, 4, 4], 1)).toEqual({ capacity: 4, skipped: 0, empty: 0 });
    expect(fillExperts([6, 4, 4, 2], 1)).toEqual({ capacity: 4, skipped: 2, empty: 2 });
    expect(fillExperts([9, 4, 2, 1], 2)).toEqual({ capacity: 8, skipped: 1, empty: 17 });
  });
});

describe("the falling words", () => {
  it("draws exactly the words, places and skips that are counted", () => {
    for (const { load } of SPREADS) {
      for (const factor of FACTORS) {
        const words = placeWords(load, factor);
        const { capacity, skipped } = fillExperts(load, factor);
        expect(words).toHaveLength(BATCH_WORDS);
        expect(words.filter((w) => w.skip !== null).map((w) => w.skip)).toEqual(Array.from({ length: skipped }, (_, i) => i));
        load.forEach((n, e) => {
          const places = words.filter((w) => w.expert === e && w.place !== null).map((w) => w.place);
          expect(places).toEqual(Array.from({ length: Math.min(n, capacity) }, (_, i) => i));
        });
      }
    }
  });
});

describe("model size", () => {
  it("matches Mixtral's published 47B in total and 13B for each word", () => {
    const m = modelSize(8, 2);
    expect(Math.round(m.total / 1e9)).toBe(47);
    expect(Math.round(m.active / 1e9)).toBe(13);
  });

  it("grows with the experts while the work for each word stays the same", () => {
    expect(modelSize(16, 2).total).toBeGreaterThan(modelSize(8, 2).total);
    expect(modelSize(16, 2).active).toBe(modelSize(8, 2).active);
    expect(modelSize(4, 4).active).toBe(modelSize(4, 4).total);
  });
});
