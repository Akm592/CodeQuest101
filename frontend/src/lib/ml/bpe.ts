// Byte-pair encoding (BPE), the way GPT-style tokenizers learn their vocabulary
// (Sennrich, Haddow and Birch, 2016), on corpora small enough to count by hand.
//
// Training: split every word into letters. Count every pair of neighbouring
// tokens, weighted by how often the word occurs. Merge the most frequent pair
// everywhere it appears, add the merged token to the vocabulary, and repeat.
// Ties go to the alphabetically first pair, so a run is repeatable.
//
// Encoding a new word: start from letters and keep applying the learned merge
// with the earliest rank that still fits, until none does (as GPT-2's encoder).
//
// Simplifications, said plainly on the page: text is lowercased and split into
// words first, merges never cross a word boundary, and the base vocabulary is
// the 26 letters plus [UNK] for anything else. Real tokenizers start from the
// 256 byte values instead, so nothing is ever unknown, and they keep spaces.

import type { BaseStep } from "../algorithms/types";

export type Pair = [string, string];

export interface WordCount {
  word: string;
  count: number;
}

export type CorpusKey = "classic" | "animals";

export const CORPORA: Record<CorpusKey, { label: string; blurb: string; defaultMerges: number; words: WordCount[] }> = {
  classic: {
    label: "low · lower · newest · widest",
    blurb: "The four words and counts from the BPE paper's example (the paper also marks word ends, which this page leaves out). Watch “est” form first, because it's shared by the two commonest words.",
    defaultMerges: 8,
    words: [
      { word: "low", count: 5 },
      { word: "lower", count: 2 },
      { word: "newest", count: 6 },
      { word: "widest", count: 3 },
    ],
  },
  animals: {
    label: "the cat sat on the mat",
    blurb: "A tiny English text. After about 10 merges, common words are single tokens while a rarer plural is still “cat” + “s”. Keep merging and even pairs seen once get glued together.",
    defaultMerges: 10,
    words: countWords("the cat sat on the mat. the cats sat on the mats. the dog sat on the log. the dogs sat on the logs. a cat and a dog sat on a hat."),
  },
};

export const UNK = "[UNK]";
export const LETTERS = "abcdefghijklmnopqrstuvwxyz".split("");

/** Lowercase, then cut into words (letters) and single other characters. */
export function pretokenize(text: string): string[] {
  return text.toLowerCase().match(/[a-z]+|[^\sa-z]/g) ?? [];
}

/** Word counts from running text, in order of first appearance. Punctuation is dropped. */
export function countWords(text: string): WordCount[] {
  const counts = new Map<string, number>();
  for (const w of pretokenize(text)) if (/^[a-z]+$/.test(w)) counts.set(w, (counts.get(w) ?? 0) + 1);
  return [...counts].map(([word, count]) => ({ word, count }));
}

export interface SplitWord {
  word: string;
  count: number;
  tokens: string[];
}

const key = (p: Pair) => `${p[0]} ${p[1]}`;

export interface PairCount {
  pair: Pair;
  count: number;
}

/** Every neighbouring pair, weighted by word count, most frequent first (ties alphabetical). */
export function countPairs(words: readonly SplitWord[]): PairCount[] {
  const m = new Map<string, PairCount>();
  for (const w of words) {
    for (let i = 0; i < w.tokens.length - 1; i++) {
      const p: Pair = [w.tokens[i], w.tokens[i + 1]];
      const k = key(p);
      const e = m.get(k);
      if (e) e.count += w.count;
      else m.set(k, { pair: p, count: w.count });
    }
  }
  return [...m.values()].sort((a, b) => b.count - a.count || (key(a.pair) < key(b.pair) ? -1 : key(a.pair) > key(b.pair) ? 1 : 0));
}

/** Replace every left-to-right occurrence of the pair with the joined token. */
export function mergeTokens(tokens: readonly string[], pair: Pair): string[] {
  const out: string[] = [];
  for (let i = 0; i < tokens.length; i++) {
    if (i < tokens.length - 1 && tokens[i] === pair[0] && tokens[i + 1] === pair[1]) {
      out.push(pair[0] + pair[1]);
      i++;
    } else out.push(tokens[i]);
  }
  return out;
}

export const splitIntoLetters = (words: readonly WordCount[]): SplitWord[] => words.map((w) => ({ ...w, tokens: w.word.split("") }));

export const totalTokens = (words: readonly SplitWord[]) => words.reduce((s, w) => s + w.tokens.length * w.count, 0);

export interface BpeModel {
  merges: Pair[];
  /** Token → id: [UNK] is 0, letters 1–26, then each merge in the order learned. */
  vocab: Map<string, number>;
}

export function makeVocab(merges: readonly Pair[]): Map<string, number> {
  const v = new Map<string, number>([[UNK, 0]]);
  LETTERS.forEach((l, i) => v.set(l, i + 1));
  for (const p of merges) if (!v.has(p[0] + p[1])) v.set(p[0] + p[1], v.size);
  return v;
}

export interface TrainRound {
  pair: Pair;
  count: number;
  /** The pair table this merge was chosen from. */
  table: PairCount[];
  /** Every word after the merge. */
  after: SplitWord[];
}

/** Learn up to `merges` merges; stops early when every word is one token. */
export function trainBpe(words: readonly WordCount[], merges: number): { model: BpeModel; rounds: TrainRound[]; start: SplitWord[] } {
  const start = splitIntoLetters(words);
  let cur = start;
  const rounds: TrainRound[] = [];
  for (let r = 0; r < merges; r++) {
    const table = countPairs(cur);
    if (table.length === 0) break;
    const { pair, count } = table[0];
    cur = cur.map((w) => ({ ...w, tokens: mergeTokens(w.tokens, pair) }));
    rounds.push({ pair, count, table, after: cur });
  }
  const learned = rounds.map((r) => r.pair);
  return { model: { merges: learned, vocab: makeVocab(learned) }, rounds, start };
}

// ---------------------------------------------------------------------------
// Encoding new text with a trained model.

export interface EncodeTrace {
  /** The merge applied, with its rank (0 = learned first). */
  pair: Pair;
  rank: number;
  tokens: string[];
}

/** One word: start from letters, apply the lowest-rank merge that fits, repeat. */
export function encodeWord(word: string, merges: readonly Pair[]): { tokens: string[]; trace: EncodeTrace[] } {
  if (!/^[a-z]+$/.test(word)) return { tokens: [UNK], trace: [] };
  const rank = new Map(merges.map((p, i) => [key(p), i]));
  let tokens = word.split("");
  const trace: EncodeTrace[] = [];
  for (;;) {
    let best = -1;
    for (let i = 0; i < tokens.length - 1; i++) {
      const r = rank.get(`${tokens[i]} ${tokens[i + 1]}`);
      if (r !== undefined && (best === -1 || r < best)) best = r;
    }
    if (best === -1) break;
    tokens = mergeTokens(tokens, merges[best]);
    trace.push({ pair: merges[best], rank: best, tokens: [...tokens] });
  }
  return { tokens, trace };
}

export interface EncodedPiece {
  word: string;
  tokens: { text: string; id: number }[];
}

export function encodeText(text: string, model: BpeModel): EncodedPiece[] {
  return pretokenize(text).map((word) => ({
    word,
    tokens: encodeWord(word, model.merges).tokens.map((t) => ({ text: t, id: model.vocab.get(t) ?? 0 })),
  }));
}

export const decode = (pieces: readonly EncodedPiece[]) => pieces.map((p) => p.tokens.map((t) => t.text).join("")).join(" ");

// ---------------------------------------------------------------------------
// The stepper: count the pairs, merge the winner, repeat.

export interface BpeStep extends BaseStep {
  phase: "start" | "count" | "merge" | "done";
  /** Merges learned so far. */
  round: number;
  words: SplitWord[];
  /** The pair table (count steps). */
  table?: PairCount[];
  /** The pair chosen this round (count and merge steps). */
  pair?: Pair;
  vocabSize: number;
  tokenTotal: number;
}

const show = (p: Pair) => `“${p[0]}” + “${p[1]}”`;

export function buildBpeSteps(words: readonly WordCount[], merges: number): BpeStep[] {
  const { rounds, start } = trainBpe(words, merges);
  const letters = new Set(start.flatMap((w) => w.tokens)).size;
  const steps: BpeStep[] = [];
  const startTotal = totalTokens(start);
  // Two merges can spell the same token ("ab" + "c" and "a" + "bc"), so count
  // the vocabulary instead of assuming each merge adds one.
  const vocabAfter = (n: number) => makeVocab(rounds.slice(0, n).map((r) => r.pair)).size;
  steps.push({
    phase: "start",
    round: 0,
    words: start,
    vocabSize: 27,
    tokenTotal: startTotal,
    explanation: `Start from single letters. The text uses ${letters} different letters, and written out as letters it is ${startTotal} tokens long. The vocabulary is the 26 letters plus [UNK].`,
  });
  let prev = start;
  rounds.forEach((r, i) => {
    const runnerUp = r.table[1];
    steps.push({
      phase: "count",
      round: i,
      words: prev,
      table: r.table,
      pair: r.pair,
      vocabSize: vocabAfter(i),
      tokenTotal: totalTokens(prev),
      explanation:
        `Round ${i + 1}: count every pair of neighbouring tokens, weighted by how often each word appears. ${show(r.pair)} is the most common, ${r.count} times` +
        (runnerUp && runnerUp.count === r.count ? `, tied with ${show(runnerUp.pair)}; the tie goes to the alphabetically first.` : "."),
    });
    const total = totalTokens(r.after);
    steps.push({
      phase: "merge",
      round: i + 1,
      words: r.after,
      pair: r.pair,
      vocabSize: vocabAfter(i + 1),
      tokenTotal: total,
      explanation: `Merge it: every ${show(r.pair)} becomes the single token “${r.pair[0] + r.pair[1]}”, which joins the vocabulary. The text is now ${total} tokens, down from ${totalTokens(prev)}.`,
    });
    prev = r.after;
  });
  const last = steps[steps.length - 1];
  const allWhole = prev.every((w) => w.tokens.length === 1);
  steps.push({
    ...last,
    phase: "done",
    table: undefined,
    explanation: allWhole && rounds.length < merges
      ? `Every word is now a single token, so there are no pairs left to merge. ${rounds.length} merges learned; the vocabulary has ${last.vocabSize} tokens.`
      : `Done: ${rounds.length} merges learned, vocabulary of ${last.vocabSize}. The text went from ${startTotal} tokens to ${last.tokenTotal}. These merges, in this order, are the tokenizer.`,
    done: true,
  });
  return steps;
}

/** Text length in tokens, and vocabulary size, after 0, 1, … merges. */
export function lengthCurve(words: readonly WordCount[], maxMerges: number): { merges: number; tokens: number; vocab: number }[] {
  const { rounds, start } = trainBpe(words, maxMerges);
  return [
    { merges: 0, tokens: totalTokens(start), vocab: 27 },
    ...rounds.map((r, i) => ({ merges: i + 1, tokens: totalTokens(r.after), vocab: makeVocab(rounds.slice(0, i + 1).map((x) => x.pair)).size })),
  ];
}

// ---------------------------------------------------------------------------
// A slightly bigger English text, to show what a tokenizer does with a
// language it never saw.

export const ENGLISH_TEXT =
  "the dog sat on the mat and the cat sat on the hat. the dog and the cat are friends. " +
  "the man and the woman went to the house. they sat at the table and ate the bread. " +
  "the children played in the garden with the dog and the cat. the sun was warm and the water was cold. " +
  "she said that the weather was better than the weather in the winter. they went to the market and the store.";

/** Merges learned from ENGLISH_TEXT for the language comparison. */
export const COMPARE_MERGES = 60;

export const COMPARE_SENTENCES: { lang: string; text: string }[] = [
  { lang: "English", text: "the dog and the cat sat in the garden" },
  { lang: "German", text: "der hund und die katze sassen im garten" },
];
