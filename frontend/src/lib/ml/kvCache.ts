// The KV cache: why a language model keeps the keys and values it has made.
//
//  - generate: a real, tiny attention layer writing a reply word by word, with
//    or without a cache. Both give exactly the same numbers.
//  - wordsProcessed: how many words go through the model in each case.
//  - readingShare: measured cost of reading against writing (SARATHI,
//    arXiv 2308.16369, Figure 3: LLaMA-13B on one A6000).
//  - cacheBytesPerToken, fitOnCard: cache size, as in the vLLM paper
//    (arXiv 2309.06180): 2 × layers × numbers in one key × bytes.
//  - reusedTokens: prefix caching in whole blocks, as vLLM does it.

import { softmax } from "./attention";
import { gaussian, seededRng } from "./random";

// ---------------------------------------------------------------------------
// One attention layer, writing a reply

export const PROMPT = ["The", "cat", "sat", "on", "the"];
/** Made up in advance: the layer below is too small to choose words. Its sums are real. */
export const REPLY = ["warm", "mat", "and", "slept"];
export const WORDS = [...PROMPT, ...REPLY];

const DIM = 4;
type Vec = number[];
type Mat = number[][];

interface Layer {
  /** One vector for each word and its position. */
  x: Mat;
  wq: Mat;
  wk: Mat;
  wv: Mat;
}

function makeLayer(seed: number): Layer {
  const rng = seededRng(seed);
  const mat = (rows: number): Mat => Array.from({ length: rows }, () => Array.from({ length: DIM }, () => gaussian(rng)));
  return { x: mat(WORDS.length), wq: mat(DIM), wk: mat(DIM), wv: mat(DIM) };
}
const LAYER = makeLayer(7);

const times = (v: Vec, m: Mat): Vec => m[0].map((_, j) => v.reduce((s, a, i) => s + a * m[i][j], 0));
const dot = (a: Vec, b: Vec) => a.reduce((s, v, i) => s + v * b[i], 0);

/** The newest word's query against every key, then the same mix of the values. */
function attend(query: Vec, keys: Mat, values: Mat): { weights: Vec; out: Vec } {
  const weights = softmax(keys.map((k) => dot(query, k) / Math.sqrt(DIM)));
  return { weights, out: values[0].map((_, j) => values.reduce((s, v, i) => s + weights[i] * v[j], 0)) };
}

export type Phase = "make" | "keep" | "attend" | "write";

export interface GenStep {
  phase: Phase;
  title: string;
  explanation: string;
  /** Words the model can see in this round. The newest is the last one. */
  seen: number;
  /** Words whose key and value are made in this round. */
  made: number[];
  /** Those of them that had already been made in an earlier round. */
  again: number[];
  /** Words whose key and value are taken from the cache. */
  cached: number[];
  /** Keys made since the start, and how many were repeats. */
  total: number;
  repeats: number;
  /** How much the newest word looks at each word. Empty until it does. */
  weights: Vec;
  out: Vec;
  /** The reply so far, after this step. */
  written: number;
}

const list = (words: string[]) => (words.length === 1 ? `“${words[0]}”` : `${words.length} words`);

export function generate(useCache: boolean): GenStep[] {
  const steps: GenStep[] = [];
  let keys: Mat = [];
  let values: Mat = [];
  let total = 0;
  let repeats = 0;
  REPLY.forEach((word, round) => {
    const seen = PROMPT.length + round;
    const all = Array.from({ length: seen }, (_, i) => i);
    const cached = useCache ? all.slice(0, keys.length) : [];
    const made = all.slice(cached.length);
    const before = round === 0 ? 0 : seen - 1;
    const again = made.filter((i) => i < before);
    keys = [...(useCache ? keys : []), ...made.map((i) => times(LAYER.x[i], LAYER.wk))];
    values = [...(useCache ? values : []), ...made.map((i) => times(LAYER.x[i], LAYER.wv))];
    total += made.length;
    repeats += again.length;
    const { weights, out } = attend(times(LAYER.x[seen - 1], LAYER.wq), keys, values);
    const base = { seen, made, again, cached, total, repeats, weights: [], out: [], written: round };
    const newest = WORDS[seen - 1];
    steps.push(
      {
        ...base,
        phase: "make",
        title: round === 0 ? "Read the prompt" : useCache ? `Make a key and value for ${list([newest])} only` : `Make them for all ${seen} words`,
        explanation:
          round === 0
            ? `The model makes a key and a value for each of the ${seen} prompt words, all at once. Nothing is wasted yet.`
            : useCache
              ? `The other ${seen - 1} are waiting in the cache, so only the newest word needs work.`
              : `${again.length} of these were made in the last round and thrown away. The model does them again, and gets the same numbers.`,
      },
      {
        ...base,
        phase: "keep",
        title: useCache ? "Keep them" : "Nothing is kept",
        explanation: useCache
          ? `The cache now holds ${seen} keys and ${seen} values. Later words can't change them, because each word only looks back, never ahead.`
          : "Without a cache, these keys and values are used in this round and then forgotten.",
      },
      {
        ...base,
        weights,
        out,
        phase: "attend",
        title: `“${newest}” looks back`,
        explanation: `The newest word's query is compared with all ${seen} keys, its own included. Each score decides how much of that word's value to take.`,
      },
      {
        ...base,
        weights,
        out,
        written: round + 1,
        phase: "write",
        title: `Write “${word}”`,
        explanation: round === REPLY.length - 1 ? `Done. ${total} keys were made in total${repeats ? `, and ${repeats} of them were repeats` : ", and none was made twice"}.` : "The new word joins the sentence, and the next round begins.",
      },
    );
  });
  return steps;
}

// ---------------------------------------------------------------------------
// How much work is saved

/** Words that go through the model to write `reply` words after a prompt. */
export function wordsProcessed(prompt: number, reply: number): { without: number; with: number } {
  return { without: reply * prompt + (reply * (reply - 1)) / 2, with: prompt + reply - 1 };
}

// ---------------------------------------------------------------------------
// Reading and writing

/** Cost of writing one word, where reading one costs 1, by requests handled together. */
export const WRITE_COST: Record<number, number> = { 1: 200, 2: 100, 18: 16.7 };

export function readingShare(prompt: number, reply: number, together: number): { read: number; write: number; share: number } {
  const write = reply * WRITE_COST[together];
  return { read: prompt, write, share: prompt / (prompt + write) };
}

// ---------------------------------------------------------------------------
// Memory

export interface ModelShape {
  name: string;
  layers: number;
  /** Key and value heads, and the numbers in each. */
  kvHeads: number;
  headDim: number;
  /** Billions of numbers in the model itself. */
  billions: number;
  longest: number;
}

/** From each model's published config file. */
export const MODELS: ModelShape[] = [
  { name: "Llama 2 7B", layers: 32, kvHeads: 32, headDim: 128, billions: 6.74, longest: 4096 },
  { name: "Llama 3.1 8B", layers: 32, kvHeads: 8, headDim: 128, billions: 8.03, longest: 131072 },
  { name: "Llama 3.1 70B", layers: 80, kvHeads: 8, headDim: 128, billions: 70.55, longest: 131072 },
];

export const cacheBytesPerToken = (m: Pick<ModelShape, "layers" | "kvHeads" | "headDim">, bits = 16) => (2 * m.layers * m.kvHeads * m.headDim * bits) / 8;

const GB = 1e9;
export const cacheGB = (m: Pick<ModelShape, "layers" | "kvHeads" | "headDim">, tokens: number, bits = 16) => (cacheBytesPerToken(m, bits) * tokens) / GB;
/** The model itself, at 2 bytes for each number. */
export const weightsGB = (m: ModelShape) => m.billions * 2;

export function fitOnCard(m: ModelShape, tokens: number, cardGB: number): { weights: number; each: number; people: number } {
  const weights = weightsGB(m);
  const each = cacheGB(m, tokens);
  return { weights, each, people: Math.max(0, Math.floor((cardGB - weights) / each)) };
}

// ---------------------------------------------------------------------------
// Reusing the start of a prompt

export const BLOCK = 4;

/** Words of `next` that can come from the cache of `first`: whole blocks, from the start, until something differs. */
export function reusedTokens(first: string[], next: string[], block = BLOCK): number {
  let same = 0;
  while (same < first.length && same < next.length && first[same] === next[same]) same++;
  // At least one word must be read, to have something to predict from.
  return Math.floor(Math.min(same, next.length - 1) / block) * block;
}

const split = (s: string) => s.split(" ");
const RULES = "You are a shop helper . Be kind and very brief .";
const ASK = "Where is my new order ?";
/** Each pair: a request already in the cache, and the one that follows it. */
export const PAIRS: { id: string; label: string; first: string[]; next: string[]; say: string }[] = [
  {
    id: "question",
    label: "The question",
    first: split(`${RULES} Today is Monday . ${ASK}`),
    next: split(`${RULES} Today is Monday . Can I return these shoes ?`),
    say: "Everything up to the question is the same, so it comes from the cache. Only the question is read.",
  },
  {
    id: "late",
    label: "The date, after the rules",
    first: split(`${RULES} Today is Monday . ${ASK}`),
    next: split(`${RULES} Today is Tuesday . ${ASK}`),
    say: "The rules are reused. From the date onwards, everything is read again, even the question, which hasn't changed.",
  },
  {
    id: "early",
    label: "The date, before the rules",
    first: split(`Today is Monday . ${RULES} ${ASK}`),
    next: split(`Today is Tuesday . ${RULES} ${ASK}`),
    say: "Only one word is different, but it comes first. Every key and value after it depends on it, so nothing can be reused.",
  },
];
