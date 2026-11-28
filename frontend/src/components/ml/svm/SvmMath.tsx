// "The maths, step by step" for the SVM page: four points, the street the
// solver finds, a new point, the hinge loss, and the kernel trick checked by
// hand. The solution comes from lib/ml/svm.

import * as React from "react";

import { fitSvm, HARD_C, kernelValue, marginWidth, type SvmPoint } from "../../../lib/ml/svm";
import { C } from "../colors";
import { Eq, SectionTitle, Step } from "../mathBlocks";
import { labelColor } from "./svmColors";

const DATA: SvmPoint[] = [
  { x: 1, y: 2, label: -1 },
  { x: 2, y: 1, label: -1 },
  { x: 3, y: 4, label: 1 },
  { x: 4, y: 3, label: 1 },
];
const NAMES = ["A", "B", "P", "Q"];
const M = fitSvm(DATA, HARD_C);
const W = M.w!.map((v) => +v.toFixed(6));
const B = +M.b.toFixed(6);
const AL = M.alpha.map((a) => +a.toFixed(6));
const f = (x: number, y: number) => W[0] * x + W[1] * y + B;
const g = (v: number) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(4)));
const NEW: [number, number] = [2, 4];
const T1 = { x: 3, y: 2, label: -1 };
const T2 = { x: 0, y: 0, label: -1 };
const U = [1, 2];
const V = [2, 1];
const feats = ([a, b]: number[]) => [1, Math.SQRT2 * a, Math.SQRT2 * b, a * a, b * b, Math.SQRT2 * a * b];

const Name: React.FC<{ i: number }> = ({ i }) => <span style={{ color: labelColor(DATA[i].label) }}>{NAMES[i]}</span>;

const SvmMath: React.FC = () => {
  const sv = AL.flatMap((a, i) => (a > 0 ? [i] : []));
  return (
    <section aria-labelledby="svm-math-title" className="space-y-4">
      <SectionTitle id="svm-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          Two teal points, A (1, 2) and B (2, 1), and two amber points, P (3, 4) and Q (4, 3). The solver returns w = ({W.join(", ")}) and b = {B}.
          Check that it's right, use it, and then see what a kernel does.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Every point is on the right side, at least 1 away" plain="The SVM's rule: f(x) = w·x + b, and every training point must have y·f(x) ≥ 1. Points with exactly 1 sit on the edge of the street.">
          {DATA.map((p, i) => (
            <Eq
              key={i}
              lhs={
                <>
                  y·f(<Name i={i} />)
                </>
              }
              nums={`${p.label > 0 ? "+1" : "−1"} × (${W[0]}·${p.x} + ${W[1]}·${p.y} − ${-B})`}
              result={p.label * f(p.x, p.y)}
            />
          ))}
          <p className="text-muted-foreground">All four are exactly 1: every point touches the street.</p>
        </Step>
        <Step n={2} title="How wide is the street?" plain="The edges are the lines f = −1 and f = +1. The distance between them is 2 ÷ |w|, so a smaller w means a wider street. Maximising the street means minimising |w|.">
          <Eq lhs="|w|" nums={`√(${W[0]}² + ${W[1]}²)`} result={Math.hypot(W[0], W[1])} />
          <Eq lhs="width" nums={`2 ÷ ${Math.hypot(W[0], W[1]).toFixed(4)}`} result={marginWidth(M)} accent={C.green} />
        </Step>
        <Step n={3} title="Where w and b come from" plain="w is a weighted sum of the training points, w = Σ αᵢ yᵢ xᵢ, and the weights α are zero for every point except the support vectors. That is the sense in which only they matter.">
          <p className="text-muted-foreground">
            α = ({AL.map((a, i) => `${NAMES[i]}: ${g(a)}`).join(", ")})
          </p>
          <p>
            w = {sv.map((i) => `${g(AL[i])}·(${DATA[i].label > 0 ? "+1" : "−1"})·(${DATA[i].x}, ${DATA[i].y})`).join(" + ")} = ({W.join(", ")})
          </p>
          <Eq
            lhs={
              <>
                b = y − w·x at <Name i={sv[0]} />
              </>
            }
            nums={`${DATA[sv[0]].label} − (${W[0]}·${DATA[sv[0]].x} + ${W[1]}·${DATA[sv[0]].y})`}
            result={B}
          />
          <p className="text-muted-foreground">(With four points all on the edge, the solver only needed two of them; B and Q get α = 0 and could move outward without changing anything.)</p>
        </Step>
        <Step n={4} title="Classify a new point" plain={`Take (${NEW.join(", ")}). The sign of f gives the class; the size says how far from the boundary it is.`} tone="update">
          <Eq lhs={`f(${NEW.join(", ")})`} nums={`${W[0]}·${NEW[0]} + ${W[1]}·${NEW[1]} − ${-B}`} result={f(...NEW)} accent={C.amber} />
          <p className="text-muted-foreground">Positive, so amber. But it's below 1, so it lies inside the street: the model isn't confident.</p>
        </Step>
        <Step n={5} title="The hinge loss" plain="For training with a soft margin, each point costs max(0, 1 − y·f(x)). Points safely outside the street cost nothing; points inside or on the wrong side cost more the further in they are." tone="update">
          {[T1, T2].map((t) => (
            <Eq
              key={t.x}
              lhs={`loss at teal (${t.x}, ${t.y})`}
              nums={`max(0, 1 − (−1)·${g(f(t.x, t.y))})`}
              result={Math.max(0, 1 - t.label * f(t.x, t.y))}
              accent={Math.max(0, 1 - t.label * f(t.x, t.y)) > 0 ? C.redText : C.green}
            />
          ))}
          <p className="text-muted-foreground">Soft-margin SVM minimises ½|w|² + C × (sum of hinge losses): a wide street, traded against points that break it.</p>
        </Step>
        <Step n={6} title="The kernel trick, by hand" plain={`The polynomial kernel K(u, v) = (u·v + 1)². For u = (${U.join(", ")}) and v = (${V.join(", ")}) it equals an ordinary dot product of six made-up features, [1, √2·a, √2·b, a², b², √2·a·b], without ever building them.`}>
          <Eq lhs="(u·v + 1)²" nums={`(${U[0]}·${V[0]} + ${U[1]}·${V[1]} + 1)²`} result={kernelValue({ name: "poly", gamma: 1, degree: 2 }, U, V)} />
          <Eq
            lhs="φ(u)·φ(v)"
            nums={feats(U)
              .map((a, i) => `${g(a)}·${g(feats(V)[i])}`)
              .join(" + ")}
            result={feats(U).reduce((s, a, i) => s + a * feats(V)[i], 0)}
          />
          <Eq lhs="RBF, γ = 0.5" nums={`exp(−0.5 × ((${U[0]} − ${V[0]})² + (${U[1]} − ${V[1]})²))`} result={kernelValue({ name: "rbf", gamma: 0.5, degree: 1 }, U, V)} accent={C.violet} />
          <p className="text-muted-foreground">The RBF kernel is the same trick with infinitely many features: it scores how close two points are, from 1 (the same point) down toward 0.</p>
        </Step>
      </ol>
    </section>
  );
};

export default SvmMath;
