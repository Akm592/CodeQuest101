// "The maths, step by step" for the Vector Search page: what each method
// costs at a million vectors, computed here rather than quoted.

import * as React from "react";

import { C } from "../colors";
import { Eq, SectionTitle, Step } from "../mathBlocks";

const N = 1_000_000;
const D = 768;
const NLIST = 1000;
const NPROBE = 10;
const M = 16;
const PQ_M = 96;
const THETA_NEAR = 30;
const THETA_FAR = 90;
const BITS = 8;
const TABLES = 8;
const fmt = (v: number) => v.toLocaleString("en");
const hit = (deg: number) => 1 - deg / 180;

const VectorMath: React.FC = () => {
  const ivf = NLIST + NPROBE * (N / NLIST);
  const pNear = hit(THETA_NEAR) ** BITS;
  const pFar = hit(THETA_FAR) ** BITS;
  return (
    <section aria-labelledby="vs-math-title" className="space-y-4">
      <SectionTitle id="vs-math-title" kicker="No magic, just arithmetic" title="The maths, step by step">
        <p>
          A realistic index: {fmt(N)} embeddings of {D} numbers each. What does each method cost per query, and why does each one work?
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Brute force" plain="One distance per vector, and each distance is d multiply-adds.">
          <Eq lhs="multiply-adds per query" nums={`${fmt(N)} × ${D}`} result={N * D} />
          <p className="text-muted-foreground">{fmt(N * D)} operations for every single query: about 3 GB of floats read each time.</p>
        </Step>
        <Step n={2} title="IVF" plain={`${fmt(NLIST)} cells of about ${fmt(N / NLIST)} vectors. Measure the query against the cell centres, then scan only the nearest ${NPROBE} cells.`}>
          <Eq lhs="vectors measured" nums={`${fmt(NLIST)} centres + ${NPROBE} × ${fmt(N / NLIST)}`} result={ivf} />
          <Eq lhs="share of brute force" nums={`${fmt(ivf)} ÷ ${fmt(N)}`} result={ivf / N} accent={C.green} />
          <p className="text-muted-foreground">About 1% of the work. The risk: a true neighbour sitting just across a cell wall, in a cell you didn't probe.</p>
        </Step>
        <Step n={3} title="HNSW layers" plain={`Each new point reaches layer l with probability M^−l (here M = ${M}), so each layer keeps about 1/${M} of the one below. Search drops through about log_M(n) layers.`}>
          {[1, 2, 3, 4, 5].map((l) => (
            <Eq key={l} lhs={`nodes on layer ${l}`} nums={`${fmt(N)} × ${M}^−${l}`} result={N * M ** -l} />
          ))}
          <Eq lhs="layers, log₁₆(n)" nums={`ln ${fmt(N)} ÷ ln ${M}`} result={Math.log(N) / Math.log(M)} accent={C.green} />
          <p className="text-muted-foreground">A handful of long hops on the sparse top layers, then a local beam search at the bottom: the cost grows roughly with log n, not n.</p>
        </Step>
        <Step n={4} title="Product quantisation memory" plain={`Cut each vector into ${PQ_M} pieces of ${D / PQ_M} numbers; replace each piece by the id (one byte) of its nearest centroid among 256.`}>
          <Eq lhs="bytes per vector, floats" nums={`${D} × 4`} result={D * 4} />
          <Eq lhs="bytes per vector, PQ" nums={`${PQ_M} × 1`} result={PQ_M} />
          <Eq lhs="whole index, floats (GB)" nums={`${fmt(N)} × ${D * 4} ÷ 10⁹`} result={(N * D * 4) / 1e9} />
          <Eq lhs="whole index, PQ (GB)" nums={`${fmt(N)} × ${PQ_M} ÷ 10⁹`} result={(N * PQ_M) / 1e9} accent={C.green} />
        </Step>
        <Step n={5} title="Why LSH finds near vectors" plain="A random plane separates two vectors at angle θ with probability θ / 180°. Near vectors (small θ) usually agree on every bit; far ones rarely do." tone="update">
          <Eq lhs={`one bit agrees, θ = ${THETA_NEAR}°`} nums={`1 − ${THETA_NEAR}/180`} result={hit(THETA_NEAR)} />
          <Eq lhs={`all ${BITS} bits agree`} nums={`${hit(THETA_NEAR).toFixed(4)}^${BITS}`} result={pNear} />
          <Eq lhs={`caught by 1 of ${TABLES} tables`} nums={`1 − (1 − ${pNear.toFixed(4)})^${TABLES}`} result={1 - (1 - pNear) ** TABLES} accent={C.green} />
          <Eq lhs={`same, far vector θ = ${THETA_FAR}°`} nums={`1 − (1 − 0.5^${BITS})^${TABLES}`} result={1 - (1 - pFar) ** TABLES} accent={C.redText} />
          <p className="text-muted-foreground">More bits make buckets smaller (fewer candidates, but near vectors get split up); more tables catch them again.</p>
        </Step>
      </ol>
    </section>
  );
};

export default VectorMath;
