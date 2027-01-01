import { describe, expect, it } from "vitest";

import {
  accuracy,
  adapterChange,
  advance,
  gradients,
  H,
  labelOf,
  layerSteps,
  loraSize,
  makeBase,
  memoryGB,
  type Net,
  netSize,
  patterns,
  plugIn,
  predict,
  RUN_STEPS,
  samples,
  startRun,
  strongest,
  TRAIN_POINTS,
  trained,
  withChange,
} from "./lora";
import { BASE, FULL_CHANGE, NEW_ADAPTER, THIRD_ADAPTER } from "./loraWeights";

const OLD = samples("old", 1000, 11);
const NEW = samples("new", 1000, 12);
const THIRD = samples("third", 1000, 13);
/**
 * Training again on another machine or Node version rounds the last digits
 * differently, and thousands of steps let that grow. So compare what matters:
 * the numbers stay close, and the two networks give the same answers.
 */
const sameNetwork = (a: Net, b: Net) => {
  for (const part of ["w1", "b1", "w2", "b2", "w3", "b3"] as const) a[part].forEach((v, i) => expect(Math.abs(v - b[part][i])).toBeLessThan(0.05));
  const points = [...OLD, ...NEW];
  const agree = points.filter((p) => predict(a, p.x, p.y) > 0.5 === predict(b, p.x, p.y) > 0.5).length;
  expect(agree / points.length).toBeGreaterThan(0.99);
};
const near = (a: number[], b: number[]) => a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 2));

describe("the layer by hand", () => {
  it("adds B·(A·x) to W·x", () => {
    const last = layerSteps()[3];
    near(last.base, [0.8, 0.9, -0.5]);
    expect(last.squeezed).toBeCloseTo(1.5);
    near(last.change!, [1.5, -0.75, 0.3]);
    near(last.out!, [2.3, 0.15, -0.2]);
  });
});

describe("the starting network", () => {
  it("is what training from scratch gives", () => {
    sameNetwork(makeBase(1, 1500), BASE);
  }, 30000);

  it("knows the old task and not the others", () => {
    expect(accuracy(BASE, OLD)).toBeGreaterThan(0.98);
    expect(accuracy(BASE, NEW)).toBeLessThan(0.7);
    expect(accuracy(BASE, THIRD)).toBeLessThan(0.7);
    expect(netSize(BASE)).toBe(697);
    expect(labelOf("old", 0, 0.5)).toBe(1);
  });
});

describe("the gradients", () => {
  it("match the slope of the loss, measured separately by nudging each number", () => {
    const data = samples("new", 30, 5);
    const logit = (n: Net, x: number, y: number) => {
      const h1 = n.b1.map((b, i) => Math.tanh(n.w1[2 * i] * x + n.w1[2 * i + 1] * y + b));
      const h2 = n.b2.map((b, i) => Math.tanh(h1.reduce((s, h, j) => s + n.w2[i * H + j] * h, b)));
      return h2.reduce((s, h, i) => s + n.w3[i] * h, n.b3[0]);
    };
    // log(1 + e^z) without losing digits when the network is very sure.
    const soft = (z: number) => Math.max(z, 0) + Math.log1p(Math.exp(-Math.abs(z)));
    const loss = (n: Net) => data.reduce((s, p) => s + soft(logit(n, p.x, p.y) * (p.label ? -1 : 1)), 0) / data.length;
    const g = gradients(BASE, data);
    for (const part of ["w1", "b1", "w2", "b2", "w3", "b3"] as const)
      BASE[part].forEach((v, i) => {
        const at = (d: number) => loss({ ...BASE, [part]: BASE[part].map((w, j) => (j === i ? v + d : w)) });
        expect(Math.abs((at(1e-5) - at(-1e-5)) / 2e-5 - g[part][i])).toBeLessThan(1e-6);
      });
  });
});

describe("fine-tuning", () => {
  const data = samples("new", TRAIN_POINTS, 101);
  const tune = (method: Parameters<typeof startRun>[1]) => advance(startRun(BASE, method, 1), data, RUN_STEPS);

  it("starts LoRA with no change at all, because B is zero", () => {
    const run = startRun(BASE, { kind: "lora", rank: 4 }, 3);
    expect(adapterChange(run.adapter!).every((v) => v === 0)).toBe(true);
    expect(predict(run.net, 0.3, -0.2)).toBe(predict(BASE, 0.3, -0.2));
  });

  it("gets close to full fine-tuning, closer at a higher rank, and forgets the old task", () => {
    const full = tune({ kind: "full" });
    const scores = [1, 2, 4].map((rank) => accuracy(tune({ kind: "lora", rank }).net, NEW));
    expect(accuracy(full.net, NEW)).toBeGreaterThan(0.95);
    expect(scores[0]).toBeGreaterThan(0.86);
    expect(scores[2]).toBeGreaterThan(scores[0]);
    expect(scores[2]).toBeGreaterThan(0.94);
    expect(accuracy(full.net, OLD)).toBeLessThan(0.75);
  }, 30000);

  it("changes only the adapter: everything else in the network stays frozen", () => {
    const run = tune({ kind: "lora", rank: 2 });
    for (const part of ["w1", "b1", "b2", "w3", "b3"] as const) expect(run.net[part]).toEqual(BASE[part]);
    expect(run.base).toBe(BASE);
    sameNetwork(run.net, plugIn(BASE, NEW_ADAPTER));
  }, 30000);

  it("trains in small ticks exactly as in one go, without touching earlier runs", () => {
    const start = startRun(BASE, { kind: "lora", rank: 1 }, 2);
    const ticks = [1, 2, 3].reduce((r) => advance(r, data, 10), start);
    expect(ticks.net.w2).toEqual(advance(start, data, 30).net.w2);
    expect(start.step).toBe(0);
    expect(start.adapter!.b.every((v) => v === 0)).toBe(true);
  });

  it("counts the numbers it trains", () => {
    expect(trained({ kind: "full" })).toBe(netSize(BASE));
    expect([1, 2, 4].map((rank) => trained({ kind: "lora", rank }))).toEqual([48, 96, 192]);
  });
});

describe("adapters", () => {
  it("each do their own task, and unplugging gives back the same network", () => {
    expect(accuracy(plugIn(BASE, NEW_ADAPTER), NEW)).toBeGreaterThan(0.94);
    expect(accuracy(plugIn(BASE, THIRD_ADAPTER), THIRD)).toBeGreaterThan(0.9);
    expect(plugIn(BASE, null)).toBe(BASE);
  });
});

describe("the strongest patterns", () => {
  const found = patterns(FULL_CHANGE);

  it("rebuild the change exactly when all are kept", () => {
    strongest(found, H).forEach((v, i) => expect(v).toBeCloseTo(FULL_CHANGE[i], 8));
    for (let i = 1; i < H; i++) expect(found.values[i]).toBeLessThanOrEqual(found.values[i - 1]);
  });

  it("do most of the job with only two", () => {
    const score = (k: number) => accuracy(withChange(BASE, strongest(found, k)), NEW);
    expect(score(1)).toBeLessThan(0.8);
    expect(score(2)).toBeGreaterThan(0.92);
    expect(accuracy(withChange(BASE, FULL_CHANGE), NEW) - score(2)).toBeLessThan(0.04);
  });
});

describe("size and memory", () => {
  it("matches the page's example and the papers", () => {
    expect(loraSize(4096, 8)).toEqual({ full: 16777216, lora: 65536, share: 16 / 4096 });
    // QLoRA paper: full 16-bit fine-tuning of a 65B model needs more than 780 GB.
    expect(memoryGB("full", 65)).toBe(780);
    expect(memoryGB("qlora", 65)).toBeLessThan(41);
    expect(memoryGB("lora", 7)).toBeCloseTo(14.2, 1);
  });
});
