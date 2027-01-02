// Quantization: storing each number of a model in fewer bits.
//
//  - levels / snap: evenly spaced steps, and the nearest one.
//  - quantize: a list of numbers in blocks, each with its own range, as GGUF
//    files and QLoRA do. Every block keeps its lowest value and its step size.
//  - shrinkNet: the trained network from the LoRA page, with every weight rounded.
//  - blockSteps: one block of 8 numbers, a stage at a time.
//  - NF4: QLoRA's 16 uneven steps (arXiv 2305.14314, Appendix E, and its code).
//  - FILES: sizes from llama.cpp's own table, scores from arXiv 2601.14277.

import { H, type Net } from "./lora";
import { gaussian, seededRng } from "./random";

// ---------------------------------------------------------------------------
// Rounding

/** 2^bits evenly spaced steps, from lo to hi. */
export const levels = (lo: number, hi: number, bits: number): number[] => {
  const top = 2 ** bits - 1;
  return Array.from({ length: top + 1 }, (_, i) => lo + ((hi - lo) * i) / top);
};

/** The number of the nearest step. */
export const codeOf = (v: number, lo: number, hi: number, bits: number): number => (hi === lo ? 0 : Math.round(((v - lo) / (hi - lo)) * (2 ** bits - 1)));
export const valueOf = (code: number, lo: number, hi: number, bits: number): number => lo + ((hi - lo) * code) / (2 ** bits - 1);
export const snap = (v: number, lo: number, hi: number, bits: number): number => valueOf(codeOf(v, lo, hi, bits), lo, hi, bits);

/** Round a list in blocks. Each block uses its own smallest and largest value. */
export function quantize(values: number[], bits: number, block = values.length): number[] {
  const out: number[] = [];
  for (let i = 0; i < values.length; i += block) {
    const part = values.slice(i, i + block);
    const lo = Math.min(...part);
    const hi = Math.max(...part);
    for (const v of part) out.push(snap(v, lo, hi, bits));
  }
  return out;
}

export const meanError = (a: number[], b: number[]): number => a.reduce((s, v, i) => s + Math.abs(v - b[i]), 0) / a.length;

/** Bits for each number, counting two 16-bit numbers stored with every block. */
export const bitsEach = (bits: number, block: number): number => bits + 32 / block;

// ---------------------------------------------------------------------------
// A whole network

/** Every weight rounded. The offsets (b1 to b3) stay exact, as real tools leave small parts alone. */
export function shrinkNet(net: Net, bits: number, block: number | null): Net {
  const q = (w: number[]) => quantize(w, bits, block ?? w.length);
  return { ...net, w1: q(net.w1), w2: q(net.w2), w3: q(net.w3) };
}

export const WEIGHTS = H * 2 + H * H + H;

// ---------------------------------------------------------------------------
// One block, a stage at a time

export const BLOCK = [0.12, -0.3, 0.08, 0.45, -0.22, 0.03, -0.11, 0.29];
export const BLOCK_BITS = 4;

export type BlockPhase = "range" | "steps" | "round" | "store" | "restore";

export interface BlockStep {
  phase: BlockPhase;
  title: string;
  explanation: string;
  /** The number being rounded in this step. */
  active: number | null;
  /** Codes found so far. */
  codes: (number | null)[];
  restored: boolean;
}

const two = (v: number) => v.toFixed(2).replace("-", "−");

export function blockSteps(): BlockStep[] {
  const lo = Math.min(...BLOCK);
  const hi = Math.max(...BLOCK);
  const size = (hi - lo) / (2 ** BLOCK_BITS - 1);
  const codes: (number | null)[] = BLOCK.map(() => null);
  const at = (phase: BlockPhase, title: string, explanation: string, active: number | null = null): BlockStep => ({ phase, title, explanation, active, codes: [...codes], restored: phase === "restore" });
  const steps = [
    at("range", "Find the ends", `The smallest number here is ${two(lo)} and the largest is ${two(hi)}. Everything else lies between them.`),
    at("steps", "Lay out 16 steps", `4 bits can name 16 different things, so there are 16 steps, numbered 0 to 15. They are ${two(size)} apart.`),
  ];
  BLOCK.forEach((v, i) => {
    codes[i] = codeOf(v, lo, hi, BLOCK_BITS);
    const exact = ((v - lo) / size).toFixed(1);
    steps.push(at("round", `Round ${two(v)}`, `It sits ${exact} steps from the left end. The nearest step is number ${codes[i]}.`, i));
  });
  steps.push(
    at("store", "Store the step numbers", "Only the 8 step numbers are kept, in 4 bits each, plus two full numbers for the whole block: where the steps start, and how far apart they are."),
    at("restore", "Turn them back", `To use the block, start at ${two(lo)} and add ${two(size)} for each step. The answers are close, not exact. Look at 0.12 and 0.08: they have become the same number.`),
  );
  return steps;
}

// ---------------------------------------------------------------------------
// One big number in a row of small ones

export const ODD_ONE = 13;
const ROW = (() => {
  const rng = seededRng(3);
  return Array.from({ length: 32 }, () => gaussian(rng) * 0.1);
})();

/** 32 small numbers, with one replaced by something bigger. */
export const rowWith = (odd: number): number[] => ROW.map((v, i) => (i === ODD_ONE ? odd : v));

/** Average rounding error of the ordinary numbers, leaving out the odd one. */
export function ordinaryError(row: number[], rounded: number[]): number {
  const keep = (_: number, i: number) => i !== ODD_ONE;
  return meanError(row.filter(keep), rounded.filter(keep));
}

// ---------------------------------------------------------------------------
// Steps placed where the numbers are

/** QLoRA's 4-bit NormalFloat: closer together near zero, where most weights are. */
export const NF4 = [
  -1, -0.6961928, -0.52507305, -0.39491749, -0.28444138, -0.18477343, -0.09105004, 0, 0.0795803, 0.1609375, 0.2461123, 0.33791524, 0.44070983, 0.56266755, 0.72295684, 1,
];
export const EVEN = levels(-1, 1, 4);
export const nearest = (v: number, steps: number[]): number => steps.reduce((best, s) => (Math.abs(s - v) < Math.abs(best - v) ? s : best));

/** Blocks of 64 bell-curve numbers, each divided by its largest. */
export function bellBlocks(blocks: number, seed: number): number[] {
  const rng = seededRng(seed);
  return Array.from({ length: blocks }, () => {
    const part = Array.from({ length: 64 }, () => gaussian(rng));
    const top = Math.max(...part.map(Math.abs));
    return part.map((v) => v / top);
  }).flat();
}

// ---------------------------------------------------------------------------
// Real files

export interface ModelFile {
  name: string;
  /** Bits for each number, measured over the whole file. */
  bits: number;
  /** Llama 3.1 8B, in GiB. */
  size: number;
  /** Scores out of 100: the average of five tests, grade-school maths, and general knowledge. */
  scores: { average: number; maths: number; knowledge: number };
}

/** Llama 3.1 8B. Sizes: llama.cpp's quantize README. Scores: arXiv 2601.14277 (GSM8K, MMLU, and their average with HellaSwag, IFEval and TruthfulQA). */
export const FILES: ModelFile[] = [
  { name: "F16", bits: 16, size: 14.96, scores: { average: 69.47, maths: 77.63, knowledge: 63.5 } },
  { name: "Q8_0", bits: 8.5, size: 7.95, scores: { average: 69.41, maths: 77.48, knowledge: 63.43 } },
  { name: "Q6_K", bits: 6.56, size: 6.14, scores: { average: 69.23, maths: 78.17, knowledge: 63.17 } },
  { name: "Q5_K_M", bits: 5.7, size: 5.33, scores: { average: 69.36, maths: 78.54, knowledge: 62.8 } },
  { name: "Q4_K_M", bits: 4.89, size: 4.58, scores: { average: 69.15, maths: 77.41, knowledge: 62.43 } },
  { name: "Q3_K_M", bits: 4, size: 3.74, scores: { average: 68.07, maths: 73.16, knowledge: 62.01 } },
  { name: "Q3_K_S", bits: 3.64, size: 3.41, scores: { average: 65.49, maths: 68.31, knowledge: 59.31 } },
];

/** Room left for the KV cache and everything else. A rough allowance. */
export const SPARE_GB = 2;
export const fileGB = (billions: number, bits: number): number => (billions * bits) / 8;

export type Advice = { kind: "file"; file: ModelFile } | { kind: "smaller" } | { kind: "none" };

/** The largest file that fits, from Q8 down to Q4. Below 4 bits, a smaller model is the better bet. */
export function advise(billions: number, memory: number): Advice {
  const fits = (f: ModelFile) => fileGB(billions, f.bits) + SPARE_GB <= memory;
  const good = FILES.filter((f) => f.bits < 16 && f.bits > 4.5).find(fits);
  if (good) return { kind: "file", file: good };
  return FILES.some((f) => fileGB(billions, f.bits) <= memory) ? { kind: "smaller" } : { kind: "none" };
}
