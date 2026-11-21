// "The maths, step by step" for the Tokenization page: two rounds of BPE by
// hand on the paper's example, then encoding a word it never saw. Every count
// comes from lib/ml/bpe.

import * as React from "react";

import { countPairs, CORPORA, encodeWord, splitIntoLetters, trainBpe, type Pair, type SplitWord } from "../../../lib/ml/bpe";
import { C } from "../colors";
import { SectionTitle, Step } from "../mathBlocks";

const words = CORPORA.classic.words;

/** "newest ×6 + widest ×3 = 9": where a pair's count comes from. */
function sources(split: readonly SplitWord[], pair: Pair): string {
  const parts: string[] = [];
  let total = 0;
  for (const w of split) {
    let n = 0;
    for (let i = 0; i < w.tokens.length - 1; i++) if (w.tokens[i] === pair[0] && w.tokens[i + 1] === pair[1]) n++;
    if (n) {
      parts.push(`${w.word} ×${w.count * n}`);
      total += w.count * n;
    }
  }
  return `${parts.join(" + ")} = ${total}`;
}

const TokenMath: React.FC = () => {
  const start = splitIntoLetters(words);
  const { rounds, model } = trainBpe(words, 4);
  const table1 = countPairs(start);
  const after1 = rounds[0].after;
  const table2 = countPairs(after1);
  const probe = "lowest";
  const enc = encodeWord(probe, model.merges);

  return (
    <section aria-labelledby="tok-math-title" className="space-y-4">
      <SectionTitle id="tok-math-title" kicker="No magic, just counting" title="The maths, step by step">
        <p>
          The example from the BPE paper: “low” 5 times, “lower” twice, “newest” 6 times, “widest” 3 times. Two rounds of training by hand, then
          the learned merges cut up a word the tokenizer never saw. Every number comes from the same code as the stepper above.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Start from letters" plain="Every word becomes a list of single letters. The counts say how often each word occurs.">
          {start.map((w) => (
            <p key={w.word}>
              {w.word} ×{w.count} <span className="text-muted-foreground">→</span> {w.tokens.join(" ")}
            </p>
          ))}
        </Step>

        <Step n={2} title="Round 1: count every neighbouring pair" plain="A pair inside a word counts once per occurrence of that word.">
          {table1.slice(0, 5).map((p, i) => (
            <p key={p.pair.join(" ")} style={i === 0 ? { color: C.amber } : undefined}>
              “{p.pair.join(" ")}”: {sources(start, p.pair)}
            </p>
          ))}
          <p className="text-muted-foreground">
            “e s” and “s t” tie at {table1[0].count}. Ties go to the alphabetically first pair, so “e s” wins and becomes the token “es”.
          </p>
        </Step>

        <Step n={3} title="Merge, then count again" plain="Replace every “e s” with “es”. The pairs change, so count from scratch." tone="backward">
          {after1.map((w) => (
            <p key={w.word}>
              {w.word} <span className="text-muted-foreground">→</span> {w.tokens.join(" ")}
            </p>
          ))}
          <p style={{ color: C.amber }}>
            Round 2's winner: “{table2[0].pair.join(" ")}”: {sources(after1, table2[0].pair)}
          </p>
        </Step>

        <Step n={4} title="Keep going" plain="Two more rounds give “lo” and then “low”. The merges, in order, are the whole tokenizer.">
          {rounds.map((r, i) => (
            <p key={i}>
              merge {i + 1}: {r.pair[0]} + {r.pair[1]} → <span style={{ color: C.teal }}>{r.pair.join("")}</span>{" "}
              <span className="text-muted-foreground">(seen {r.count} times)</span>
            </p>
          ))}
          <p className="text-muted-foreground">Words now: {rounds.at(-1)!.after.map((w) => w.tokens.join(" ")).join(" · ")}</p>
        </Step>

        <Step n={5} title={`Encode a new word: “${probe}”`} plain="It never appeared in training. Start from letters and apply the earliest-learned merge that fits, again and again." tone="update">
          <p>{probe.split("").join(" ")}</p>
          {enc.trace.map((t, i) => (
            <p key={i}>
              <span className="text-muted-foreground">
                merge {t.rank + 1} ({t.pair[0]} + {t.pair[1]}) →{" "}
              </span>
              {t.tokens.join(" ")}
            </p>
          ))}
          <p style={{ color: C.green }}>
            “{probe}” = {enc.tokens.map((t) => `“${t}”`).join(" + ")}: built from pieces learned from other words.
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default TokenMath;
