import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  buildLayerSteps,
  D_FF,
  D_K,
  D_MODEL,
  encoderLayer,
  HEADS,
  layerNorm,
  learningRate,
  makeWeights,
  matmul,
  PAPER_MODELS,
  parameterCount,
  positionalEncoding,
  softmaxRow,
  transpose,
} from "./transformer";

const w = makeWeights();
const sentence = ["the", "cat", "sat", "on", "the", "mat"];
const on = { causal: false, positions: true };

describe("positional encoding", () => {
  it("follows the paper's sine and cosine formula", () => {
    const pe = positionalEncoding(10, 8);
    for (let pos = 0; pos < 10; pos++) {
      for (let i = 0; i < 4; i++) {
        const angle = pos / 10000 ** ((2 * i) / 8);
        expect(pe[pos][2 * i]).toBeCloseTo(Math.sin(angle), 12);
        expect(pe[pos][2 * i + 1]).toBeCloseTo(Math.cos(angle), 12);
      }
    }
    expect(pe[0]).toEqual([0, 1, 0, 1, 0, 1, 0, 1]);
  });

  it("gives every position a different code", () => {
    const pe = positionalEncoding(50);
    const keys = new Set(pe.map((r) => r.map((v) => v.toFixed(6)).join(",")));
    expect(keys.size).toBe(50);
  });
});

describe("one layer", () => {
  it("keeps the shape n × d_model from input to output", () => {
    const t = encoderLayer(sentence, w, on);
    for (const m of [t.x, t.attn, t.norm1, t.ffn, t.out]) {
      expect(m).toHaveLength(sentence.length);
      for (const r of m) expect(r).toHaveLength(D_MODEL);
    }
    expect(t.hidden[0]).toHaveLength(D_FF);
    expect(t.heads).toHaveLength(HEADS);
    expect(t.heads[0].q[0]).toHaveLength(D_K);
  });

  it("each head is plain scaled dot-product attention on its own weights", () => {
    const t = encoderLayer(sentence, w, on);
    t.heads.forEach((h, i) => {
      const q = matmul(t.x, w.wq[i]);
      const k = matmul(t.x, w.wk[i]);
      const v = matmul(t.x, w.wv[i]);
      const weights = matmul(q, transpose(k)).map((r) => softmaxRow(r.map((s) => s / Math.sqrt(D_K))));
      const out = matmul(weights, v);
      out.forEach((r, a) => r.forEach((val, b) => expect(h.out[a][b]).toBeCloseTo(val, 12)));
    });
  });

  it("attention rows add up to 1, and the causal mask hides later words", () => {
    const open = encoderLayer(sentence, w, on);
    const masked = encoderLayer(sentence, w, { ...on, causal: true });
    for (const t of [open, masked]) for (const h of t.heads) for (const r of h.weights) expect(r.reduce((s, v) => s + v, 0)).toBeCloseTo(1, 12);
    for (const h of masked.heads) {
      h.weights.forEach((r, i) => r.forEach((v, j) => j > i && expect(v).toBe(0)));
      expect(h.weights[0][0]).toBe(1); // the first word can only see itself
      expect(h.scores[0][1]).toBe(-Infinity);
    }
  });

  it("Add & Norm leaves every row with mean 0 and variance 1", () => {
    const t = encoderLayer(sentence, w, on);
    for (const m of [t.norm1, t.out]) {
      for (const r of m) {
        const mean = r.reduce((s, v) => s + v, 0) / r.length;
        const variance = r.reduce((s, v) => s + (v - mean) ** 2, 0) / r.length;
        expect(mean).toBeCloseTo(0, 10);
        expect(variance).toBeCloseTo(1, 4);
      }
    }
    expect(layerNorm([[2, 4]])[0][0]).toBeCloseTo(-1, 5);
  });

  it("without positions, shuffling the words only reorders the outputs", () => {
    const perm = [3, 0, 5, 1, 4, 2];
    const off = { causal: false, positions: false };
    const a = encoderLayer(sentence, w, off).out;
    const b = encoderLayer(perm.map((i) => sentence[i]), w, off).out;
    perm.forEach((src, dst) => a[src].forEach((v, j) => expect(b[dst][j]).toBeCloseTo(v, 10)));
    // With positions, word order changes the answer.
    const c = encoderLayer(sentence, w, on).out;
    const d = encoderLayer(perm.map((i) => sentence[i]), w, on).out;
    const diff = perm.reduce((s, src, dst) => s + c[src].reduce((t, v, j) => t + Math.abs(v - d[dst][j]), 0), 0);
    expect(diff).toBeGreaterThan(0.1);
  });

  it("ReLU zeroes negatives in the feed-forward layer", () => {
    const t = encoderLayer(sentence, w, on);
    expect(t.hidden.flat().every((v) => v >= 0)).toBe(true);
    expect(t.hidden.flat().some((v) => v === 0)).toBe(true);
  });

  it("refuses words outside the toy vocabulary", () => {
    expect(() => encoderLayer(["the", "zebra"], w, on)).toThrow(RangeError);
  });
});

describe("the paper's numbers", () => {
  it("counts parameters per layer from the formulas", () => {
    const base = parameterCount(PAPER_MODELS[0]);
    expect(base.attention).toBe(4 * 512 * 512 + 4 * 512);
    expect(base.ffn).toBe(2 * 512 * 2048 + 2048 + 512);
    expect(base.encoderLayer).toBe(3_152_384);
    expect(base.decoderLayer).toBe(4_204_032);
  });

  it("lands close to the 65M and 213M the paper reports", () => {
    const base = parameterCount(PAPER_MODELS[0]).total;
    const big = parameterCount(PAPER_MODELS[1]).total;
    expect(Math.abs(base - 65e6) / 65e6).toBeLessThan(0.05);
    expect(Math.abs(big - 213e6) / 213e6).toBeLessThan(0.02);
  });

  it("the learning rate rises to its peak at the warm-up step, then falls", () => {
    const peak = learningRate(4000);
    expect(peak).toBeCloseTo(512 ** -0.5 * 4000 ** -0.5, 12);
    expect(learningRate(2000)).toBeLessThan(peak);
    expect(learningRate(8000)).toBeLessThan(peak);
    expect(learningRate(2000)).toBeCloseTo(peak / 2, 12); // linear warm-up
    expect(learningRate(16000)).toBeCloseTo(peak / 2, 12); // 1/√step decay
  });
});

describe("the stepper", () => {
  it("walks the layer in order, with and without the mask and positions", () => {
    for (const causal of [false, true]) {
      for (const positions of [false, true]) {
        const steps = buildLayerSteps(sentence, w, { causal, positions });
        assertStepInvariants(steps);
        expect(steps.map((s) => s.phase)).toEqual(["tokens", "embed", "position", "qkv", "scores", "softmax", "mix", "concat", "addnorm1", "ffn", "addnorm2"]);
      }
    }
  });
});
