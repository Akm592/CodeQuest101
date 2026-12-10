// Decoding a whole sentence: greedy search, beam search, length
// normalisation and the repetition penalty.
//
// The "language model" is written by hand: a small tree of next-word
// probabilities after the prompt "The weather today is". A real model scores
// its whole vocabulary at every step. The search on top of it is what real
// decoders do.

import type { BaseStep } from "../algorithms/types";

export const PROMPT = "The weather today is";
/** The end-of-sentence token. A path that picks it is finished. */
export const END = ".";
/** No path is longer than this many words (the full stop counts as one). */
export const MAX_LEN = 3;

/** Next-word probabilities, keyed by the words generated so far. Each row adds up to 1. */
export const MODEL: Record<string, [string, number][]> = {
  "": [["very", 0.4], ["sunny", 0.35], ["cold", 0.25]],
  very: [["nice", 0.3], ["warm", 0.25], ["cold", 0.25], ["bad", 0.2]],
  sunny: [["and", 0.8], ["but", 0.1], [END, 0.1]],
  cold: [[END, 0.7], ["and", 0.2], ["but", 0.1]],
  "very nice": [[END, 0.55], ["and", 0.25], ["too", 0.2]],
  "very warm": [[END, 0.6], ["and", 0.4]],
  "very cold": [[END, 0.5], ["and", 0.5]],
  "very bad": [[END, 0.7], ["too", 0.3]],
  "sunny and": [["warm", 0.6], ["dry", 0.3], ["bright", 0.1]],
  "sunny but": [["cold", 0.6], ["windy", 0.4]],
  "cold and": [["wet", 0.6], ["grey", 0.4]],
  "cold but": [["sunny", 0.5], ["dry", 0.5]],
};

export interface Path {
  /** Words after the prompt. */
  tokens: string[];
  /** Probability of the whole path: the product of its steps. */
  prob: number;
  /** Natural log of prob: the sum of the steps' logs. */
  logProb: number;
  /** Ended with the full stop, or reached MAX_LEN. */
  finished: boolean;
}

export const keyOf = (tokens: readonly string[]) => tokens.join(" ");
export const pathText = (p: Pick<Path, "tokens">) => (p.tokens.length ? p.tokens.join(" ").replace(/ \.$/, ".") : "(nothing yet)");

const ROOT: Path = { tokens: [], prob: 1, logProb: 0, finished: false };

export function children(path: Path, model: Record<string, [string, number][]> = MODEL): Path[] {
  return (model[keyOf(path.tokens)] ?? []).map(([t, p]) => {
    const tokens = [...path.tokens, t];
    return { tokens, prob: path.prob * p, logProb: path.logProb + Math.log(p), finished: t === END || tokens.length >= MAX_LEN };
  });
}

/**
 * The score beam search ranks by. alpha = 0 is the plain log-probability,
 * which always prefers shorter paths; alpha = 1 is the average log-probability
 * per word.
 */
export function score(path: Path, alpha: number): number {
  return path.tokens.length ? path.logProb / Math.pow(path.tokens.length, alpha) : 0;
}

/** Highest score first; ties go to the alphabetically first text, so every run is repeatable. */
export function rank(paths: Path[], alpha: number): Path[] {
  return [...paths].sort((a, b) => score(b, alpha) - score(a, alpha) || keyOf(a.tokens).localeCompare(keyOf(b.tokens)));
}

/** Every complete sentence the model can produce. */
export function allSentences(model: Record<string, [string, number][]> = MODEL): Path[] {
  const out: Path[] = [];
  const walk = (p: Path) => {
    if (p.finished) out.push(p);
    else children(p, model).forEach(walk);
  };
  walk(ROOT);
  return out;
}

/** The best sentence by score: what an exhaustive search would return. */
export const bestSentence = (alpha: number) => rank(allSentences(), alpha)[0];

export interface DecodeStep extends BaseStep {
  phase: "start" | "expand" | "prune" | "done";
  /** Search depth: how many words the longest path in the beam has. */
  depth: number;
  /** The paths kept after this step (on "expand": the beam being expanded). */
  beam: Path[];
  /** On "expand" and "prune": every path competing for a place, best first. */
  candidates: Path[];
  /** On "prune": candidates that lost their place. */
  dropped: Path[];
  /** On "done": the answer. */
  answer?: Path;
}

/**
 * Beam search with a beam of `width` paths. Width 1 is greedy search. Finished
 * paths stay in the beam and keep competing with the unfinished ones, so a
 * short sentence can take a place for good.
 */
export function buildDecodeSteps(width: number, alpha: number): DecodeStep[] {
  const k = Math.max(1, Math.round(width));
  const steps: DecodeStep[] = [];
  const name = k === 1 ? "Greedy search" : `Beam search (width ${k})`;
  steps.push({
    phase: "start",
    depth: 0,
    beam: [ROOT],
    candidates: [],
    dropped: [],
    explanation: `${name} starts from the prompt alone. ${k === 1 ? "It will follow the single likeliest next word, one word at a time." : `It will keep the ${k} best partial sentences at every step.`}`,
  });

  let beam: Path[] = [ROOT];
  for (let depth = 1; beam.some((p) => !p.finished); depth++) {
    const grown = beam.flatMap((p) => (p.finished ? [p] : children(p)));
    const candidates = rank(grown, alpha);
    const live = beam.filter((p) => !p.finished).length;
    steps.push({
      phase: "expand",
      depth,
      beam,
      candidates,
      dropped: [],
      explanation: `Extend ${live === 1 ? "the path" : `each of the ${live} unfinished paths`} by every possible next word: ${candidates.length} candidate${candidates.length === 1 ? "" : "s"}${candidates.some((c) => c.finished && c.tokens.length < depth) ? ", counting the finished sentences that keep their place" : ""}. Each one's probability is its parent's times the new word's.`,
    });
    const kept = candidates.slice(0, k);
    const dropped = candidates.slice(k);
    const lost = dropped.length ? ` Dropped for good: ${dropped.slice(0, 3).map((d) => `“${pathText(d)}”`).join(", ")}${dropped.length > 3 ? ` and ${dropped.length - 3} more` : ""}.` : "";
    steps.push({
      phase: "prune",
      depth,
      beam: kept,
      candidates,
      dropped,
      explanation: `Keep the ${kept.length === 1 ? "single best" : `best ${kept.length}`}: ${kept.map((p) => `“${pathText(p)}”`).join(", ")}.${lost}`,
    });
    beam = kept;
  }

  const answer = rank(beam, alpha)[0];
  const best = bestSentence(alpha);
  const same = keyOf(best.tokens) === keyOf(answer.tokens);
  steps.push({
    phase: "done",
    depth: Math.max(...beam.map((p) => p.tokens.length)),
    beam,
    candidates: [],
    dropped: [],
    answer,
    done: true,
    explanation: same
      ? `Every path in the beam is finished. Answer: “${PROMPT} ${pathText(answer)}” (probability ${answer.prob.toFixed(3)}). That is also the best of all ${allSentences().length} sentences.`
      : `Every path in the beam is finished. Answer: “${PROMPT} ${pathText(answer)}” (probability ${answer.prob.toFixed(3)}). Checking all ${allSentences().length} sentences finds a better one, “${pathText(best)}” (${best.prob.toFixed(3)}), which this search pruned too early.`,
  });
  return steps;
}

// ---------------------------------------------------------------------------
// Repetition: a model that only looks at the previous word gets stuck in a
// loop under greedy decoding. The CTRL repetition penalty (Keskar et al.,
// 2019) divides the logit of every word already written by theta, which
// breaks the loop. Like Hugging Face's version, negative logits are
// multiplied instead, so a penalty always makes a word less likely.

export const LOOP_START = "<start>";

/** Next-word logits, by previous word. */
export const LOOP_MODEL: Record<string, [string, number][]> = {
  [LOOP_START]: [["I", 3.0], ["It", 2.0]],
  I: [["think", 3.0], ["know", 2.0]],
  know: [["that", 3.0], ["it", 1.0]],
  think: [["that", 3.0], ["it", 2.0]],
  that: [["I", 2.6], ["it", 2.4], ["this", 1.0]],
  this: [["is", 3.0]],
  It: [["is", 3.0]],
  it: [["is", 3.0], ["was", 2.2]],
  is: [["good", 2.5], ["fine", 2.0], ["bad", 1.0]],
  was: [["good", 2.5]],
  good: [[END, 3.0], ["and", 0.5]],
  fine: [[END, 3.0]],
  bad: [[END, 3.0]],
  and: [["I", 2.0]],
};

export const LOOP_MAX_WORDS = 14;

export interface LoopWord {
  word: string;
  /** The logits after the penalty, for every candidate, as shown. */
  options: { word: string; logit: number; penalised: boolean }[];
}

/** Apply the repetition penalty: logits of words already written are pushed down. */
export function penalise(logit: number, theta: number): number {
  return logit > 0 ? logit / theta : logit * theta;
}

/** Greedy decoding with a repetition penalty. theta = 1 means no penalty. */
export function greedyWithPenalty(theta: number, maxWords = LOOP_MAX_WORDS): { words: LoopWord[]; looped: boolean } {
  const written = new Set<string>();
  const words: LoopWord[] = [];
  let prev = LOOP_START;
  while (words.length < maxWords) {
    const options = (LOOP_MODEL[prev] ?? []).map(([word, logit]) => {
      const penalised = written.has(word);
      return { word, logit: penalised ? penalise(logit, theta) : logit, penalised };
    });
    if (!options.length) break;
    // The highest logit wins; ties go to the first listed (the model's own order).
    const next = options.reduce((best, o) => (o.logit > best.logit ? o : best));
    words.push({ word: next.word, options });
    written.add(next.word);
    if (next.word === END) break;
    prev = next.word;
  }
  return { words, looped: words.at(-1)?.word !== END };
}

export function loopText(words: LoopWord[]): string {
  return words.map((w) => w.word).join(" ").replace(/ \.$/, ".");
}
