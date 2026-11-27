// "The maths, step by step" for the KNN page: five points, one query, k = 3,
// plain and distance-weighted votes. Numbers come from lib/ml/knn.

import * as React from "react";

import { distance, rank, vote } from "../../../lib/ml/knn";
import { C } from "../colors";
import { Eq, SectionTitle, Step } from "../mathBlocks";

const Q = [4, 5];
const PTS: { name: string; p: number[]; label: number }[] = [
  { name: "A", p: [3.5, 4.5], label: 0 },
  { name: "B", p: [6, 5], label: 2 },
  { name: "C", p: [4, 7], label: 2 },
  { name: "D", p: [2, 6], label: 0 },
  { name: "E", p: [7, 8], label: 2 },
];
const NAME = ["teal", "violet", "amber"];
const TONE = [C.teal, C.violet, C.amber];

const KnnMath: React.FC = () => {
  const ranked = rank(
    Q,
    PTS.map((x) => x.p),
    PTS.map((x) => x.label),
    "euclidean",
  );
  const top = ranked.slice(0, 3);
  const plain = vote(top, 3, false);
  const weighted = vote(top, 3, true);
  return (
    <section aria-labelledby="knn-math-title" className="space-y-4">
      <SectionTitle id="knn-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          A new point at ({Q.join(", ")}) and five labelled points. With k = 3, which class is it? Then, does weighting the votes by distance change
          the answer?
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Measure every distance" plain="Euclidean distance: the straight line, by Pythagoras.">
          {PTS.map((x) => (
            <Eq
              key={x.name}
              lhs={
                <>
                  d(new, <span style={{ color: TONE[x.label] }}>{x.name}</span>)
                </>
              }
              nums={`√((${x.p[0]} − ${Q[0]})² + (${x.p[1]} − ${Q[1]})²)`}
              result={distance(Q, x.p, "euclidean")}
            />
          ))}
        </Step>
        <Step n={2} title="Keep the 3 nearest" plain="Sort by distance and cut after k.">
          <p>
            {ranked.map((r, i) => (
              <span key={r.index} style={{ color: i < 3 ? TONE[r.label] : undefined, opacity: i < 3 ? 1 : 0.45 }}>
                {PTS[r.index].name} ({r.dist.toFixed(3)}){i < ranked.length - 1 ? (i === 2 ? "  |  " : ", ") : ""}
              </span>
            ))}
          </p>
        </Step>
        <Step n={3} title="Vote" plain="One vote each. The majority wins." tone="update">
          <p>
            {plain.tally.map((t, c) => (t ? `${NAME[c]}: ${t}` : null)).filter(Boolean).join(",  ")} → <span style={{ color: TONE[plain.winner] }}>{NAME[plain.winner]}</span>
          </p>
        </Step>
        <Step n={4} title="Or weight each vote by 1 ÷ distance" plain="Closer neighbours count for more. One very close point can outvote two that are further away." tone="update">
          {top.map((r) => (
            <Eq
              key={r.index}
              lhs={
                <>
                  weight <span style={{ color: TONE[r.label] }}>{PTS[r.index].name}</span>
                </>
              }
              nums={`1 ÷ ${r.dist.toFixed(4)}`}
              result={1 / r.dist}
            />
          ))}
          <p>
            {weighted.tally.map((t, c) => (t ? `${NAME[c]}: ${t.toFixed(3)}` : null)).filter(Boolean).join(",  ")} →{" "}
            <span style={{ color: TONE[weighted.winner] }}>{NAME[weighted.winner]}</span>
          </p>
          <p className="text-muted-foreground">
            {weighted.winner !== plain.winner
              ? `The answer flips: ${PTS[top[0].index].name} is so close that its single vote outweighs the other two.`
              : "Same answer here, but the margin changes."}
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default KnnMath;
