// "The maths, step by step" for the Logistic Regression page: one student, one
// prediction, one loss, one gradient step. Numbers come from lib/ml/logistic.

import * as React from "react";

import { pointLoss, sigmoid } from "../../../lib/ml/logistic";
import { C } from "../colors";
import { Eq, n4, SectionTitle, Step } from "../mathBlocks";

const W = 1;
const B = -4;
const X = 5.5;
const Y = 0 as const;
const LR = 0.1;

const LogisticMath: React.FC = () => {
  const z = W * X + B;
  const p = sigmoid(z);
  const loss = pointLoss(p, Y);
  const dw = (p - Y) * X;
  const db = p - Y;
  const w2 = W - LR * dw;
  const b2 = B - LR * db;
  const p2 = sigmoid(w2 * X + b2);
  return (
    <section aria-labelledby="lg-math-title" className="space-y-4">
      <SectionTitle id="lg-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          One student studied {X} hours and failed (y = {Y}). The model currently has w = {W} and b = {B}. Here is everything that happens for
          this one student during training.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Score" plain="Exactly what linear regression would compute: a weighted sum plus a bias. It can be any number.">
          <Eq lhs="z" rule="w × x + b" nums={`${W} × ${X} + (${B})`} result={z} />
        </Step>
        <Step n={2} title="Squash it into a probability" plain="The sigmoid turns any score into a number between 0 and 1. A score of 0 gives exactly 0.5.">
          <Eq lhs="p" rule="1 ÷ (1 + e^(−z))" nums={`1 ÷ (1 + e^(−${z}))`} result={p} accent={C.violet} />
          <p className="text-muted-foreground">The model gives this student a {Math.round(p * 100)}% chance of passing. They failed, so it is wrong, and fairly sure of itself.</p>
        </Step>
        <Step n={3} title="Log-loss" plain="Take −ln of the probability the model gave to what really happened. Confident and wrong is punished hard." tone="backward">
          <Eq lhs="loss" rule="−[y ln p + (1 − y) ln(1 − p)]" nums={`−ln(1 − ${n4(p)})`} result={loss} accent={C.redText} />
        </Step>
        <Step
          n={4}
          title="Gradient"
          plain={
            <>
              The calculus works out to something very simple: the error (p − y) times the input. It's the same shape as linear regression's
              gradient, which is no accident.
            </>
          }
          tone="backward"
        >
          <Eq lhs="∂loss/∂w" rule="(p − y) × x" nums={`${n4(p)} × ${X}`} result={dw} />
          <Eq lhs="∂loss/∂b" rule="p − y" nums={`${n4(p)} − ${Y}`} result={db} />
        </Step>
        <Step n={5} title="Update" plain={`Step against the gradient, with learning rate ${LR}. Training does this for every student, averaged, many times over.`} tone="update">
          <Eq lhs="w" rule="w − η × ∂loss/∂w" nums={`${W} − ${LR} × ${n4(dw)}`} result={w2} />
          <Eq lhs="b" rule="b − η × ∂loss/∂b" nums={`${B} − ${LR} × ${n4(db)}`} result={b2} />
          <Eq lhs="new p" rule="σ(w × x + b)" result={p2} accent={C.green} />
          <p className="text-muted-foreground">
            One small step and the chance of passing this student drops from {Math.round(p * 100)}% to {Math.round(p2 * 100)}%: the model moved
            toward the truth.
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default LogisticMath;
