// "The maths, step by step" for the DBSCAN & Hierarchical page: six points,
// DBSCAN's neighbour counts by hand, then the first merges under each
// linkage and a cut. Every number comes from lib/ml/clustering.

import * as React from "react";

import { agglomerate, clustersAtHeight, cutTree, dbscan, neighbours, type Point } from "../../../lib/ml/clustering";
import { C } from "../colors";
import { Eq, SectionTitle, Step } from "../mathBlocks";

const P: Point[] = [
  { x: 1, y: 1 },
  { x: 1.5, y: 1 },
  { x: 1, y: 1.6 },
  { x: 4, y: 4 },
  { x: 4.5, y: 4 },
  { x: 7, y: 1 },
];
const NAMES = ["A", "B", "C", "D", "E", "F"];
const EPS = 0.8;
const MIN_PTS = 3;
const d = (i: number, j: number) => Math.hypot(P[i].x - P[j].x, P[i].y - P[j].y);
const g = (v: number) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(3)));
const DB = dbscan(P, EPS, MIN_PTS);
const SINGLE = agglomerate(P, "single");
const WARD = agglomerate(P, "ward");
const name = (id: number) => (id < P.length ? NAMES[id] : "");
const CUT = 2;

const ClusterMath: React.FC = () => {
  const counts = P.map((_, i) => neighbours(P, i, EPS));
  const ab = { x: (P[0].x + P[1].x) / 2, y: (P[0].y + P[1].y) / 2 };
  const abToC = Math.hypot(ab.x - P[2].x, ab.y - P[2].y);
  const k = clustersAtHeight(P.length, SINGLE, CUT);
  const cutLabels = cutTree(P.length, SINGLE, k);
  const groups = [...new Set(cutLabels)].map((l) => cutLabels.flatMap((c, i) => (c === l ? [NAMES[i]] : [])).join(""));
  return (
    <section aria-labelledby="cl-math-title" className="space-y-4">
      <SectionTitle id="cl-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          Six points: A (1, 1), B (1.5, 1), C (1, 1.6) close together; D (4, 4) and E (4.5, 4) as a pair; F (7, 1) on its own. First DBSCAN
          with ε = {EPS} and minPts = {MIN_PTS}, then the start of the hierarchical tree.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Distances" plain="Everything below uses the ordinary straight-line (Euclidean) distance between two points.">
          <Eq lhs="d(A, B)" nums="√((1.5 − 1)² + (1 − 1)²)" result={d(0, 1)} />
          <Eq lhs="d(A, C)" nums="√((1 − 1)² + (1.6 − 1)²)" result={d(0, 2)} />
          <Eq lhs="d(B, C)" nums="√((1.5 − 1)² + (1 − 1.6)²)" result={d(1, 2)} />
          <Eq lhs="d(D, E)" nums="√((4.5 − 4)² + (4 − 4)²)" result={d(3, 4)} />
          <p className="text-muted-foreground">Every other pair is more than 3 apart.</p>
        </Step>
        <Step n={2} title="Count the neighbours within ε" plain={`A point is core when at least ${MIN_PTS} points, itself included, lie within ε = ${EPS}.`}>
          {counts.map((near, i) => (
            <p key={i}>
              {NAMES[i]}: {near.map((j) => NAMES[j]).join(", ")} → {near.length}{" "}
              <span style={{ color: near.length >= MIN_PTS ? C.teal : C.redText }}>{near.length >= MIN_PTS ? "core" : "not core"}</span>
            </p>
          ))}
        </Step>
        <Step n={3} title="Join the core points, then label the rest" plain="Core points within ε of each other share a cluster. A non-core point within ε of a core point is a border point; anything else is noise." tone="update">
          <p>
            Cluster 1: {DB.labels.flatMap((l, i) => (l === 0 ? [NAMES[i]] : [])).join(", ")} (all core)
          </p>
          <p>
            Noise: {DB.labels.flatMap((l, i) => (l < 0 ? [NAMES[i]] : [])).join(", ")}
          </p>
          <p className="text-muted-foreground">
            D and E are close to each other, but two points never reach minPts = 3, and neither is near a core point. So DBSCAN calls them noise: a
            pair isn't dense enough to count as a cluster.
          </p>
        </Step>
        <Step n={4} title="Hierarchical: merge the closest pair" plain="Now forget ε. Start with six clusters of one point each and merge the closest two. A–B and D–E tie at 0.5; take A–B first.">
          {SINGLE.slice(0, 2).map((m, i) => (
            <Eq key={i} lhs={`merge ${i + 1}: ${name(m.a)} + ${name(m.b)}`} nums="height" result={m.height} />
          ))}
        </Step>
        <Step n={5} title="How far is C from the cluster {A, B}?" plain="Now one side is a cluster, so you need a rule for cluster-to-cluster distance. That rule is the linkage, and each gives a different answer.">
          <Eq lhs="single (closest pair)" nums={`min(d(A, C), d(B, C)) = min(${g(d(0, 2))}, ${g(d(1, 2))})`} result={Math.min(d(0, 2), d(1, 2))} />
          <Eq lhs="complete (farthest pair)" nums={`max(${g(d(0, 2))}, ${g(d(1, 2))})`} result={Math.max(d(0, 2), d(1, 2))} accent={C.violet} />
          <Eq lhs="average (all pairs)" nums={`(${g(d(0, 2))} + ${g(d(1, 2))}) ÷ 2`} result={(d(0, 2) + d(1, 2)) / 2} accent={C.amber} />
          <Eq lhs="Ward" nums={`√(2·2·1 ÷ 3) × |(1.25, 1) − (1, 1.6)| = 1.1547 × ${g(abToC)}`} result={WARD[2].height} accent={C.sky} />
          <p className="text-muted-foreground">
            Ward measures how much the total squared distance to the cluster centres would grow, so it prefers merging small, tight groups.
          </p>
        </Step>
        <Step n={6} title="Cut the finished tree" plain={`Keep merging until one cluster is left: single linkage's heights are ${SINGLE.map((m) => g(m.height)).join(", ")}. A cut at height ${CUT} keeps every merge below it.`} tone="update">
          <p>
            clusters left at height {CUT} = 6 points − {SINGLE.filter((m) => m.height <= CUT).length} merges below the cut ={" "}
            <span className="font-semibold" style={{ color: C.green }}>
              {k}
            </span>
          </p>
          <p>Clusters: {groups.map((s) => `{${s.split("").join(", ")}}`).join(", ")}</p>
          <p className="text-muted-foreground">
            Unlike DBSCAN, hierarchical clustering never calls anything noise: F simply stays a cluster of one until the last merges.
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default ClusterMath;
