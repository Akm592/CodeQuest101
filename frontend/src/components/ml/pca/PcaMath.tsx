// "The maths, step by step" for the PCA page: four points in 2-D, by hand.
// Covariance, eigenvalues from the 2 × 2 formula, the eigenvector, the share
// of variance, and one point projected and rebuilt.

import * as React from "react";

import { covariance, meanOf } from "../../../lib/ml/pca";
import { C } from "../colors";
import { Eq, SectionTitle, Step } from "../mathBlocks";

const X = [
  [2, 2],
  [3, 5],
  [5, 4],
  [6, 7],
];
const n = X.length;
const MU = meanOf(X);
const Z = X.map((r) => r.map((v, j) => v - MU[j]));
const COV = covariance(X);
const [a, b, c] = [COV[0][0], COV[0][1], COV[1][1]];
const MID = (a + c) / 2;
const ROOT = Math.sqrt(((a - c) / 2) ** 2 + b * b);
const L1 = MID + ROOT;
const L2 = MID - ROOT;
const RAW = [b, L1 - a];
const LEN = Math.hypot(RAW[0], RAW[1]);
const V = RAW.map((t) => t / LEN);
const SCORE = Z[0][0] * V[0] + Z[0][1] * V[1];
const BACK = MU.map((m, j) => m + SCORE * V[j]);

const g = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(3).replace(/0+$/, ""));
const sq = (v: number) => (v < 0 ? `(${g(v)})²` : `${g(v)}²`);
const prod = (p: number, q: number) => `${p < 0 ? `(${g(p)})` : g(p)}·${q < 0 ? `(${g(q)})` : g(q)}`;

const PcaMath: React.FC = () => (
  <section aria-labelledby="pca-math-title" className="space-y-4">
    <SectionTitle id="pca-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
      <p>
        Four points: {X.map((p) => `(${p.join(", ")})`).join(", ")}. Find the first principal component by hand, then squash one point down to a
        single number and rebuild it.
      </p>
    </SectionTitle>
    <ol className="space-y-3">
      <Step n={1} title="Centre the data" plain="Subtract the mean of each feature, so the cloud sits around the origin.">
        <Eq lhs="mean x" nums={`(${X.map((p) => p[0]).join(" + ")}) ÷ ${n}`} result={MU[0]} />
        <Eq lhs="mean y" nums={`(${X.map((p) => p[1]).join(" + ")}) ÷ ${n}`} result={MU[1]} />
        <p className="text-muted-foreground">centred: {Z.map((p) => `(${p.map(g).join(", ")})`).join(", ")}</p>
      </Step>
      <Step n={2} title="Build the covariance matrix" plain={`Average products of the centred values (dividing by n − 1 = ${n - 1}). The diagonal is each feature's variance; off it, how they move together.`}>
        <Eq lhs="var(x)" nums={`(${Z.map((p) => sq(p[0])).join(" + ")}) ÷ ${n - 1}`} result={a} />
        <Eq lhs="var(y)" nums={`(${Z.map((p) => sq(p[1])).join(" + ")}) ÷ ${n - 1}`} result={c} />
        <Eq lhs="cov(x, y)" nums={`(${Z.map((p) => prod(p[0], p[1])).join(" + ")}) ÷ ${n - 1}`} result={b} />
        <p className="text-muted-foreground">
          C = [[{a.toFixed(3)}, {b.toFixed(3)}], [{b.toFixed(3)}, {c.toFixed(3)}]]
        </p>
      </Step>
      <Step n={3} title="Its eigenvalues" plain="For a 2 × 2 symmetric matrix [[a, b], [b, c]] there's a formula: λ = (a + c)/2 ± √(((a − c)/2)² + b²). Each λ is the variance along one principal direction.">
        <Eq lhs="(a + c)/2" nums={`(${a.toFixed(3)} + ${c.toFixed(3)}) ÷ 2`} result={MID} />
        <Eq lhs="√(((a − c)/2)² + b²)" nums={`√(${((a - c) / 2).toFixed(3)}² + ${b.toFixed(3)}²)`} result={ROOT} />
        <Eq lhs="λ₁" nums={`${MID.toFixed(4)} + ${ROOT.toFixed(4)}`} result={L1} />
        <Eq lhs="λ₂" nums={`${MID.toFixed(4)} − ${ROOT.toFixed(4)}`} result={L2} accent={C.violet} />
      </Step>
      <Step n={4} title="The first principal component" plain="The direction for λ₁: the vector (b, λ₁ − a) satisfies C v = λ₁ v. Scale it to length 1.">
        <p>
          (b, λ₁ − a) = ({b.toFixed(4)}, {RAW[1].toFixed(4)}), length {LEN.toFixed(4)}
        </p>
        <Eq lhs="PC1 x" nums={`${b.toFixed(4)} ÷ ${LEN.toFixed(4)}`} result={V[0]} />
        <Eq lhs="PC1 y" nums={`${RAW[1].toFixed(4)} ÷ ${LEN.toFixed(4)}`} result={V[1]} />
        <p className="text-muted-foreground">
          check: C·PC1 = ({(a * V[0] + b * V[1]).toFixed(4)}, {(b * V[0] + c * V[1]).toFixed(4)}) = {L1.toFixed(4)} × PC1 ✓
        </p>
      </Step>
      <Step n={5} title="How much does it keep?" plain="The eigenvalues add up to the total variance (the sum of the diagonal). PC1's share is its explained variance." tone="update">
        <Eq lhs="explained by PC1" nums={`${L1.toFixed(4)} ÷ (${L1.toFixed(4)} + ${L2.toFixed(4)})`} result={L1 / (L1 + L2)} accent={C.green} />
      </Step>
      <Step n={6} title="Squash a point to one number, and rebuild it" plain={`The first point, (${X[0].join(", ")}). Its score is the dot product of its centred value with PC1. To rebuild, walk that far along PC1 from the mean.`} tone="update">
        <Eq lhs="score" nums={`${prod(Z[0][0], +V[0].toFixed(4))} + ${prod(Z[0][1], +V[1].toFixed(4))}`} result={SCORE} />
        <Eq lhs="rebuilt x" nums={`${MU[0]} + (${SCORE.toFixed(4)})·${V[0].toFixed(4)}`} result={BACK[0]} />
        <Eq lhs="rebuilt y" nums={`${MU[1]} + (${SCORE.toFixed(4)})·${V[1].toFixed(4)}`} result={BACK[1]} />
        <p className="text-muted-foreground">
          ({BACK.map((v) => v.toFixed(2)).join(", ")}) instead of ({X[0].join(", ")}): close, from one number instead of two. The small miss is the part along PC2 that we threw away.
        </p>
      </Step>
    </ol>
  </section>
);

export default PcaMath;
