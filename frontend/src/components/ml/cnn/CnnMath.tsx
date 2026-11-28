// "The maths, step by step" for the CNN page: one output by hand, the size
// formula, ReLU and pooling, counting weights, how a kernel weight learns,
// and the receptive field. Every number comes from lib/ml/cnn.

import * as React from "react";

import { cnnParams, conv2d, denseParams, FEATURES, FILTERS, type Grid, KERNELS, outSize, pool, relu } from "../../../lib/ml/cnn";
import { C } from "../colors";
import { Eq, SectionTitle, Step } from "../mathBlocks";

const X: Grid = [
  [0, 1, 1, 0],
  [0, 1, 1, 0],
  [0, 1, 1, 1],
  [0, 0, 1, 1],
];
const K = KERNELS.vertical.grid;
const OUT = conv2d(X, K);
const sgn = (v: number) => (v < 0 ? `(${v})` : String(v));

// Learning: a 3×3 input, a 2×2 kernel, and the gradient arriving at the 2×2 output.
const XS: Grid = [
  [1, 2, 0],
  [0, 1, 3],
  [2, 1, 1],
];
const DELTA: Grid = [
  [0.5, -1],
  [0, 2],
];
const GRAD = conv2d(XS, DELTA);

const CnnMath: React.FC = () => {
  const r = 1;
  const c = 0;
  const terms = K.flatMap((row, a) => row.map((w, b) => `${sgn(w)}·${X[r + a][c + b]}`));
  const pooled = pool(relu(OUT), "max");
  return (
    <section aria-labelledby="cnn-math-title" className="space-y-4">
      <SectionTitle id="cnn-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          A 4×4 picture (1 is ink, 0 is blank) and the vertical-edge kernel from the playground. Compute the feature map, squash it, pool it, then
          see how a kernel learns.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="One output, by hand" plain="Put the kernel on the window that starts at row 2, column 1. Multiply the 9 overlapping pairs and add them up.">
          <p className="text-muted-foreground">window rows 2–4, columns 1–3: {X.slice(r, r + 3).map((row) => `[${row.slice(c, c + 3).join(" ")}]`).join(" ")}</p>
          <Eq lhs="out(2, 1)" nums={terms.join(" + ")} result={OUT[r][c]} accent={OUT[r][c] < 0 ? C.amber : C.teal} />
          <p className="text-muted-foreground">
            Negative: going right, this window goes from blank to ink. The full map is [{OUT.map((row) => row.join(", ")).join("] [")}].
          </p>
        </Step>
        <Step n={2} title="How big is the output?" plain="A k×k kernel moving s pixels at a time over an n×n picture padded with p rings of zeros fits ⌊(n + 2p − k) ÷ s⌋ + 1 times across.">
          <Eq lhs="this example" nums="(4 + 0 − 3) ÷ 1 + 1" result={outSize(4, 3)} />
          <Eq lhs="16×16 digit, 3×3" nums="(16 + 0 − 3) ÷ 1 + 1" result={outSize(16, 3)} />
          <Eq lhs="with padding 1" nums="(16 + 2 − 3) ÷ 1 + 1" result={outSize(16, 3, 1, 1)} accent={C.violet} />
          <Eq lhs="padding 1, stride 2" nums="⌊(16 + 2 − 3) ÷ 2⌋ + 1" result={outSize(16, 3, 2, 1)} accent={C.amber} />
          <p className="text-muted-foreground">Padding 1 keeps the size (“same” padding); stride 2 halves it.</p>
        </Step>
        <Step n={3} title="ReLU, then max pool" plain="ReLU sets negatives to 0, keeping only “this edge is here”. A 2×2 max pool then keeps the largest of each 2×2 block." tone="update">
          <p>after ReLU: [{relu(OUT).map((row) => row.join(", ")).join("] [")}]</p>
          <Eq lhs="max pool" nums={`max(${relu(OUT).flat().join(", ")})`} result={pooled[0][0]} accent={C.green} />
          <p className="text-muted-foreground">The 2×2 map became one number. On the 16×16 digits: 14×14 after the 3×3 kernel, 7×7 after pooling.</p>
        </Step>
        <Step n={4} title="Count the weights" plain="A conv layer's weights don't depend on the picture's size: each filter is just its 9 weights and a bias. A dense layer needs a weight from every pixel to every unit.">
          <Eq lhs={`${FILTERS} filters`} nums={`${FILTERS} × (3·3 + 1)`} result={FILTERS * 10} accent={C.teal} />
          <Eq lhs="final dense layer" nums={`10 × (${FEATURES} + 1)`} result={10 * (FEATURES + 1)} />
          <Eq lhs="the tiny CNN" nums={`${FILTERS * 10} + ${10 * (FEATURES + 1)}`} result={cnnParams()} accent={C.violet} />
          <Eq lhs="dense, 12 hidden" nums="12 × (256 + 1) + 10 × (12 + 1)" result={denseParams(12)} accent={C.amber} />
          <p className="text-muted-foreground">Almost all of the CNN's weights are in its last layer. The part that looks at pixels has only 60.</p>
        </Step>
        <Step n={5} title="How a kernel weight learns" plain="Backpropagation hands each output cell a gradient δ (how much the loss changes if that cell grows). A kernel weight touched every window, so its gradient adds up δ × the pixel it met, over all windows: another convolution, of the input with δ." tone="backward">
          <p className="text-muted-foreground">
            input [{XS.map((row) => row.join(" ")).join("] [")}], 2×2 kernel, δ at the 2×2 output = [{DELTA.map((row) => row.join(" ")).join("] [")}]
          </p>
          <Eq lhs="∂L/∂w(1,1)" nums={`0.5·${XS[0][0]} + (−1)·${XS[0][1]} + 0·${XS[1][0]} + 2·${XS[1][1]}`} result={GRAD[0][0]} accent={C.amber} />
          <Eq lhs="∂L/∂w(1,2)" nums={`0.5·${XS[0][1]} + (−1)·${XS[0][2]} + 0·${XS[1][1]} + 2·${XS[1][2]}`} result={GRAD[0][1]} accent={C.amber} />
          <p className="text-muted-foreground">Then w ← w − learning rate × gradient, exactly as in any network. Weight sharing just means the gradient is a sum.</p>
        </Step>
        <Step n={6} title="How far can a layer see?" plain="One 3×3 layer sees a 3×3 patch. A second 3×3 layer looks at 3×3 of those outputs, each already covering 3×3, so it sees 5×5 pixels. Each extra layer adds k − 1.">
          {[1, 2, 3, 5].map((L) => (
            <Eq key={L} lhs={`${L} layer${L > 1 ? "s" : ""} of 3×3`} nums={`1 + ${L} × (3 − 1)`} result={1 + L * 2} accent={C.sky} />
          ))}
          <p className="text-muted-foreground">Pooling and stride make it grow much faster, which is how deep layers come to see the whole object.</p>
        </Step>
      </ol>
    </section>
  );
};

export default CnnMath;
