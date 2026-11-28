// "The maths, step by step" for the Overfitting page: ridge on a model with a
// single weight, so every number fits on one line, then weight decay and L1.

import * as React from "react";

import { C } from "../colors";
import { Eq, n4, SectionTitle, Step } from "../mathBlocks";

const PTS: [number, number][] = [
  [1, 2],
  [2, 3.5],
];
const LAMBDAS = [0, 1, 5];

const OverfitMath: React.FC = () => {
  const sxy = PTS.reduce((s, [x, y]) => s + x * y, 0);
  const sxx = PTS.reduce((s, [x]) => s + x * x, 0);
  const w = (l: number) => sxy / (sxx + l);
  const lr = 0.05;
  const lam = 1;
  const w0 = 1.8;
  const dataGrad = PTS.reduce((s, [x, y]) => s + 2 * (w0 * x - y) * x, 0);
  return (
    <section aria-labelledby="of-math-title" className="space-y-4">
      <SectionTitle id="of-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          The smallest possible model: one weight, prediction = w × x, and two points ({PTS.map(([x, y]) => `${x}, ${y}`).join(") and (")}). It's too
          small to overfit, but it shows exactly what the penalty does to a weight.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Add a price for big weights" plain="Ridge (L2) regularisation adds λ × w² to the usual squared error. λ (lambda) sets how expensive large weights are.">
          <p>loss(w) = Σ (w × x − y)² + λ × w²</p>
        </Step>
        <Step n={2} title="Solve for the best weight" plain="Set the derivative to zero. λ ends up in the denominator, so a bigger λ means a smaller weight." tone="backward">
          <p className="text-muted-foreground">d loss / dw = 2 Σ (w x − y) x + 2 λ w = 0 &nbsp;⇒&nbsp; w = Σxy ÷ (Σx² + λ)</p>
          {LAMBDAS.map((l) => (
            <Eq key={l} lhs={`w (λ = ${l})`} nums={`${sxy} ÷ (${sxx} + ${l})`} result={w(l)} accent={l ? C.violet : C.teal} />
          ))}
          <p className="text-muted-foreground">Same data, same model: the penalty alone pulls the weight toward 0. With many weights, that is what flattens the wiggles.</p>
        </Step>
        <Step n={3} title="Or: weight decay, in gradient descent" plain="The penalty's gradient is 2λw. Subtracting it every step shrinks the weight by a fixed fraction before the usual update." tone="update">
          <Eq lhs="data gradient at w = 1.8" rule="2 Σ (w x − y) x" result={dataGrad} />
          <Eq lhs="w" rule="(1 − 2ηλ) × w − η × data gradient" nums={`(1 − 2 × ${lr} × ${lam}) × ${w0} − ${lr} × ${n4(dataGrad)}`} result={(1 - 2 * lr * lam) * w0 - lr * dataGrad} accent={C.green} />
          <p className="text-muted-foreground">
            At w = 1.8 the data are happy (gradient 0), but the decay still pulls it down, toward the ridge answer {w(lam).toFixed(2)}. Neural network
            libraries call this weight decay.
          </p>
        </Step>
        <Step n={4} title="L1 pushes to exactly zero" plain="Lasso (L1) charges λ × |w| instead. Its pull is the same size however small w gets, so small weights are pushed all the way to 0 and stay there." tone="update">
          <p>loss(w) = Σ (w × x − y)² + λ × |w|</p>
          <p className="text-muted-foreground">pull from the penalty: λ × sign(w), the same at w = 5 as at w = 0.01</p>
          <p className="text-muted-foreground">L2's pull, 2λw, fades as w shrinks, so it makes weights small but almost never exactly 0.</p>
        </Step>
      </ol>
    </section>
  );
};

export default OverfitMath;
