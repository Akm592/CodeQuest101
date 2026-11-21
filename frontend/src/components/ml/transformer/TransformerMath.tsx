// "The maths, step by step": one word through the page's layer, with every
// number computed by lib/ml/transformer.

import * as React from "react";

import { D_K, D_MODEL, encoderLayer, makeWeights, positionalEncoding } from "../../../lib/ml/transformer";
import { C } from "../colors";
import { Eq, n4, SectionTitle, Step } from "../mathBlocks";

const SENTENCE = ["the", "cat", "sat"];

const TransformerMath: React.FC = () => {
  const w = makeWeights();
  const t = encoderLayer(SENTENCE, w, { causal: false, positions: true });
  const pe = positionalEncoding(3);
  const pos = 1;
  const word = SENTENCE[pos];
  const head = t.heads[0];
  const q = head.q[pos];
  const k0 = head.k[0];
  const rawScore = q.reduce((s, v, i) => s + v * k0[i], 0);
  const r = t.residual1[pos];
  const mean = r.reduce((s, v) => s + v, 0) / r.length;
  const variance = r.reduce((s, v) => s + (v - mean) ** 2, 0) / r.length;

  return (
    <section aria-labelledby="tf-math-title" className="space-y-4">
      <SectionTitle id="tf-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          Follow the word “{word}” (position {pos}, counting from 0 as the paper does) through the layer, on the sentence “{SENTENCE.join(" ")}”.
          Every number below comes from the same code as the stepper above.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Positional encoding" plain="Even columns use sine, odd columns cosine, each pair with a longer wavelength than the last.">
          <Eq lhs={`PE(${pos}, 0)`} rule="sin(pos / 10000^(0/8))" nums={`sin(${pos})`} result={pe[pos][0]} />
          <Eq lhs={`PE(${pos}, 1)`} rule="cos(pos / 10000^(0/8))" nums={`cos(${pos})`} result={pe[pos][1]} />
          <Eq lhs={`PE(${pos}, 2)`} rule="sin(pos / 10000^(2/8))" nums={`sin(${pos} / 10)`} result={pe[pos][2]} />
          <p className="text-muted-foreground">Position 0 is always [0, 1, 0, 1, …]. Nearby positions get similar codes; far-apart ones differ more.</p>
        </Step>

        <Step n={2} title="One attention score" plain={`How well does “${word}”'s query match “${SENTENCE[0]}”'s key? A dot product, then divide by √d_k.`}>
          <p className="text-muted-foreground">q = [{q.map(n4).join(", ")}]</p>
          <p className="text-muted-foreground">k = [{k0.map(n4).join(", ")}]</p>
          <Eq lhs="q · k" rule="Σ qᵢ kᵢ" result={rawScore} />
          <Eq lhs="score" rule={`q · k ÷ √${D_K}`} nums={`${n4(rawScore)} ÷ ${Math.sqrt(D_K)}`} result={head.scores[pos][0]} />
          <p className="text-muted-foreground">
            Why divide? With d_k numbers multiplied and added, the dot product grows with d_k, and large scores push softmax into putting almost all the weight on one word,
            where its gradients vanish.
          </p>
        </Step>

        <Step n={3} title="Softmax over the row" plain="Exponentiate every score in the row and divide by the total, so the row adds up to 1." tone="backward">
          <p className="text-muted-foreground">scores for “{word}”: [{head.scores[pos].map(n4).join(", ")}]</p>
          {head.weights[pos].map((v, j) => (
            <Eq key={j} lhs={`weight → “${SENTENCE[j]}”`} rule="e^score ÷ Σ e^score" result={v} accent={C.violet} />
          ))}
        </Step>

        <Step n={4} title="Add & Norm on one row" plain="Add the input back, then subtract the row's mean and divide by its standard deviation.">
          <Eq lhs="mean" rule={`Σ ÷ ${D_MODEL}`} result={mean} />
          <Eq lhs="variance" rule={`Σ (v − mean)² ÷ ${D_MODEL}`} result={variance} />
          <Eq lhs="first value" rule="(v − mean) ÷ √(variance + ε)" nums={`(${n4(r[0])} − ${n4(mean)}) ÷ ${n4(Math.sqrt(variance + 1e-6))}`} result={t.norm1[pos][0]} accent={C.amber} />
          <p className="text-muted-foreground">
            A trained model then multiplies by a learned γ and adds a learned β for each column. They start at 1 and 0, which is what this untrained
            layer uses.
          </p>
        </Step>

        <Step n={5} title="The feed-forward network" plain="Two matrix multiplications with a ReLU between them, on this word alone." tone="update">
          <p>
            {D_MODEL} numbers <span className="text-muted-foreground">→ × W₁ (8 × 32) + b₁ →</span> 32 numbers{" "}
            <span className="text-muted-foreground">→ ReLU →</span> {t.hidden[pos].filter((v) => v === 0).length} of them become 0{" "}
            <span className="text-muted-foreground">→ × W₂ (32 × 8) + b₂ →</span> {D_MODEL} numbers
          </p>
          <p className="text-muted-foreground">
            Then Add & Norm once more. The result for “{word}”: [{t.out[pos].map((v) => v.toFixed(2)).join(", ")}].
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default TransformerMath;
