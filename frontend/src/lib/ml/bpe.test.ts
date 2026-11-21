import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import {
  buildBpeSteps,
  COMPARE_MERGES,
  COMPARE_SENTENCES,
  CORPORA,
  countPairs,
  countWords,
  decode,
  encodeText,
  encodeWord,
  ENGLISH_TEXT,
  lengthCurve,
  makeVocab,
  mergeTokens,
  pretokenize,
  splitIntoLetters,
  totalTokens,
  trainBpe,
  UNK,
  type CorpusKey,
} from "./bpe";

const keys = Object.keys(CORPORA) as CorpusKey[];

describe("training", () => {
  it("learns the BPE paper's first merges on low / lower / newest / widest", () => {
    const { rounds } = trainBpe(CORPORA.classic.words, 4);
    expect(rounds.map((r) => r.pair.join(""))).toEqual(["es", "est", "lo", "low"]);
    // "e s" and "s t" both occur 9 times (newest ×6 + widest ×3): the tie goes alphabetically.
    expect(rounds[0].table.slice(0, 2).map((p) => [p.pair.join(" "), p.count])).toEqual([["e s", 9], ["s t", 9]]);
  });

  it("counts pairs by hand-checkable weights", () => {
    const pairs = countPairs(splitIntoLetters([{ word: "aaa", count: 2 }, { word: "ab", count: 3 }]));
    expect(pairs.map((p) => [p.pair.join(""), p.count])).toEqual([["aa", 4], ["ab", 3]]);
  });

  it("merges left to right without overlapping", () => {
    expect(mergeTokens(["a", "a", "a"], ["a", "a"])).toEqual(["aa", "a"]);
    expect(mergeTokens(["a", "b", "a", "b"], ["a", "b"])).toEqual(["ab", "ab"]);
  });

  it("shortens the text every round, and never by more than the pair's count", () => {
    for (const k of keys) {
      const { rounds, start } = trainBpe(CORPORA[k].words, 40);
      let prev = totalTokens(start);
      for (const r of rounds) {
        const now = totalTokens(r.after);
        expect(now).toBeLessThan(prev);
        expect(prev - now).toBeLessThanOrEqual(r.count);
        prev = now;
      }
    }
  });

  it("stops when every word is a single token", () => {
    for (const k of keys) {
      const { rounds } = trainBpe(CORPORA[k].words, 500);
      expect(rounds.at(-1)!.after.every((w) => w.tokens.length === 1)).toBe(true);
    }
  });

  it("keeps “cat” + “s” apart at the animals text's default, as the page says", () => {
    const { rounds } = trainBpe(CORPORA.animals.words, CORPORA.animals.defaultMerges);
    const cats = rounds.at(-1)!.after.find((w) => w.word === "cats")!;
    expect(cats.tokens).toEqual(["cat", "s"]);
    expect(rounds.at(-1)!.after.find((w) => w.word === "the")!.tokens).toEqual(["the"]);
  });
});

describe("encoding", () => {
  it("reproduces each training word's segmentation, at every number of merges", () => {
    for (const k of keys) {
      for (let n = 0; n <= 20; n++) {
        const { model, rounds, start } = trainBpe(CORPORA[k].words, n);
        const trained = rounds.at(-1)?.after ?? start;
        for (const w of trained) expect(encodeWord(w.word, model.merges).tokens, `${k} ${n} ${w.word}`).toEqual(w.tokens);
      }
    }
  });

  it("round-trips letters exactly, and turns anything else into [UNK]", () => {
    const { model } = trainBpe(countWords(ENGLISH_TEXT), 40);
    const text = "the gardener sat on the warm doormat";
    expect(decode(encodeText(text, model))).toBe(text);
    const odd = encodeText("café 42!", model);
    expect(odd.map((p) => p.word)).toEqual(["caf", "é", "4", "2", "!"]);
    expect(odd.slice(1).every((p) => p.tokens.length === 1 && p.tokens[0].text === UNK && p.tokens[0].id === 0)).toBe(true);
  });

  it("gives letters ids 1–26 and merges the ids after", () => {
    const v = makeVocab([["e", "s"], ["es", "t"]]);
    expect(v.get(UNK)).toBe(0);
    expect(v.get("a")).toBe(1);
    expect(v.get("z")).toBe(26);
    expect(v.get("es")).toBe(27);
    expect(v.get("est")).toBe(28);
    // A token spelled by two different merges is only added once.
    expect(makeVocab([["a", "b"], ["ab", "c"], ["b", "c"], ["a", "bc"]]).size).toBe(27 + 3);
  });

  it("needs far more tokens for German than English when trained on English", () => {
    const { model } = trainBpe(countWords(ENGLISH_TEXT), COMPARE_MERGES);
    const [en, de] = COMPARE_SENTENCES.map((s) => encodeText(s.text, model).reduce((n, p) => n + p.tokens.length, 0));
    expect(de).toBeGreaterThan(2 * en);
  });

  it("pretokenizes words and single symbols", () => {
    expect(pretokenize("The cat, sat!")).toEqual(["the", "cat", ",", "sat", "!"]);
  });
});

describe("the stepper and the curve", () => {
  it("counts then merges each round, ending with the trained words", () => {
    for (const k of keys) {
      for (const n of [1, 5, CORPORA[k].defaultMerges, 30]) {
        const steps = buildBpeSteps(CORPORA[k].words, n);
        assertStepInvariants(steps);
        const { rounds, start } = trainBpe(CORPORA[k].words, n);
        expect(steps.filter((s) => s.phase === "merge")).toHaveLength(rounds.length);
        expect(steps.at(-1)!.words).toEqual(rounds.at(-1)?.after ?? start);
        expect(steps.at(-1)!.vocabSize).toBe(makeVocab(rounds.map((r) => r.pair)).size);
      }
    }
  });

  it("the length curve falls while the vocabulary grows", () => {
    const c = lengthCurve(CORPORA.animals.words, 30);
    for (let i = 1; i < c.length; i++) {
      expect(c[i].tokens).toBeLessThan(c[i - 1].tokens);
      expect(c[i].vocab).toBeGreaterThan(c[i - 1].vocab);
    }
  });
});
