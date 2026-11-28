// DBSCAN & Hierarchical Clustering: where K-Means' round clusters break,
// DBSCAN one point at a time, choosing ε with the k-distance curve, growing
// and cutting a dendrogram, and how the linkage changes the answer.

import { RotateCcw } from "lucide-react";
import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { clusteringGuide, clusteringGuideStepFor } from "../../lib/guides/mlGuides";
import {
  agglomerate,
  buildAggloSteps,
  buildDbscanSteps,
  cutTree,
  DATASET_KEYS,
  DATASETS,
  type DatasetKey,
  dbscan,
  elbow,
  kDistances,
  kMeansLabels,
  type Linkage,
  LINKAGES,
  matchScore,
  type Point,
  STEP_DATA,
  STEP_EPS,
  STEP_MIN_PTS,
  TREE_POINTS,
} from "../../lib/ml/clustering";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import ClusterMath from "./clustering/ClusterMath";
import { groupColors } from "./clustering/clusterColors";
import { ClusterPlot, Dendrogram, KDistancePlot } from "./clustering/ClusterParts";
import { C } from "./colors";
import { densityFigures } from "./figures/densityFigures";
import { SectionTitle } from "./mathBlocks";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures, Segmented, Stat } from "./shared";
import { DataFitCard } from "./DataFitCard";

const JUMPS: [string, string][] = [
  ["#cl-compare-title", "Try it"],
  ["#cl-steps-title", "DBSCAN step by step"],
  ["#cl-eps-title", "Choosing ε"],
  ["#cl-tree-title", "Dendrograms"],
  ["#cl-link-title", "Linkage"],
  ["#cl-catch-title", "The catch"],
  ["#cl-math-title", "The maths"],
  ["#cl-res-title", "Resources"],
  ["#cl-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "Clustering with DBSCAN, Clearly Explained!!!",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=RDZUdRSDOok",
    kind: "video",
    note: "Core points, border points and noise, drawn out one point at a time, and why DBSCAN copes with nested shapes.",
  },
  {
    title: "StatQuest: Hierarchical Clustering",
    source: "StatQuest with Josh Starmer",
    url: "https://www.youtube.com/watch?v=7xHsRkOdVwo",
    kind: "video",
    note: "Merging the most similar pairs, the different ways to compare clusters, and how to read the dendrogram.",
  },
  {
    title: "A Density-Based Algorithm for Discovering Clusters in Large Spatial Databases with Noise",
    source: "Ester, Kriegel, Sander & Xu, KDD 1996",
    url: "https://cdn.aaai.org/KDD/1996/KDD96-037.pdf",
    kind: "paper",
    note: "The original DBSCAN paper: density-reachability, core points, and the sorted k-dist plot for picking ε.",
  },
  {
    title: "How HDBSCAN Works",
    source: "hdbscan documentation, Leland McInnes",
    url: "https://hdbscan.readthedocs.io/en/latest/how_hdbscan_works.html",
    kind: "docs",
    note: "The fix for uneven density: build a tree over every ε at once and keep the clusters that last. Joins this page's two halves.",
  },
  {
    title: "An Introduction to Statistical Learning, chapter 12",
    source: "James, Witten, Hastie & Tibshirani",
    url: "https://www.statlearning.com/",
    kind: "book",
    note: "Unsupervised learning, with a careful section on hierarchical clustering, linkages and reading dendrograms. Free PDF.",
  },
  {
    title: "Clustering",
    source: "scikit-learn user guide",
    url: "https://scikit-learn.org/stable/modules/clustering.html",
    kind: "docs",
    note: "DBSCAN, HDBSCAN, OPTICS and AgglomerativeClustering in practice, with the famous chart comparing every method on the same toy shapes.",
  },
  {
    title: "scipy.cluster.hierarchy.linkage",
    source: "SciPy reference",
    url: "https://docs.scipy.org/doc/scipy/reference/generated/scipy.cluster.hierarchy.linkage.html",
    kind: "docs",
    note: "The exact formulas for single, complete, average, centroid and Ward linkage, and the merge-table format this page uses.",
  },
];

const pct = (v: number) => `${Math.round(v * 100)}%`;
const STEP_POINTS = STEP_DATA.points;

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

type Mark = "dot" | "ring" | "hollow" | "cross" | "dash";
const Legend: React.FC<{ items: [string, string, Mark][] }> = ({ items }) => (
  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
    {items.map(([color, text, kind]) => (
      <span key={text} className="flex items-center gap-1.5">
        {kind === "cross" ? (
          <span className="font-mono text-sm leading-none" style={{ color }}>
            ×
          </span>
        ) : kind === "dash" ? (
          <span className="h-0 w-4 border-t-2 border-dashed" style={{ borderColor: color }} />
        ) : (
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={kind === "dot" ? { background: color } : { border: `2px ${kind === "ring" ? "dashed" : "solid"} ${color}` }}
          />
        )}
        {text}
      </span>
    ))}
  </div>
);

const DATASET_OPTIONS = DATASET_KEYS.map((k) => ({ value: k, label: DATASETS[k].label }));
const LINK_NAME: Record<Linkage, string> = { single: "Single", complete: "Complete", average: "Average", ward: "Ward" };

const COMPARE_NOTE: Record<DatasetKey, string> = {
  moons: "Two crescents that hook into each other. K-Means draws a straight border and cuts both moons in half; DBSCAN walks along each curve because the points along it are dense, and leaves the scattered points out as noise.",
  rings: "A blob inside a ring. No centre-based method can win: the ring's centre is the blob's centre. DBSCAN just follows the density, so the ring is one cluster however it curves.",
  blobs: "Round groups, K-Means' home ground, plus scattered noise. Both find the three groups; K-Means also has to put every noise point in some group, while DBSCAN can say “none”.",
  density: "A tight group next to a sparse one. Here the tables turn: K-Means does well, while DBSCAN, with one ε for both, keeps the tight group but dissolves most of the sparse one into noise.",
};

const ClusteringVisualizer: React.FC = () => {
  // 1. Compare
  const [cmpKey, setCmpKey] = React.useState<DatasetKey>("moons");
  const cmp = DATASETS[cmpKey];
  const cmpKm = React.useMemo(() => kMeansLabels(cmp.points, cmp.k), [cmp]);
  const cmpDb = React.useMemo(() => dbscan(cmp.points, cmp.eps, cmp.minPts), [cmp]);

  // 2. DBSCAN stepper
  const [stepPoints, setStepPoints] = React.useState<Point[]>(STEP_POINTS);
  const [stepEps, setStepEps] = React.useState(STEP_EPS);
  const [stepMin, setStepMin] = React.useState(STEP_MIN_PTS);
  const dbSteps = React.useMemo(() => buildDbscanSteps(stepPoints, stepEps, stepMin), [stepPoints, stepEps, stepMin]);
  const dbPlayer = useAlgorithmPlayer(dbSteps, { initialDelayMs: 500 });
  const dbStep = dbPlayer.current;
  const dbShown = dbStep ?? dbSteps[0];
  const dbLocked = dbPlayer.status === "running";
  const dbKinds = dbStep ? dbStep.kinds : stepPoints.map(() => "unvisited" as const);
  const countKind = (k: string) => dbKinds.filter((x) => x === k).length;

  // 3. Choosing ε
  const [epsKey, setEpsKey] = React.useState<DatasetKey>("moons");
  const epsData = DATASETS[epsKey];
  const [eps, setEps] = React.useState(DATASETS.moons.eps);
  const [minPts, setMinPts] = React.useState(DATASETS.moons.minPts);
  const pickEpsData = (k: DatasetKey) => {
    setEpsKey(k);
    setEps(DATASETS[k].eps);
    setMinPts(DATASETS[k].minPts);
  };
  const epsRes = React.useMemo(() => dbscan(epsData.points, eps, minPts), [epsData, eps, minPts]);
  const kd = React.useMemo(() => kDistances(epsData.points, minPts), [epsData, minPts]);
  const knee = elbow(kd);
  const epsNoise = epsRes.labels.filter((l) => l < 0).length;
  const setEpsClamped = (v: number) => setEps(Math.min(2, Math.max(0.2, Math.round(v * 20) / 20)));

  // 4. Dendrogram
  const [linkage, setLinkage] = React.useState<Linkage>("single");
  const merges = React.useMemo(() => agglomerate(TREE_POINTS, linkage), [linkage]);
  const treeSteps = React.useMemo(() => buildAggloSteps(TREE_POINTS, linkage), [linkage]);
  const treePlayer = useAlgorithmPlayer(treeSteps, { initialDelayMs: 900 });
  const treeStep = treePlayer.current;
  const growing = !!treeStep && !treeStep.done;
  const nTree = TREE_POINTS.length;
  const [keepK, setKeepK] = React.useState(3);
  const cutLabels = React.useMemo(() => cutTree(nTree, merges, keepK), [nTree, merges, keepK]);
  const cutH = keepK >= nTree ? merges[0].height / 2 : keepK <= 1 ? merges[nTree - 2].height * 1.04 : (merges[nTree - keepK - 1].height + merges[nTree - keepK].height) / 2;
  const treeLabels = growing ? treeStep.labels : cutLabels;
  const treeColors = groupColors(treeLabels);
  const pickHeight = (h: number) => setKeepK(Math.max(1, Math.min(nTree, nTree - merges.filter((m) => m.height <= h).length)));
  // The natural k: the cut that sits in the tallest stretch of the tree with no merges.
  const naturalK = React.useMemo(() => {
    let best = 2;
    let widest = -1;
    for (let k = 2; k < nTree; k++) {
      const g = merges[nTree - k].height - merges[nTree - k - 1].height;
      if (g > widest) {
        widest = g;
        best = k;
      }
    }
    return best;
  }, [merges, nTree]);

  // 5. Linkage matters
  const [linkKey, setLinkKey] = React.useState<DatasetKey>("moons");
  const [withNoise, setWithNoise] = React.useState<"on" | "off">("off");
  const linkData = React.useMemo(() => {
    const d = DATASETS[linkKey];
    const keep = d.points.flatMap((_, i) => (withNoise === "on" || d.truth[i] >= 0 ? [i] : []));
    return { points: keep.map((i) => d.points[i]), truth: keep.map((i) => d.truth[i]), k: d.k };
  }, [linkKey, withNoise]);
  const linkResults = React.useMemo(
    () =>
      LINKAGES.map((l) => {
        const labels = cutTree(linkData.points.length, agglomerate(linkData.points, l), linkData.k);
        const sizes = new Map<number, number>();
        labels.forEach((c) => sizes.set(c, (sizes.get(c) ?? 0) + 1));
        return { linkage: l, labels, score: matchScore(labels, linkData.truth), biggest: Math.max(...sizes.values()) };
      }),
    [linkData],
  );
  const scoreOf = (l: Linkage) => linkResults.find((r) => r.linkage === l)!.score;

  const activeStage = treeStep ? clusteringGuideStepFor(treeStep) : dbStep ? clusteringGuideStepFor(dbStep) : null;

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={densityFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <DataFitCard page="clustering" />
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cl-compare-title" className="space-y-4">
        <SectionTitle id="cl-compare-title" kicker="Start here" title="Where K-Means breaks">
          <p>
            <a href="/visualize/kMeans" className="text-primary underline-offset-2 hover:underline">
              K-Means
            </a>{" "}
            gives every point to its nearest centre, so it can only make round clusters, and it needs to be told how many. Real groups are often
            curved, nested or full of stray points. Pick a dataset and compare it with DBSCAN, which looks for dense regions instead.
          </p>
        </SectionTitle>
        <Segmented label="Dataset" value={cmpKey} onChange={setCmpKey} options={DATASET_OPTIONS} />
        <div className="grid gap-4 md:grid-cols-2">
          {[
            { title: `K-Means, k = ${cmp.k}`, labels: cmpKm, kinds: undefined, score: matchScore(cmpKm, cmp.truth), clusters: cmp.k, noise: 0 },
            {
              title: `DBSCAN, ε = ${cmp.eps}, minPts = ${cmp.minPts}`,
              labels: cmpDb.labels,
              kinds: cmpDb.kinds,
              score: matchScore(cmpDb.labels, cmp.truth),
              clusters: cmpDb.clusters,
              noise: cmpDb.labels.filter((l) => l < 0).length,
            },
          ].map((m) => (
            <Surface key={m.title} variant="card" radius="2xl" className="min-w-0 space-y-3 p-3 sm:p-4">
              <h3 className="px-1 font-semibold text-foreground">{m.title}</h3>
              <ClusterPlot
                points={cmp.points}
                labels={m.labels}
                kinds={m.kinds}
                label={`${cmp.label}: ${m.title} finds ${m.clusters} clusters${m.noise ? ` and ${m.noise} noise points` : ""}; ${pct(m.score)} of points are grouped as they were drawn.`}
              />
              <dl className="grid grid-cols-3 gap-2">
                <Stat label="Grouped right" value={pct(m.score)} tone={m.score >= 0.9 ? C.green : m.score < 0.7 ? C.redText : C.amber} />
                <Stat label="Clusters" value={m.clusters} />
                <Stat label="Noise" value={m.kinds ? m.noise : "–"} />
              </dl>
            </Surface>
          ))}
        </div>
        <Legend
          items={[
            [C.teal, "a cluster (one colour each)", "dot"],
            [C.teal, "DBSCAN border point", "hollow"],
            [C.muted, "noise: in no cluster", "cross"],
          ]}
        />
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{COMPARE_NOTE[cmpKey]}</p>
        <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
          “Grouped right” matches each found cluster to the true shape it overlaps most, and counts a scattered point as right only when it's
          called noise. K-Means can't call anything noise, so it loses those points by design.
        </p>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cl-steps-title" className="space-y-4">
        <SectionTitle id="cl-steps-title" kicker="How it works" title="DBSCAN, one point at a time">
          <p>
            Go through the points in order. A point with at least minPts points inside its ε-circle (itself included) is a core point and starts a
            cluster. The cluster then spreads: every neighbour joins, and every neighbour that is core too passes the spread on. Points that are
            near a core point but not core themselves join as border points and stop the spread. The rest are noise. Click the plot to add points.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <ClusterPlot
              points={stepPoints}
              labels={dbShown.labels}
              kinds={dbKinds}
              eps={stepEps}
              discs={!!dbStep}
              current={dbStep?.current ?? -1}
              near={dbStep?.near ?? []}
              queue={dbStep?.queue ?? []}
              onPick={dbLocked ? undefined : (p) => setStepPoints((ps) => [...ps, { x: +p.x.toFixed(2), y: +p.y.toFixed(2) }])}
              label={dbStep ? dbStep.explanation : `${stepPoints.length} points, not yet visited. ε = ${stepEps}, minPts = ${stepMin}. Click to add a point.`}
            />
            <Legend
              items={[
                [C.teal, "core point", "dot"],
                [C.teal, "border point", "hollow"],
                [C.muted, "noise", "cross"],
                [C.amber, "queued to expand", "ring"],
                [C.fg, "ε-circle of the point being checked", "dash"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <LabeledSlider id="cl-step-eps" label="ε (neighbourhood radius)" value={stepEps} min={0.4} max={1.6} step={0.05} onChange={setStepEps} shown={stepEps.toFixed(2)} disabled={dbLocked} />
            <LabeledSlider id="cl-step-min" label="minPts (counting the point itself)" value={stepMin} min={2} max={8} step={1} onChange={setStepMin} shown={stepMin} disabled={dbLocked} />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Clusters" value={dbShown.clusters} tone={C.teal} />
              <Stat label="Core" value={countKind("core")} />
              <Stat label="Border" value={countKind("border")} />
              <Stat label="Noise" value={countKind("noise")} tone={C.muted} />
            </dl>
            <VisualizerControls
              status={dbPlayer.status}
              onPlay={dbPlayer.play}
              onPause={dbPlayer.pause}
              onReset={dbPlayer.reset}
              onStepForward={dbPlayer.stepForward}
              onStepBack={dbPlayer.stepBack}
              delayMs={dbPlayer.delayMs}
              onDelayChange={dbPlayer.setDelayMs}
              minDelayMs={100}
              maxDelayMs={1500}
              stepMs={50}
              stepIndex={dbPlayer.index}
              stepCount={dbPlayer.stepCount}
            />
            <p className="min-h-[6rem] text-sm text-foreground" aria-live="polite">
              {dbStep ? dbStep.explanation : "Press Start to run DBSCAN through the points in order."}
            </p>
            {stepPoints.length !== STEP_POINTS.length && (
              <Button variant="outline" size="sm" className="self-start" disabled={dbLocked} onClick={() => setStepPoints(STEP_POINTS)}>
                <RotateCcw /> Original points
              </Button>
            )}
          </Surface>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cl-eps-title" className="space-y-4">
        <SectionTitle id="cl-eps-title" kicker="The two settings" title="Choosing ε and minPts">
          <p>
            DBSCAN has no k, but ε matters a lot. Too small and everything is noise; too big and the clusters run together. The classic trick is
            the k-distance plot: for every point, measure the distance to its minPts-th nearest neighbour and sort them. Points inside clusters
            have small distances; noise has big ones. Put ε near the elbow where the curve shoots up. Click the curve to set ε.
          </p>
        </SectionTitle>
        <Segmented label="Dataset" value={epsKey} onChange={pickEpsData} options={DATASET_OPTIONS} />
        <div className="grid gap-4 lg:grid-cols-2">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <ClusterPlot
              points={epsData.points}
              labels={epsRes.labels}
              kinds={epsRes.kinds}
              eps={eps}
              discs
              label={`${epsData.label} with ε = ${eps.toFixed(2)} and minPts = ${minPts}: ${epsRes.clusters} clusters and ${epsNoise} noise points.`}
            />
            <p className="text-center text-xs text-muted-foreground">Shading: the ε-circles of the core points. A cluster is a connected patch of them.</p>
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-3 sm:p-4">
            <KDistancePlot values={kd} eps={eps} k={minPts} onPickEps={setEpsClamped} />
            <p className="-mt-2 text-center text-xs text-muted-foreground">Every point's distance to its {minPts}th nearest point (itself counted first), sorted from small to large.</p>
            <LabeledSlider id="cl-eps" label="ε" value={eps} min={0.2} max={2} step={0.05} onChange={setEps} shown={eps.toFixed(2)} />
            <LabeledSlider id="cl-min" label="minPts" value={minPts} min={2} max={10} step={1} onChange={setMinPts} shown={minPts} />
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setEpsClamped(knee)}>
                Jump to the elbow ({knee.toFixed(2)})
              </Button>
            </div>
            <dl className="grid grid-cols-3 gap-2">
              <Stat label="Clusters" value={epsRes.clusters} tone={C.teal} />
              <Stat label="Noise" value={epsNoise} tone={C.muted} />
              <Stat label="Grouped right" value={pct(matchScore(epsRes.labels, epsData.truth))} tone={C.green} />
            </dl>
          </Surface>
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {epsKey === "density"
            ? "Uneven density has no good ε. Small enough for the tight group, and the sparse one falls apart into noise; big enough for the sparse group, and it starts swallowing the tight one. The k-distance curve shows it: two separate rises instead of one elbow. HDBSCAN fixes this by trying every ε at once and keeping the clusters that last longest."
            : epsRes.clusters === 0
              ? "ε is so small that no point is core: everything is noise."
              : epsRes.clusters === 1 && epsData.k > 1
                ? "ε is too big: the ε-circles overlap across the gaps, so the groups chain into one."
                : epsNoise > epsData.points.length * 0.3
                  ? "Lots of noise: ε is on the small side, so the thinner parts of each group can't reach minPts."
                  : "The elbow is a starting point, not an answer: nudge ε up or down and watch how stable the clusters are. A rule of thumb for minPts is about twice the number of features, and at least 3."}
        </p>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cl-tree-title" className="space-y-4">
        <SectionTitle id="cl-tree-title" kicker="A different idea" title="Hierarchical clustering: grow a tree, then cut it">
          <p>
            Agglomerative clustering starts with every point as its own cluster and merges the two closest clusters, again and again, until one is
            left. The dendrogram below records every merge at its height (the distance at that merge). Press Start to watch it grow, then move the
            cut to choose how many clusters you want, without running anything again.
          </p>
        </SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-2 p-3 sm:p-4">
            <ClusterPlot
              points={TREE_POINTS}
              labels={treeLabels}
              colors={treeColors}
              numbered
              segment={growing && treeStep.last ? { from: treeStep.last.from, to: treeStep.last.to, text: treeStep.last.height.toFixed(2) } : null}
              label={growing ? treeStep.explanation : `${nTree} numbered points, cut into ${keepK} clusters with ${linkage} linkage.`}
            />
            <Legend
              items={[
                [C.idle, "a point still on its own", "dot"],
                [C.fg, linkage === "single" ? "the closest pair that set the merge distance" : linkage === "complete" ? "the farthest pair that set the merge distance" : "between the two clusters' centres", "dash"],
              ]}
            />
          </Surface>
          <Surface variant="card" radius="2xl" className="flex min-w-0 flex-col gap-4 p-4">
            <Segmented label="Linkage" value={linkage} onChange={setLinkage} disabled={treePlayer.status === "running"} options={LINKAGES.map((l) => ({ value: l, label: LINK_NAME[l] }))} />
            <VisualizerControls
              status={treePlayer.status}
              onPlay={treePlayer.play}
              onPause={treePlayer.pause}
              onReset={treePlayer.reset}
              onStepForward={treePlayer.stepForward}
              onStepBack={treePlayer.stepBack}
              delayMs={treePlayer.delayMs}
              onDelayChange={treePlayer.setDelayMs}
              minDelayMs={150}
              maxDelayMs={2000}
              stepMs={50}
              stepIndex={treePlayer.index}
              stepCount={treePlayer.stepCount}
            />
            <dl className="grid grid-cols-2 gap-2">
              <Stat label="Clusters" value={growing ? treeStep.clusters : keepK} tone={C.teal} />
              <Stat label="Merges" value={growing ? treeStep.merged : `${nTree - keepK} of ${nTree - 1}`} />
            </dl>
            <p className="min-h-[5.5rem] text-sm text-foreground" aria-live="polite">
              {treeStep
                ? treeStep.explanation
                : `The full tree for ${linkage} linkage is drawn below. Press Start to build it one merge at a time.`}
            </p>
          </Surface>
        </div>
        <Surface variant="card" radius="2xl" className="space-y-3 p-3 sm:p-4">
          <div className="mx-auto max-w-3xl space-y-3">
            <Dendrogram
              n={nTree}
              merges={merges}
              shown={growing ? treeStep.merged : merges.length}
              cut={growing ? null : cutH}
              leafColors={treeColors}
              onPickHeight={growing ? undefined : pickHeight}
              label={growing ? `The dendrogram so far: ${treeStep.merged} merges.` : `The dendrogram for ${linkage} linkage, cut at ${cutH.toFixed(2)} into ${keepK} clusters. Click it to move the cut.`}
            />
            <LabeledSlider id="cl-cut" label="Clusters to keep (moves the cut)" value={keepK} min={1} max={nTree} step={1} onChange={setKeepK} shown={keepK} disabled={growing} />
            <p className="text-sm leading-relaxed text-muted-foreground">
              {growing
                ? "Each new link joins two branches at the height where they merged. Low links: close points. High links: far-apart groups."
                : keepK === naturalK
                  ? `The cut sits in the tallest stretch with no merges, between heights ${merges[nTree - keepK - 1].height.toFixed(2)} and ${merges[nTree - keepK].height.toFixed(2)}: it can move a lot without changing the answer. That's the sign of a natural number of clusters, here ${keepK}.`
                  : `Look for the tallest stretch of the tree with no merges in it and cut there: that's the number of clusters the data suggests most strongly (${naturalK} for ${linkage} linkage). Click the dendrogram to place the cut.`}
            </p>
          </div>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cl-link-title" className="space-y-4">
        <SectionTitle id="cl-link-title" kicker="One choice, four answers" title="Linkage matters">
          <p>
            Once a cluster has several points, “distance between clusters” needs a rule. Each panel cuts its tree at the true number of groups.
            Single linkage follows chains, so it traces curves perfectly, until a few stray points build a bridge. Complete, average and Ward keep
            clusters compact and round, like K-Means.
          </p>
        </SectionTitle>
        <div className="flex flex-wrap items-end gap-x-6 gap-y-4">
          <Segmented label="Dataset" value={linkKey} onChange={setLinkKey} options={DATASET_OPTIONS} />
          <Segmented
            label="Scattered noise"
            value={withNoise}
            onChange={setWithNoise}
            options={[
              { value: "off", label: "Off" },
              { value: "on", label: "On" },
            ]}
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {linkResults.map((r) => (
            <Surface key={r.linkage} variant="card" radius="2xl" className="min-w-0 space-y-2 p-3">
              <div className="flex items-baseline justify-between px-1">
                <h3 className="font-semibold text-foreground">{LINK_NAME[r.linkage]}</h3>
                <span className="font-mono text-sm tabular-nums" style={{ color: r.score >= 0.9 ? C.green : r.score < 0.7 ? C.redText : C.amber }}>
                  {pct(r.score)}
                </span>
              </div>
              <ClusterPlot points={linkData.points} labels={r.labels} colors={r.labels.map((l) => (l < 0 ? C.idle : [C.teal, C.violet, C.amber, C.sky][l % 4]))} size={300} label={`${LINK_NAME[r.linkage]} linkage cut into ${linkData.k} clusters: ${pct(r.score)} grouped right; the biggest cluster has ${r.biggest} of ${linkData.points.length} points.`} />
            </Surface>
          ))}
        </div>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          {withNoise === "on" && scoreOf("single") < 0.7
            ? "With noise, single linkage collapses: the stray points are the last to join anything, so cutting into a few clusters gives one giant cluster plus a few lonely strays. Robust methods (average, Ward, or DBSCAN with its noise label) are the fix."
            : scoreOf("single") > 0.95 && scoreOf("ward") < 0.9
              ? "Without noise, single linkage is perfect: each moon or ring is a chain of close neighbours. Ward, complete and average want compact groups, so they cut across the curves, much as K-Means does. Now turn the noise on."
              : linkKey === "density"
                ? "Single linkage can't separate groups that almost touch: one short hop links them. The compact linkages split them cleanly."
                : "On round, well separated groups every linkage agrees. The differences only show on curved shapes and noisy data."}
        </p>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="cl-catch-title" className="space-y-4">
        <SectionTitle id="cl-catch-title" kicker="Know their limits" title="The catch, and which to use" />
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-4">
          {[
            ["One density for everything", "DBSCAN's single ε can't fit a tight cluster and a sparse one together. HDBSCAN and OPTICS handle uneven density by trying every ε.", null, null],
            ["Scale first", "ε is one radius in every direction, and linkages use distances too, so a feature in big units dominates. Standardise first.", "/visualize/knn", "Scaling, on the KNN page"],
            ["High dimensions", "In hundreds of dimensions all distances look alike, so “dense” loses its meaning. Reduce the dimensions first.", "/visualize/pca", "PCA"],
            ["Memory for the tree", "Hierarchical clustering keeps every pairwise distance: 10,000 points is 50 million pairs. Beyond that, sample the data or use DBSCAN.", null, null],
          ].map(([title, body, href, link]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {body}
                {href && (
                  <>
                    {" "}
                    <a href={href} className="text-primary underline-offset-2 hover:underline">
                      {link} →
                    </a>
                  </>
                )}
              </p>
            </Surface>
          ))}
        </div>
        <p className="text-xs leading-relaxed text-muted-foreground">
          Which to use: K-Means when you expect round groups and know roughly how many; DBSCAN (or HDBSCAN) for odd shapes, outliers, and an
          unknown number of clusters; hierarchical clustering for a few thousand points when the nested structure is the point, or when you want
          to choose k from the dendrogram.
        </p>
      </section>

      <ClusterMath />

      <Resources id="cl-res-title" items={RESOURCES} />

      <div id="cl-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={clusteringGuide} activeStageId={activeStage} />
      </div>
    </div>
  );
};

export default ClusteringVisualizer;
