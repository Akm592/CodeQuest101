// "The maths, step by step" for the Embeddings page: cosine similarity by
// hand on two toy words, then one analogy. Numbers come from lib/ml/embeddings.

import * as React from "react";

import { analogy, cosineSimilarity, DIMS, toyVector } from "../../../lib/ml/embeddings";
import { C } from "../colors";
import { Eq, n4, SectionTitle, Step } from "../mathBlocks";

const fmt = (v: number[]) => `[${v.map((x) => +x.toFixed(2)).join(", ")}]`;

const EmbeddingMath: React.FC = () => {
  const a = toyVector("king");
  const b = toyVector("man");
  const d = a.reduce((s, v, i) => s + v * b[i], 0);
  const na = Math.hypot(...a);
  const nb = Math.hypot(...b);
  const an = analogy("king", "man", "woman");
  const q = toyVector("queen");
  return (
    <section aria-labelledby="em-math-title" className="space-y-4">
      <SectionTitle id="em-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          How similar are “king” and “man”? Then, what is king − man + woman? The vectors use the toy dimensions [{DIMS.join(", ")}].
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Write down the two vectors" plain="Each word is a row of the embedding table.">
          <p>king = {fmt(a)}</p>
          <p>man &nbsp;= {fmt(b)}</p>
        </Step>
        <Step n={2} title="Dot product" plain="Multiply matching positions and add them up. It's large when both vectors are big in the same places.">
          <Eq lhs="king · man" rule="Σ kingᵢ × manᵢ" nums={a.map((v, i) => `${v}×${b[i]}`).join(" + ")} result={d} />
        </Step>
        <Step n={3} title="Divide by the lengths" plain="Dividing by both lengths removes the effect of size, leaving only direction: the cosine of the angle between them." tone="backward">
          <Eq lhs="|king|" rule="√(Σ kingᵢ²)" nums={`√${a.reduce((s, v) => s + v * v, 0)}`} result={na} />
          <Eq lhs="|man|" rule="√(Σ manᵢ²)" nums={`√${b.reduce((s, v) => s + v * v, 0)}`} result={nb} />
          <Eq lhs="cos(king, man)" rule="(king · man) ÷ (|king| × |man|)" nums={`${d} ÷ (${n4(na)} × ${n4(nb)})`} result={cosineSimilarity(a, b)} accent={C.violet} />
          <p className="text-muted-foreground">0.82: they share “male” and “grown-up”, and differ only in “royal”.</p>
        </Step>
        <Step n={4} title="king − man + woman" plain="Subtract and add position by position, then find the nearest word to the result." tone="update">
          <p>
            {fmt(a)} − {fmt(b)} + {fmt(toyVector("woman"))}
          </p>
          <p>= {fmt(an.target)}</p>
          <p>queen = {fmt(q)}</p>
          <Eq lhs="cos(result, queen)" rule="nearest of all words except king, man, woman" result={an.ranked[0].score} accent={C.green} />
          <p className="text-muted-foreground">
            Exactly 1 here, because these vectors were built by hand. In real embeddings the result only lands near “queen”, and the trick works for
            some relationships much better than others.
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default EmbeddingMath;
