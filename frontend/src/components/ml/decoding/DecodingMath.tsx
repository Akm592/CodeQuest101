// "The maths, step by step" for the Decoding page: path probabilities, why
// decoders add logs, one round of beam search by hand, length normalisation
// and the repetition penalty. Every number comes from lib/ml/decoding.

import * as React from "react";

import { allSentences, buildDecodeSteps, MODEL, pathText, penalise, score, type Path } from "../../../lib/ml/decoding";
import { C } from "../colors";
import { SectionTitle, Step } from "../mathBlocks";

const p = (key: string, word: string) => MODEL[key].find(([w]) => w === word)![1];
const find = (text: string) => allSentences().find((s) => pathText(s) === text)!;
const f2 = (v: number) => v.toFixed(2);
const f3 = (v: number) => v.toFixed(3);

const DecodingMath: React.FC = () => {
  const warm = find("sunny and warm");
  const nice = find("very nice.");
  const cold = find("cold.");
  const round2 = buildDecodeSteps(2, 0).filter((s) => s.phase === "prune")[1];
  const lnWarm = ["sunny", "and", "warm"].map((w, i, a) => Math.log(p(a.slice(0, i).join(" "), w)));
  const tiny = Math.pow(0.1, 400);
  const row = (c: Path, kept: boolean) => (
    <p key={c.tokens.join(" ")} style={kept ? { color: C.teal } : undefined} className={kept ? undefined : "text-muted-foreground"}>
      {pathText(c)}: {c.tokens.map((w, i) => f2(p(c.tokens.slice(0, i).join(" "), w))).join(" × ")} = {f3(c.prob)}
      {kept ? "  kept" : ""}
    </p>
  );

  return (
    <section aria-labelledby="dec-math-title" className="space-y-4">
      <SectionTitle id="dec-math-title" kicker="No magic, just multiplying" title="The maths, step by step">
        <p>The same weather model as the tree above, worked by hand. Every number on this page comes from the same code.</p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="A sentence's probability is a product" plain="Each word's probability is conditional on the words before it. Multiply along the path (the chain rule of probability).">
          <p>
            P(sunny and warm) = P(sunny) × P(and | sunny) × P(warm | sunny and)
          </p>
          <p>
            = {f2(p("", "sunny"))} × {f2(p("sunny", "and"))} × {f2(p("sunny and", "warm"))} = <span style={{ color: C.green }}>{f3(warm.prob)}</span>
          </p>
          <p className="text-muted-foreground">
            P(very nice.) = {f2(p("", "very"))} × {f2(p("very", "nice"))} × {f2(p("very nice", "."))} = {f3(nice.prob)} (what greedy picks)
          </p>
        </Step>

        <Step n={2} title="Add logs instead of multiplying" plain="ln(a × b) = ln a + ln b. Decoders keep a running sum of log-probabilities: it ranks paths exactly the same way." tone="backward">
          <p>
            ln {f2(p("", "sunny"))} + ln {f2(p("sunny", "and"))} + ln {f2(p("sunny and", "warm"))} = {lnWarm.map((v) => f3(v)).join(" + ")} = {f3(warm.logProb)}
          </p>
          <p className="text-muted-foreground">e^{f3(warm.logProb)} = {f3(warm.prob)}, the same answer.</p>
          <p>
            Why bother? 400 words at probability 0.1 each: 0.1^400 = <span style={{ color: C.redText }}>{tiny === 0 ? "0 in floating point (underflow)" : tiny}</span>, but
            400 × ln 0.1 = {(400 * Math.log(0.1)).toFixed(1)}, no problem.
          </p>
        </Step>

        <Step n={3} title="One round of beam search, width 2" plain="After step 1 the beam holds “very” and “sunny”. Extend both by every next word, then keep the two best.">
          {round2.candidates.map((c) => row(c, round2.beam.includes(c)))}
          <p className="text-muted-foreground">
            “sunny and” ({f3(round2.beam[0].prob)}) beats every path through “very”, which is how beam search recovers from the first step greedy got
            wrong. “cold” was already dropped at step 1, so “cold.” can never be found with width 2.
          </p>
        </Step>

        <Step n={4} title="Normalise for length" plain="score = ln P ÷ length^α. With α = 1 it is the average log-probability per word." tone="update">
          <p>
            α = 0: cold. {f3(cold.logProb)}, sunny and warm {f3(warm.logProb)} →  <span style={{ color: C.amber }}>cold. wins</span>
          </p>
          <p>
            α = 1: cold. {f3(cold.logProb)} ÷ 2 = {f3(score(cold, 1))}, sunny and warm {f3(warm.logProb)} ÷ 3 = {f3(score(warm, 1))} →{" "}
            <span style={{ color: C.green }}>sunny and warm wins</span>
          </p>
          <p className="text-muted-foreground">
            “cold.” is likelier as a whole ({f3(cold.prob)} vs {f3(warm.prob)}) only because it has one word fewer to pay for.
          </p>
        </Step>

        <Step n={5} title="The repetition penalty" plain="For every token already generated, divide its logit by θ (the CTRL paper). Libraries such as Hugging Face multiply negative logits by θ instead, so those go down too." tone="backward">
          <p>logit′ = logit ÷ θ if logit &gt; 0, logit × θ if logit &lt; 0</p>
          <p>
            After “I think that”: “I” 2.60 vs “it” 2.40. With θ = 1.1: 2.60 ÷ 1.1 = {f3(penalise(2.6, 1.1))} &lt; 2.40, so greedy picks “it”.
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default DecodingMath;
