import { describe, expect, it } from "vitest";

import { cacheBytesPerToken, cacheGB, fitOnCard, generate, MODELS, PAIRS, PROMPT, readingShare, REPLY, reusedTokens, weightsGB, wordsProcessed } from "./kvCache";

describe("writing a reply", () => {
  const on = generate(true);
  const off = generate(false);

  it("gives exactly the same numbers with and without the cache", () => {
    expect(on.length).toBe(off.length);
    on.forEach((s, i) => {
      expect(s.out).toEqual(off[i].out);
      expect(s.weights).toEqual(off[i].weights);
    });
    expect(on[2].out.some((v) => Math.abs(v) > 0.01)).toBe(true);
  });

  it("makes each key once with the cache, and repeats them without it", () => {
    const last = { on: on[on.length - 1], off: off[off.length - 1] };
    expect([last.on.total, last.on.repeats]).toEqual([8, 0]);
    expect([last.off.total, last.off.repeats]).toEqual([26, 18]);
    expect(wordsProcessed(PROMPT.length, REPLY.length)).toEqual({ with: 8, without: 26 });
  });

  it("covers every word the model can see, once", () => {
    for (const s of [...on, ...off]) {
      expect([...s.cached, ...s.made].sort((a, b) => a - b)).toEqual(Array.from({ length: s.seen }, (_, i) => i));
      if (s.weights.length) expect(s.weights.reduce((a, b) => a + b)).toBeCloseTo(1, 10);
    }
  });
});

describe("words processed", () => {
  it("matches adding up the rounds one by one", () => {
    for (const [p, r] of [[1, 1], [10, 25], [300, 77]]) {
      let without = 0;
      for (let i = 0; i < r; i++) without += p + i;
      expect(wordsProcessed(p, r)).toEqual({ without, with: p + r - 1 });
    }
  });
});

describe("reading and writing", () => {
  it("uses the measured cost ratios", () => {
    expect(readingShare(200, 1, 1).share).toBe(0.5);
    expect(readingShare(1000, 100, 18).write).toBeCloseTo(1670);
  });
});

describe("memory", () => {
  it("matches the vLLM paper: OPT-13B needs 800 KB a token, and 1.6 GB for 2,048", () => {
    const opt = { layers: 40, kvHeads: 40, headDim: 128 };
    expect(cacheBytesPerToken(opt) / 1024).toBe(800);
    expect(cacheGB(opt, 2048)).toBeCloseTo(1.68, 2);
  });

  it("uses model sizes that follow from their config files", () => {
    // vocabulary in and out, then attention, feed-forward and norms in each layer
    const count = (vocab: number, d: number, layers: number, kvHeads: number, ffn: number) => 2 * vocab * d + layers * (2 * d * d + 2 * d * kvHeads * 128 + 3 * d * ffn + 2 * d) + d;
    expect(count(32000, 4096, 32, 32, 11008) / 1e9).toBeCloseTo(MODELS[0].billions, 2);
    expect(count(128256, 4096, 32, 8, 14336) / 1e9).toBeCloseTo(MODELS[1].billions, 2);
    expect(count(128256, 8192, 80, 8, 28672) / 1e9).toBeCloseTo(MODELS[2].billions, 2);
  });

  it("fits as many people as there is room for, and no more", () => {
    for (const m of MODELS)
      for (const card of [24, 80, 320]) {
        const { weights, each, people } = fitOnCard(m, 4096, card);
        if (people) expect(weights + each * people).toBeLessThanOrEqual(card);
        expect(weights + each * (people + 1)).toBeGreaterThan(card);
      }
    expect(fitOnCard(MODELS[2], 4096, 80).people).toBe(0);
  });

  it("can need more room than the model for one long chat", () => {
    expect(cacheGB(MODELS[1], 131072)).toBeGreaterThan(weightsGB(MODELS[1]));
  });
});

describe("reusing the start of a prompt", () => {
  it("counts whole matching blocks only, as the page says", () => {
    const reused = Object.fromEntries(PAIRS.map((p) => [p.id, reusedTokens(p.first, p.next)]));
    expect(reused).toEqual({ question: 16, late: 12, early: 0 });
  });

  it("always leaves something to read", () => {
    expect(reusedTokens(["a", "b", "c", "d"], ["a", "b", "c", "d"])).toBe(0);
    expect(reusedTokens(["a", "b", "c", "d", "e"], ["a", "b", "c", "d", "e"])).toBe(4);
    expect(reusedTokens([], ["a"])).toBe(0);
  });
});
