// Vector Search: how vector databases find nearest neighbours without
// measuring everything. Brute force, NSW, HNSW (stepper), IVF, product
// quantisation, LSH, and a measured recall-vs-cost benchmark.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { vectorSearchGuide, vectorSearchGuideStepFor } from "../../lib/guides/mlGuides";
import {
  BENCH,
  bruteForce,
  buildHnswSteps,
  buildIvf,
  buildLsh,
  dist2,
  EASY_QUERY,
  type GraphEvent,
  HNSW_EFS,
  IVF_PROBES,
  kMeans,
  LSH_BITS,
  PLANE,
  PLANE_HNSW,
  PLANE_NSW,
  PLANE_NSW_M,
  recallOf,
  runBenchmark,
  searchIvf,
  searchLsh,
  searchNsw,
  STUCK_QUERY,
  type Vec,
} from "../../lib/ml/vectorSearch";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { vectorFigures } from "./figures/vectorFigures";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, Segmented, Stat } from "./shared";
import { METHOD_COLOR } from "./vectorSearch/vectorColors";
import VectorMath from "./vectorSearch/VectorMath";
import { PointPlot, TradeoffChart } from "./vectorSearch/VectorParts";

const JUMPS: [string, string][] = [
  ["#vs-brute-title", "Brute force"],
  ["#vs-nsw-title", "NSW"],
  ["#vs-hnsw-title", "HNSW"],
  ["#vs-ivf-title", "IVF"],
  ["#vs-pq-title", "PQ"],
  ["#vs-lsh-title", "LSH"],
  ["#vs-bench-title", "Trade-off"],
  ["#vs-choose-title", "Choosing"],
  ["#vs-math-title", "The maths"],
  ["#vs-res-title", "Resources"],
  ["#vs-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "Efficient and robust approximate nearest neighbor search using Hierarchical Navigable Small World graphs",
    source: "Malkov & Yashunin, 2016",
    url: "https://arxiv.org/abs/1603.09320",
    kind: "paper",
    note: "The HNSW paper: the layered graph, the insertion algorithm, the neighbour-selection heuristic and the M, efConstruction and ef settings.",
  },
  {
    title: "Hierarchical Navigable Small Worlds (HNSW)",
    source: "Pinecone, Faiss: The Missing Manual",
    url: "https://www.pinecone.io/learn/series/faiss/hnsw/",
    kind: "course",
    note: "From skip lists and NSW to HNSW, with diagrams and Faiss code for tuning M and ef.",
  },
  {
    title: "Product Quantization: Compressing high-dimensional vectors",
    source: "Pinecone, Faiss: The Missing Manual",
    url: "https://www.pinecone.io/learn/series/faiss/product-quantization/",
    kind: "course",
    note: "Sub-vectors, codebooks and asymmetric distance, built up step by step in Python.",
  },
  {
    title: "Locality Sensitive Hashing: Random Projection",
    source: "Pinecone, Faiss: The Missing Manual",
    url: "https://www.pinecone.io/learn/series/faiss/locality-sensitive-hashing-random-projection/",
    kind: "course",
    note: "Random hyperplanes as hash functions, and why more bits and more tables trade recall against cost.",
  },
  {
    title: "The Faiss library",
    source: "Douze et al., 2024",
    url: "https://arxiv.org/abs/2401.08281",
    kind: "paper",
    note: "A survey of vector search from the team behind Faiss: flat, IVF, PQ, graph indexes, and how to combine them.",
  },
  {
    title: "Faiss indexes",
    source: "Faiss wiki",
    url: "https://github.com/facebookresearch/faiss/wiki/Faiss-indexes",
    kind: "docs",
    note: "The index zoo in one table: IndexFlatL2, IndexIVFFlat, IndexIVFPQ, IndexHNSWFlat, IndexLSH, and what each costs.",
  },
  {
    title: "DiskANN: Fast Accurate Billion-point Nearest Neighbor Search on a Single Node",
    source: "Subramanya et al., NeurIPS 2019",
    url: "https://papers.nips.cc/paper/2019/hash/09853c7fb1d3f8ee67a61b6bf4a7f8e6-Abstract.html",
    kind: "paper",
    note: "A graph index (Vamana) designed to live on SSD, for when a billion vectors won't fit in RAM.",
  },
  {
    title: "ANN-Benchmarks",
    source: "Aumüller, Bernhardsson & Faithfull",
    url: "https://ann-benchmarks.com/",
    kind: "docs",
    note: "Recall against queries per second for dozens of libraries on real datasets: the full-size version of this page's chart.",
  },
  {
    title: "pgvector",
    source: "pgvector on GitHub",
    url: "https://github.com/pgvector/pgvector",
    kind: "docs",
    note: "Vector search inside Postgres, with exact search, IVFFlat (lists, probes) and HNSW (m, ef_construction, ef_search).",
  },
];

const K = 3;
const PLANE_IVF = buildIvf(PLANE, 9, 2);
const PQ_SIZES = [2, 4, 8, 16, 32, 64];
const pct = (v: number, d = 0) => `${(v * 100).toFixed(d)}%`;
const exactIds = (q: Vec, k = K) => bruteForce(q, PLANE, k).hits.map((h) => h.id);

const LabeledSlider: React.FC<{ id: string; label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; shown: React.ReactNode; disabled?: boolean }> = ({
  id,
  label,
  value,
  min,
  max,
  step,
  onChange,
  shown,
  disabled,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider id={id} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} disabled={disabled} aria-label={label} />
  </div>
);

const Legend: React.FC<{ items: [string, string, "dot" | "line" | "ring" | "diamond"][] }> = ({ items }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    {items.map(([color, text, kind]) => (
      <span key={text} className="flex items-center gap-1.5">
        <span
          className={kind === "line" ? "h-0.5 w-4 rounded" : kind === "diamond" ? "h-2.5 w-2.5 rotate-45" : "h-2.5 w-2.5 rounded-full"}
          style={kind === "ring" ? { border: `2px solid ${color}` } : { background: color }}
        />
        {text}
      </span>
    ))}
  </div>
);

const Card: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <Surface variant="card" radius="2xl" className="space-y-1.5 p-4">
    <h3 className="font-semibold text-foreground">{title}</h3>
    <div className="text-sm leading-relaxed text-muted-foreground">{children}</div>
  </Surface>
);

const twoCol = "grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]";

// ---------------------------------------------------------------------------

const Benchmark: React.FC = () => {
  const [data, setData] = React.useState<ReturnType<typeof runBenchmark> | null>(null);
  React.useEffect(() => {
    const t = window.setTimeout(() => setData(runBenchmark()), 30);
    return () => window.clearTimeout(t);
  }, []);
  const [ef, setEf] = React.useState(3);
  const [probe, setProbe] = React.useState(3);
  const [bits, setBits] = React.useState(3);
  if (!data) return <p className="text-sm text-muted-foreground">Building three indexes over 2,000 vectors and timing 40 queries…</p>;
  const pick = (m: string, setting: number) => data.points.find((p) => p.method === m && p.setting === setting)!;
  const h = pick("hnsw", HNSW_EFS[ef]);
  const v = pick("ivf", IVF_PROBES[probe]);
  const l = pick("lsh", LSH_BITS[bits]);
  return (
    <>
      <div className={twoCol}>
        <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
          <TradeoffChart points={data.points} selected={{ hnsw: HNSW_EFS[ef], ivf: IVF_PROBES[probe], lsh: LSH_BITS[bits] }} />
          <Legend
            items={[
              [METHOD_COLOR.hnsw, "HNSW (more ef →)", "line"],
              [METHOD_COLOR.ivf, "IVF (more nprobe →)", "line"],
              [METHOD_COLOR.lsh, "LSH (fewer bits →)", "line"],
            ]}
          />
          <p className="text-xs text-muted-foreground">Up and to the left is better: more of the true top 10, for fewer vectors measured.</p>
        </Surface>
        <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
          <LabeledSlider id="vs-b-ef" label="HNSW ef" value={ef} min={0} max={HNSW_EFS.length - 1} step={1} onChange={setEf} shown={HNSW_EFS[ef]} />
          <LabeledSlider id="vs-b-probe" label="IVF nprobe (of 40 cells)" value={probe} min={0} max={IVF_PROBES.length - 1} step={1} onChange={setProbe} shown={IVF_PROBES[probe]} />
          <LabeledSlider id="vs-b-bits" label="LSH bits per table (8 tables)" value={bits} min={0} max={LSH_BITS.length - 1} step={1} onChange={setBits} shown={LSH_BITS[bits]} />
          <dl className="grid grid-cols-3 gap-2">
            {[
              ["HNSW", h, METHOD_COLOR.hnsw],
              ["IVF", v, METHOD_COLOR.ivf],
              ["LSH", l, METHOD_COLOR.lsh],
            ].map(([name, p, tone]) => (
              <Stat
                key={name as string}
                label={name as string}
                value={
                  <>
                    {pct((p as typeof h).recall)}
                    <span className="block text-[11px] font-normal text-muted-foreground">{pct((p as typeof h).cost, 1)} measured</span>
                  </>
                }
                tone={tone as string}
              />
            ))}
          </dl>
          <p className="text-xs leading-relaxed text-muted-foreground">
            HNSW's graph took {Math.round(data.hnswBuild / BENCH.n)} distance checks per vector to build (M = 12, efConstruction = 80): search is cheap
            because the work moved to build time. At millions of vectors the shares measured get far smaller, since graph search grows roughly with
            log n.
          </p>
        </Surface>
      </div>
      <Surface variant="card" radius="2xl" className="overflow-x-auto p-4">
        <p className="mb-2 text-sm text-foreground">Product quantisation on the same data: every code is scanned, but each vector shrinks from 128 bytes of floats to a few bytes.</p>
        <table className="w-full min-w-[28rem] text-left text-xs">
          <thead className="text-muted-foreground">
            <tr>
              <th className="py-1 font-normal">sub-vectors × codebook</th>
              <th className="py-1 font-normal">bytes per vector</th>
              <th className="py-1 font-normal">smaller by</th>
              <th className="py-1 font-normal">recall@10 (no re-ranking)</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums text-foreground">
            {data.pq.map((r) => (
              <tr key={`${r.m}-${r.ks}`}>
                <td className="py-1">
                  {r.m} × {r.ks}
                </td>
                <td className="py-1">{r.bytes}</td>
                <td className="py-1">{Math.round(128 / r.bytes)}×</td>
                <td className="py-1">{pct(r.recall)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted-foreground">
          Real systems pair them: IVF-PQ picks cells, scans compressed codes, then re-ranks the best few hundred with the full vectors to win the recall
          back.
        </p>
      </Surface>
    </>
  );
};

// ---------------------------------------------------------------------------

const VectorSearchVisualizer: React.FC = () => {
  // Brute force
  const [qb, setQb] = React.useState<Vec>([3.2, 6.8]);

  // NSW
  const [nswQ, setNswQ] = React.useState<Vec>(STUCK_QUERY);
  const [nswEf, setNswEf] = React.useState(1);
  const nsw = React.useMemo(() => {
    const events: GraphEvent[] = [];
    const r = searchNsw(PLANE_NSW, PLANE, nswQ, 1, nswEf, 0, events);
    const path = nswEf === 1 ? [0, ...events.filter((e) => e.kind === "move").map((e) => e.node)] : undefined;
    return { r, path, visited: events.at(-1)?.visited ?? [] };
  }, [nswQ, nswEf]);
  const nswExact = exactIds(nswQ, 1)[0];
  const nswOk = nsw.r.hits[0].id === nswExact;

  // HNSW stepper
  const [hq, setHq] = React.useState<Vec>([6.2, 3.1]);
  const [ef, setEf] = React.useState(6);
  const steps = React.useMemo(() => buildHnswSteps(hq, K, ef), [hq, ef]);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 800 });
  const step = player.current;
  const running = player.status === "running";
  const shown = step ?? steps[0];
  const hLayer = PLANE_HNSW.layers[shown.layer];
  const path = steps
    .slice(0, player.index + 1)
    .filter((s) => s.phase !== "expand" && s.phase !== "done")
    .map((s) => s.node)
    .filter((n, i, a) => i === 0 || a[i - 1] !== n);
  const topLayer = PLANE_HNSW.layers.length - 1;

  // IVF
  const [iq, setIq] = React.useState<Vec>([5.4, 4.6]);
  const [nprobe, setNprobe] = React.useState(1);
  const ivf = searchIvf(PLANE_IVF, PLANE, iq, K, nprobe);
  const ivfRecall = recallOf(ivf.hits, bruteForce(iq, PLANE, K).hits);

  // PQ (2-D vector quantisation)
  const [ksPos, setKsPos] = React.useState(3);
  const ks = PQ_SIZES[ksPos];
  const book = React.useMemo(() => kMeans(PLANE, ks, 12, 4), [ks]);
  const pqErr = PLANE.reduce((s, p, i) => s + dist2(p, book.centres[book.assign[i]]), 0) / PLANE.length;

  // LSH
  const [lq, setLq] = React.useState<Vec>([4.2, 4.4]);
  const [lbits, setLbits] = React.useState(2);
  const lsh = React.useMemo(() => buildLsh(PLANE, lbits, 1, 2), [lbits]);
  const lr = searchLsh(lsh, PLANE, lq, K);
  const lshRecall = recallOf(lr.hits, bruteForce(lq, PLANE, K).hits);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={vectorFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="vs-brute-title" className="space-y-4">
        <SectionTitle id="vs-brute-title" kicker="The baseline" title="Brute force: measure everything">
          <p>
            RAG, recommendations and semantic search all ask the same question: which stored vectors are nearest to this one? The exact answer is
            easy: measure the distance to every vector and keep the k smallest. Here {PLANE.length} points stand in for embeddings (real ones have
            hundreds of dimensions). Click anywhere to move the query.
          </p>
        </SectionTitle>
        <div className={twoCol}>
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <PointPlot points={PLANE} query={qb} onPick={setQb} spokes found={exactIds(qb)} label={`${PLANE.length} points; every one is measured to find the ${K} nearest to the query.`} />
            <Legend
              items={[
                [C.fg, "a stored vector", "dot"],
                [C.teal, `the ${K} nearest`, "dot"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Distances measured" value={PLANE.length} tone={C.amber} />
              <Stat label="Recall" value="100%" tone={C.green} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Always right, and the work grows in a straight line with the data: n vectors × d numbers per query. With a million 768-number
              embeddings that's 768 million multiply-adds for every question.
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Approximate nearest neighbour (ANN) indexes give up a little accuracy, measured as <strong className="text-foreground">recall</strong>{" "}
              (the share of the true top k they return), to measure far fewer vectors. Everything below is a different way to do that.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="vs-nsw-title" className="space-y-4">
        <SectionTitle id="vs-nsw-title" kicker="Graphs, part 1" title="NSW: a navigable small world">
          <p>
            Link each point to its {PLANE_NSW_M} nearest neighbours as it is added. Early points were added when the space was empty, so their links
            are long: highways across the map. That mix of short and long links is a “small world”: any point is a few hops from any other. To
            search, start at the first point and keep hopping to whichever neighbour is closer to the query.
          </p>
        </SectionTitle>
        <div className={twoCol}>
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <PointPlot
              points={PLANE}
              query={nswQ}
              onPick={setNswQ}
              layer={PLANE_NSW}
              visited={nsw.visited}
              path={nsw.path}
              found={[nsw.r.hits[0].id]}
              exact={[nswExact]}
              current={0}
              label={`The NSW graph. Search from node 0 ${nswOk ? "reaches the true nearest" : "gets stuck before the true nearest"}, measuring ${nsw.r.comparisons} vectors.`}
            />
            <Legend
              items={[
                [C.amber, "the walk, and points measured", "line"],
                [C.teal, "where the search ended", "dot"],
                [C.green, "the true nearest", "ring"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented
              label="Search"
              value={nswEf}
              onChange={setNswEf}
              options={[
                { value: 1, label: "Greedy (ef = 1)" },
                { value: 4, label: "Beam (ef = 4)" },
              ]}
            />
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => setNswQ(STUCK_QUERY)}>
                Tricky query
              </Button>
              <Button variant="outline" size="sm" onClick={() => setNswQ(EASY_QUERY)}>
                Easy query
              </Button>
            </div>
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Measured" value={`${nsw.r.comparisons} of ${PLANE.length}`} tone={C.amber} />
              <Stat label="Found the nearest?" value={nswOk ? "Yes" : "No"} tone={nswOk ? C.green : C.redText} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {nswOk
                ? nswEf === 1
                  ? "Greedy hopping worked here: each hop got closer until it reached the true nearest."
                  : "Keeping the 4 best candidates instead of 1 lets the search look past a dead end and recover the true nearest, for a few more measurements."
                : "Stuck in a local minimum: none of this point's neighbours is closer to the query, yet the true nearest (green ring) is elsewhere. Greedy search can't see past it. Try the beam."}
            </p>
            <p className="text-xs text-muted-foreground">Click the plot to try your own query. Big NSW graphs have a second problem: early nodes collect huge numbers of links, so each hop gets expensive.</p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="vs-hnsw-title" className="space-y-4">
        <SectionTitle id="vs-hnsw-title" kicker="Graphs, part 2" title="HNSW: layers of small worlds">
          <p>
            HNSW fixes both problems with a hierarchy, like a skip list. Every point is on layer 0, with short links. A random few also join layer 1,
            fewer still layer 2, and so on, each layer a sparser graph with longer links. Search starts at the top, takes big greedy hops, drops a
            layer, takes smaller hops, and finishes with a beam search of width ef on layer 0. Step through it, change ef, or click to move the query.
          </p>
        </SectionTitle>
        <div className={twoCol}>
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <PointPlot
              points={PLANE}
              query={hq}
              onPick={running ? undefined : setHq}
              layer={hLayer}
              onLayer={new Set(hLayer.keys())}
              visited={shown.visited}
              current={shown.phase === "done" ? undefined : shown.node}
              path={path.length > 1 ? path : undefined}
              found={shown.phase === "done" ? shown.best : shown.phase === "expand" ? shown.best.slice(0, K) : []}
              exact={shown.phase === "done" ? exactIds(hq) : []}
              label={`HNSW layer ${shown.layer} of ${topLayer}: ${hLayer.size} nodes. ${shown.visited.length} vectors measured so far.`}
            />
            <Legend
              items={[
                [C.amber, "path and measured points", "line"],
                [C.teal, `best ${K} so far`, "dot"],
                [C.green, "true nearest (at the end)", "ring"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <div className="flex flex-wrap gap-1.5" aria-label="Layers">
              {PLANE_HNSW.layers
                .map((l, i) => ({ i, n: l.size }))
                .reverse()
                .map(({ i, n }) => (
                  <span
                    key={i}
                    className={`rounded-full border px-2.5 py-1 font-mono text-xs ${i === shown.layer ? "border-primary bg-primary/15 text-foreground" : "border-white/10 text-muted-foreground"}`}
                  >
                    L{i}: {n}
                  </span>
                ))}
            </div>
            <LabeledSlider id="vs-ef" label="ef (beam width on layer 0)" value={ef} min={1} max={12} step={1} onChange={setEf} shown={ef} disabled={running} />
            <VisualizerControls
              status={player.status}
              onPlay={player.play}
              onPause={player.pause}
              onReset={player.reset}
              onStepForward={player.stepForward}
              onStepBack={player.stepBack}
              delayMs={player.delayMs}
              onDelayChange={player.setDelayMs}
              minDelayMs={150}
              maxDelayMs={2500}
              stepMs={50}
              stepIndex={player.index}
              stepCount={player.stepCount}
            />
            <p className="min-h-[5.5rem] text-sm text-foreground" aria-live="polite">
              {step ? step.explanation : `Press Start to search for the ${K} nearest neighbours of the query, from the top layer down.`}
            </p>
          </Surface>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          <Card title="Building it">
            Each new point draws a random top layer: layer l with probability M<sup>−l</sup>. Then it is inserted like a search: greedy down to its
            layer, and on each layer below, a beam search of width <span className="font-mono text-foreground">efConstruction</span> finds the M
            nearest to link to. Here M = {PLANE_HNSW.M}, efConstruction = {PLANE_HNSW.efConstruction}, and the layers hold{" "}
            {PLANE_HNSW.layers.map((l) => l.size).join(", ")} nodes.
          </Card>
          <Card title="The three settings">
            <span className="font-mono text-foreground">M</span>: links per node; more means better recall and more memory.{" "}
            <span className="font-mono text-foreground">efConstruction</span>: effort at build time; better graphs, slower inserts.{" "}
            <span className="font-mono text-foreground">ef</span> (efSearch): effort per query, the dial between recall and latency. Only ef can be
            changed after building.
          </Card>
          <Card title="Why it's the default">
            Excellent recall at low cost, and points can be added at any time. The price is memory: the full vectors plus all the links stay in RAM,
            and deletes are awkward. Qdrant, Weaviate, pgvector, Elasticsearch, OpenSearch, Milvus and Faiss all offer HNSW.
          </Card>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="vs-ivf-title" className="space-y-4">
        <SectionTitle id="vs-ivf-title" kicker="Partitions" title="IVF: search only the nearest cells">
          <p>
            An inverted file index runs{" "}
            <a href="/visualize/kMeans" className="text-primary underline-offset-2 hover:underline">
              k-means
            </a>{" "}
            once to split the vectors into cells (here 9), and stores a list of members for each cell. A query is compared with the 9 centres, then
            only the vectors in the nearest <span className="font-mono">nprobe</span> cells are measured.
          </p>
        </SectionTitle>
        <div className={twoCol}>
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <PointPlot
              points={PLANE}
              query={iq}
              onPick={setIq}
              cells={{ centres: PLANE_IVF.centres, probed: ivf.probed }}
              visited={ivf.probed.flatMap((j) => PLANE_IVF.lists[j])}
              found={ivf.hits.map((h) => h.id)}
              exact={exactIds(iq)}
              label={`9 IVF cells; ${nprobe} probed. ${ivf.comparisons} distances measured; recall ${pct(ivfRecall)}.`}
            />
            <Legend
              items={[
                [C.fg, "cell centre (filled: probed)", "diamond"],
                [C.amber, "measured", "dot"],
                [C.teal, "returned", "dot"],
                [C.green, "true nearest", "ring"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="vs-nprobe" label="nprobe (cells searched)" value={nprobe} min={1} max={9} step={1} onChange={setNprobe} shown={`${nprobe} of 9`} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Measured" value={`${ivf.comparisons} of ${PLANE.length}`} tone={C.amber} />
              <Stat label={`Recall@${K}`} value={pct(ivfRecall)} tone={ivfRecall === 1 ? C.green : C.redText} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              {ivfRecall < 1
                ? "A true neighbour sits just across a cell wall, in a cell that wasn't searched. Raise nprobe."
                : nprobe === 9
                  ? "All 9 cells: exact, and more work than brute force (the 9 centres come on top)."
                  : "Every true neighbour was inside the probed cells. Move the query near a wall to see one escape."}
            </p>
            <p className="text-xs text-muted-foreground">
              Typical settings: about √n cells (a million vectors → ~1,000) and nprobe of 1–5% of them. Cheap to build and small in memory; recall
              drops at cell edges.
            </p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="vs-pq-title" className="space-y-4">
        <SectionTitle id="vs-pq-title" kicker="Compression" title="Product quantisation: vectors as a few bytes">
          <p>
            A million 768-number vectors are 3 GB of floats. Quantisation stores each vector as the id of the nearest entry in a small codebook. In
            2-D below, each point is replaced by its nearest diamond: with 16 diamonds, a 4-bit code. Distances are then computed to the diamonds, a
            little off, but very cheap.
          </p>
        </SectionTitle>
        <div className={twoCol}>
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <PointPlot points={PLANE} query={[-5, -5]} codebook={book} label={`Each point snapped to the nearest of ${ks} codebook entries.`} />
            <Legend
              items={[
                [C.amber, "codebook entry", "diamond"],
                [C.amber, "each point's code", "line"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="vs-ks" label="Codebook size" value={ksPos} min={0} max={PQ_SIZES.length - 1} step={1} onChange={setKsPos} shown={`${ks} (${Math.log2(ks)} bits)`} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Bits per point" value={`${Math.log2(ks)} (not 64)`} tone={C.green} />
              <Stat label="Avg error²" value={pqErr.toFixed(3)} tone={C.amber} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              One codebook for a 768-dimension space would need billions of entries. The “product” trick: cut the vector into m pieces (say 96 pieces
              of 8 numbers) and give each piece its own 256-entry codebook. 96 one-byte codes, and 256⁹⁶ possible combinations.
            </p>
          </Surface>
        </div>
        <Surface variant="card" radius="2xl" className="space-y-3 p-4">
          <p className="text-sm text-foreground">One 8-number vector, cut into 4 pieces, each piece replaced by a code:</p>
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            {[
              ["0.12 −0.80", 37],
              ["0.55 0.02", 201],
              ["−0.33 0.91", 8],
              ["0.70 −0.14", 142],
            ].map(([nums, code], i) => (
              <div key={i} className="flex flex-col items-center gap-1">
                <span className="rounded-lg border border-white/10 bg-black/25 px-2 py-1 text-foreground">{nums}</span>
                <span className="text-muted-foreground">↓</span>
                <span className="rounded-lg px-2 py-1 font-semibold" style={{ background: "hsl(var(--viz-compare) / 0.2)", color: C.amber }}>
                  {code}
                </span>
              </div>
            ))}
            <span className="ml-2 text-muted-foreground">32 bytes of floats → 4 bytes of codes</span>
          </div>
          <p className="text-xs text-muted-foreground">
            At query time, measure the query's pieces against each codebook once (a small table), then each stored vector's distance is just m
            table lookups added up.
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="vs-lsh-title" className="space-y-4">
        <SectionTitle id="vs-lsh-title" kicker="Hashing" title="LSH: random planes as a hash">
          <p>
            Locality-sensitive hashing draws random planes. Each one gives a bit: which side is the vector on? Vectors with the same bits share a
            bucket, and only the query's bucket is searched. Near vectors usually agree on every bit; far ones rarely do. The shaded region is the
            query's bucket.
          </p>
        </SectionTitle>
        <div className={twoCol}>
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <PointPlot
              points={PLANE}
              query={lq}
              onPick={setLq}
              lsh={{ index: lsh, table: 0 }}
              visited={lr.candidates}
              found={lr.hits.map((h) => h.id)}
              exact={exactIds(lq)}
              label={`${lbits} random planes. The query's bucket holds ${lr.candidates.length} points; recall ${pct(lshRecall)}.`}
            />
            <Legend
              items={[
                [C.violet, "random plane", "line"],
                [C.amber, "in the query's bucket", "dot"],
                [C.green, "true nearest", "ring"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="vs-bits" label="Planes (bits per hash)" value={lbits} min={1} max={6} step={1} onChange={setLbits} shown={lbits} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Measured" value={`${lr.candidates.length} of ${PLANE.length}`} tone={C.amber} />
              <Stat label={`Recall@${K}`} value={pct(lshRecall)} tone={lshRecall === 1 ? C.green : C.redText} />
            </dl>
            <p className="text-sm leading-relaxed text-muted-foreground">
              More planes, smaller buckets: less to measure, but a true neighbour on the wrong side of any one plane is lost. Real LSH keeps several
              tables with different random planes and searches the query's bucket in each, so a neighbour split off in one is caught in another.
            </p>
            <p className="text-xs text-muted-foreground">Simple, with no training and easy updates, but it usually needs more memory and gives lower recall than HNSW or IVF on real embeddings.</p>
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="vs-bench-title" className="space-y-4">
        <SectionTitle id="vs-bench-title" kicker="Measured, not claimed" title="The recall–cost trade-off">
          <p>
            Pictures in 2-D only go so far. Here are the three indexes built for real on {BENCH.n.toLocaleString("en")} clustered vectors in{" "}
            {BENCH.dims} dimensions, with {BENCH.queries} queries. For each setting: the share of each query's true top {BENCH.k} returned, and the share
            of vectors measured to get it.
          </p>
        </SectionTitle>
        <Benchmark />
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="vs-choose-title" className="space-y-4">
        <SectionTitle id="vs-choose-title" kicker="In practice" title="Choosing an index" />
        <Surface variant="card" radius="2xl" className="overflow-x-auto p-4">
          <table className="w-full min-w-[44rem] text-left text-xs">
            <thead className="text-muted-foreground">
              <tr>
                {["Index", "Recall", "Memory", "Build", "Adding data", "Good for", "Found in"].map((h) => (
                  <th key={h} className="py-1.5 pr-3 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="align-top text-foreground">
              {[
                ["Flat (brute force)", "Exact", "Vectors only", "None", "Instant", "Under ~100k vectors; checking other indexes", "Every library"],
                ["HNSW", "Very high", "Vectors + links (high)", "Slow", "Easy; deletes awkward", "The default for in-memory search", "Qdrant, Weaviate, pgvector, Elasticsearch, Milvus, Faiss"],
                ["IVF", "Good; drops at cell edges", "Low", "Fast (k-means)", "Easy; retrain cells if data drifts", "Large sets, tighter memory", "Faiss, Milvus, pgvector (IVFFlat)"],
                ["IVF-PQ", "Lower; fix with re-ranking", "Very low", "Moderate", "Easy", "Hundreds of millions of vectors", "Faiss, Milvus"],
                ["LSH", "Lower", "High (many tables)", "Instant", "Easy", "Streaming data, theory", "Faiss, older systems"],
                ["DiskANN / ScaNN", "Very high", "Mostly on SSD / compressed", "Slow", "Varies", "Billions of vectors", "Milvus, Azure, Google (ScaNN)"],
              ].map((row) => (
                <tr key={row[0]} className="border-t border-white/[0.06]">
                  {row.map((c, i) => (
                    <td key={i} className={`py-1.5 pr-3 ${i === 0 ? "font-semibold" : "text-muted-foreground"}`}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </Surface>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          <Card title="Match the metric">
            Use the distance your embedding model was trained for. For cosine similarity, normalise vectors to length 1: then Euclidean distance and
            dot product give the same ranking.{" "}
            <a href="/visualize/embeddings" className="text-primary underline-offset-2 hover:underline">
              Embeddings →
            </a>
          </Card>
          <Card title="Filtering is hard">
            “Nearest, but only from 2024” breaks graph search: filtered-out nodes still carry the links. Vector databases add filter-aware traversal
            or pre-filtering, and it's worth testing.
          </Card>
          <Card title="Measure your recall">
            Run brute force on a sample of queries and compare. Tune ef or nprobe until recall is high enough, then check latency. Don't trust
            defaults blindly.
          </Card>
          <Card title="Why trees don't work here">
            KD-trees and ball trees are exact and fast in 2-D or 3-D, but in hundreds of dimensions every branch is about equally far, so they end up
            checking almost everything.{" "}
            <a href="/visualize/knn" className="text-primary underline-offset-2 hover:underline">
              The curse of dimensionality →
            </a>
          </Card>
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          See vector search used in a full pipeline in{" "}
          <a href="/visualize/rag" className="text-primary underline-offset-2 hover:underline">
            RAG
          </a>{" "}
          and the{" "}
          <a href="/visualize/advancedRag" className="text-primary underline-offset-2 hover:underline">
            Advanced RAG course
          </a>
          .
        </p>
      </section>

      <VectorMath />

      <Resources id="vs-res-title" items={RESOURCES} />

      <div id="vs-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={vectorSearchGuide} activeStageId={step ? vectorSearchGuideStepFor(step) : null} />
      </div>
    </div>
  );
};

export default VectorSearchVisualizer;
