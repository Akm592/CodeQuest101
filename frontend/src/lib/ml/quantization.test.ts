import { describe, expect, it } from "vitest";

import { accuracy, samples } from "./lora";
import { BASE } from "./loraWeights";
import { advise, bellBlocks, bitsEach, BLOCK, BLOCK_BITS, blockSteps, codeOf, EVEN, fileGB, FILES, levels, meanError, nearest, NF4, ODD_ONE, ordinaryError, quantize, rowWith, shrinkNet, snap, SPARE_GB, valueOf } from "./quantization";

describe("rounding", () => {
  it("is never off by more than half a step", () => {
    for (const bits of [2, 3, 4, 5, 8])
      for (let v = -1; v <= 1; v += 0.013) expect(Math.abs(snap(v, -1, 1, bits) - v)).toBeLessThanOrEqual(1 / (2 ** bits - 1) + 1e-12);
  });

  it("has 2^bits steps, and snaps to one of them", () => {
    expect(levels(-1, 1, 3)).toHaveLength(8);
    expect(levels(-1, 1, 4).some((l) => Math.abs(l - snap(0.37, -1, 1, 4)) < 1e-12)).toBe(true);
  });

  it("copes with a block where every number is the same", () => {
    expect(quantize([2, 2, 2], 4)).toEqual([2, 2, 2]);
    expect(quantize([1, 2, 3, 4], 2, 1)).toEqual([1, 2, 3, 4]);
  });
});

describe("one block, step by step", () => {
  const steps = blockSteps();
  const last = steps[steps.length - 1];
  const lo = Math.min(...BLOCK);
  const hi = Math.max(...BLOCK);

  it("ends with the codes the Python version prints", () => {
    expect(last.codes).toEqual([8, 0, 8, 15, 2, 7, 4, 12]);
    expect(last.codes).toEqual(BLOCK.map((v) => codeOf(v, lo, hi, BLOCK_BITS)));
  });

  it("turns 0.12 and 0.08 into the same number, as the page says", () => {
    expect(last.codes[0]).toBe(last.codes[2]);
    expect(valueOf(8, lo, hi, BLOCK_BITS)).toBeCloseTo(0.1, 10);
    expect((hi - lo) / 15).toBeCloseTo(0.05, 10);
  });
});

describe("squeezing the trained network", () => {
  const test = samples("old", 2000, 21);
  const score = (bits: number, block: number | null) => accuracy(shrinkNet(BASE, bits, block), test);

  it("hardly changes at 8 bits, and holds at 4", () => {
    expect(accuracy(BASE, test) - score(8, null)).toBeLessThan(0.005);
    expect(accuracy(BASE, test) - score(4, null)).toBeLessThan(0.03);
  });

  it("breaks at 3 bits, unless small blocks have their own scale", () => {
    expect(accuracy(BASE, test) - score(3, null)).toBeGreaterThan(0.05);
    expect(accuracy(BASE, test) - score(3, 8)).toBeLessThan(0.03);
    expect(accuracy(BASE, test) - score(2, 8)).toBeGreaterThan(0.05);
  });
});

describe("one big number", () => {
  const error = (odd: number, block: number) => ordinaryError(rowWith(odd), quantize(rowWith(odd), 4, block));

  it("hurts the others much less in small blocks", () => {
    expect(error(3, 32)).toBeGreaterThan(error(0.2, 32) * 5);
    expect(error(3, 8)).toBeLessThan(error(3, 32) / 4);
    expect(rowWith(3)[ODD_ONE]).toBe(3);
  });

  it("costs more bits in small blocks", () => {
    expect([bitsEach(4, 32), bitsEach(4, 8)]).toEqual([5, 8]);
  });
});

describe("NF4", () => {
  it("has 16 steps in order, with a zero", () => {
    expect(NF4).toHaveLength(16);
    expect([...NF4].sort((a, b) => a - b)).toEqual(NF4);
    expect(NF4).toContain(0);
  });

  it("makes smaller mistakes than even steps on bell-shaped numbers", () => {
    for (const seed of [1, 2, 3, 5]) {
      const numbers = bellBlocks(60, seed);
      const off = (steps: number[]) => meanError(numbers, numbers.map((v) => nearest(v, steps)));
      expect(off(NF4)).toBeLessThan(off(EVEN) * 0.92);
    }
  });
});

describe("real files", () => {
  it("have sizes that follow from their bits", () => {
    const GIB = 1.073741824;
    for (const f of FILES) expect(fileGB(8.03, f.bits) / GIB, f.name).toBeCloseTo(f.size, 1);
  });

  it("show what the page says about the scores", () => {
    const by = Object.fromEntries(FILES.map((f) => [f.name, f]));
    expect(by.Q4_K_M.size / by.F16.size).toBeLessThan(1 / 3);
    expect(by.F16.scores.average - by.Q4_K_M.scores.average).toBeLessThan(0.5);
    expect(by.F16.scores.maths - by.Q3_K_S.scores.maths).toBeGreaterThan(9);
    expect(by.F16.scores.average - by.Q3_K_S.scores.average).toBeCloseTo(3.98, 2);
  });

  it("only suggests files that fit, and the largest of them", () => {
    for (const b of [3, 8, 14, 32, 70])
      for (const m of [8, 12, 16, 24, 48]) {
        const a = advise(b, m);
        const fits = (bits: number) => fileGB(b, bits) + SPARE_GB <= m;
        if (a.kind === "file") {
          expect(fits(a.file.bits)).toBe(true);
          const bigger = FILES[FILES.indexOf(a.file) - 1];
          if (bigger.name !== "F16") expect(fits(bigger.bits)).toBe(false);
        } else expect(fits(4.89)).toBe(false);
      }
    expect(advise(70, 8).kind).toBe("none");
    expect(advise(14, 8).kind).toBe("smaller");
  });
});
