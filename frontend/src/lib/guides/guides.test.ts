import { describe, expect, it } from "vitest";

import {
  BASE_DAG,
  CYCLIC_DAG,
  DP_DEFAULT_CAPACITY,
  DP_DEFAULT_STRINGS,
  KNAPSACK_ITEMS,
  TRIE_PAGE_DEMOS,
  trieCustomScript,
  WEIGHTED_GRAPH,
} from "../algorithms/demoInputs";
import {
  buildEditDistanceSteps,
  buildKnapsackSteps,
  buildLcsSteps,
  type DpResult,
} from "../algorithms/dpSteps";
import { buildTopoSortSteps, buildUnionFindSteps } from "../algorithms/graphOrderingSteps";
import { buildNQueensSteps } from "../algorithms/nQueensSteps";
import { buildTrieSteps } from "../algorithms/trieSteps";
import type { BaseStep } from "../algorithms/types";
import { dpGuideStepFor, editDistanceGuide, knapsackGuide, lcsGuide } from "./dpGuides";
import {
  topoGuideStepFor,
  topoSortGuide,
  unionFindGuide,
  unionFindGuideStepFor,
} from "./graphOrderingGuides";
import { nQueensGuide, nQueensGuideStepFor } from "./nQueensGuide";
import { trieGuide, trieGuideStepFor } from "./trieGuide";
import type { AlgorithmGuide } from "./types";
import { buildAttentionSteps, SENTENCES, tokenize } from "../ml/attention";
import { buildBpeSteps, CORPORA, type CorpusKey } from "../ml/bpe";
import { buildNeighbourSteps, TOY } from "../ml/embeddings";
import { buildTreeSteps, makeTreeData, TREE_BOUNDS, TREE_DATASETS, type TreeDatasetKey } from "../ml/decisionTree";
import { GD_DEFAULT_LR, KMEANS_DEFAULT, kMeansPoints, LR_DEFAULT, MLP_DEFAULT, SAMPLING_DEFAULT } from "../ml/demos";
import { buildGd1dSteps } from "../ml/gd1d";
import { buildBoostSteps, fitBoost, waveData } from "../ml/gradientBoosting";
import { buildGdSteps, SURFACES } from "../ml/gradientDescent";
import { buildKMeansSteps } from "../ml/kMeans";
import { buildLrSteps, samplePoints } from "../ml/linearRegression";
import { buildTrainSteps, makePoints } from "../ml/logistic";
import { buildCvSteps } from "../ml/overfitting";
import { buildKnnSteps, PLAY } from "../ml/knn";
import { buildPcaSteps } from "../ml/pca";
import { buildSvmTrainSteps, SOFT } from "../ml/svm";
import { buildConvSteps, KERNELS as CNN_KERNELS, STEP_INPUT } from "../ml/cnn";
import { buildAggloSteps, buildDbscanSteps, DATASETS as CLUSTER_DATA, LINKAGES, STEP_DATA, STEP_EPS, STEP_MIN_PTS, TREE_POINTS } from "../ml/clustering";
import { buildHnswSteps } from "../ml/vectorSearch";
import { buildMetricSteps, EMAILS } from "../ml/metrics";
import { buildMlpSteps, makeDataset } from "../ml/mlp";
import { buildNbSteps, TEST_EMAILS, trainNb, TRAINING_EMAILS } from "../ml/naiveBayes";
import { buildForestFrames, fitForest } from "../ml/randomForest";
import { buildSamplingSteps, PROMPTS } from "../ml/sampling";
import { buildWalkSteps } from "../sysdesign/caching";
import { buildLbWalk, POLICY_ORDER } from "../sysdesign/loadBalancing";
import { buildUpiWalk, SCENARIOS } from "../sysdesign/upi";
import { buildChWalk } from "../sysdesign/consistentHashing";
import { cachingGuide, cachingGuideStepFor, consistentHashingGuide, consistentHashingGuideStepFor, loadBalancingGuide, loadBalancingGuideStepFor, upiGuide, upiGuideStepFor, whatsappGuide, whatsappGuideStepFor, googleDocsGuide, googleDocsGuideStepFor, youtubeGuide, youtubeGuideStepFor } from "./systemDesignGuides";
import { buildChatWalk, SCENARIOS as CHAT_SCENARIOS } from "../sysdesign/whatsapp";
import { buildDocsWalk, SCENARIOS as DOCS_SCENARIOS } from "../sysdesign/googleDocs";
import { buildVideoWalk, SCENARIOS as VIDEO_SCENARIOS } from "../sysdesign/youtube";
import { buildDecodeSteps } from "../ml/decoding";
import { buildRagSteps, RAG_DEFAULT, RAG_QUERIES } from "../ml/rag";
import { generate } from "../ml/kvCache";
import { layerSteps } from "../ml/lora";
import { blockSteps } from "../ml/quantization";
import { routeSteps, WORDS as MOE_WORDS } from "../ml/moe";
import { buildLayerSteps, makeWeights } from "../ml/transformer";
import { ragGuide, ragGuideStepFor } from "./ragGuide";
import {
  attentionGuide,
  attentionGuideStepFor,
  decisionTreeGuide,
  decisionTreeGuideStepFor,
  gd1dGuideStepFor,
  gradientBoostingGuide,
  gradientBoostingGuideStepFor,
  gdGuideStepFor,
  gradientDescentGuide,
  kMeansGuide,
  kMeansGuideStepFor,
  linearRegressionGuide,
  lrGuideStepFor,
  mlpGuideStepFor,
  embeddingsGuide,
  embeddingsGuideStepFor,
  logisticRegressionGuide,
  logisticRegressionGuideStepFor,
  overfittingGuide,
  overfittingGuideStepFor,
  knnGuide,
  knnGuideStepFor,
  pcaGuide,
  pcaGuideStepFor,
  svmGuide,
  svmGuideStepFor,
  clusteringGuide,
  clusteringGuideStepFor,
  cnnGuide,
  cnnGuideStepFor,
  vectorSearchGuide,
  vectorSearchGuideStepFor,
  evaluationMetricsGuide,
  tokenizationGuide,
  tokenizationGuideStepFor,
  transformerGuide,
  transformerGuideStepFor,
  mixtureOfExpertsGuide,
  mixtureOfExpertsGuideStepFor,
  kvCacheGuide,
  kvCacheGuideStepFor,
  loraGuide,
  quantizationGuide,
  quantizationGuideStepFor,
  loraGuideStepFor,
  evaluationMetricsGuideStepFor,
  naiveBayesGuide,
  naiveBayesGuideStepFor,
  randomForestGuide,
  randomForestGuideStepFor,
  neuralNetworkGuide,
  samplingGuide,
  samplingGuideStepFor,
  decodingGuide,
  decodingGuideStepFor,
} from "./mlGuides";

// One case per guide: the guide, and every run the page can show for it, each
// paired with the mapping the page uses. The runs are the pages' own inputs
// (from demoInputs.ts), so a stage that only some demo reaches still counts.
interface GuideCase {
  guide: AlgorithmGuide;
  runs: { steps: BaseStep[]; stageFor: (step: BaseStep) => string }[];
  /** The stage(s) a run may legitimately end on. */
  finalStages: string[];
}

const dpRun = (problem: "editDistance" | "lcs" | "knapsack", result: DpResult) => ({
  steps: result.steps as BaseStep[],
  stageFor: (s: BaseStep) => dpGuideStepFor(problem, s as DpResult["steps"][number], result.labels),
});

const { source, target } = DP_DEFAULT_STRINGS;

/** Wrap a typed run for the table below. */
function run<T extends BaseStep>(steps: T[], stageFor: (s: T) => string) {
  return { steps: steps as BaseStep[], stageFor: (s: BaseStep) => stageFor(s as T) };
}

const cases: [string, GuideCase][] = [
  [
    "retrieval-augmented generation",
    {
      guide: ragGuide,
      runs: RAG_QUERIES.flatMap((query) => [
        RAG_DEFAULT,
        { ...RAG_DEFAULT, chunkSize: 3 as const, topK: 1, overlap: 0 as const },
        { ...RAG_DEFAULT, chunkSize: 3 as const, topK: 1 },
        { ...RAG_DEFAULT, chunkSize: 3 as const, topK: 3 },
        { ...RAG_DEFAULT, minSimilarity: 1 },
        { ...RAG_DEFAULT, minSimilarity: -1 },
      ].map((settings) => run(buildRagSteps(query, settings), ragGuideStepFor))),
      finalStages: ["answer"],
    },
  ],
  [
    "edit distance",
    {
      guide: editDistanceGuide,
      runs: [dpRun("editDistance", buildEditDistanceSteps(source, target))],
      finalStages: ["answer"],
    },
  ],
  [
    "lcs",
    {
      guide: lcsGuide,
      runs: [dpRun("lcs", buildLcsSteps(source, target))],
      finalStages: ["answer"],
    },
  ],
  [
    "knapsack",
    {
      guide: knapsackGuide,
      runs: [dpRun("knapsack", buildKnapsackSteps(KNAPSACK_ITEMS, DP_DEFAULT_CAPACITY))],
      finalStages: ["answer"],
    },
  ],
  [
    "n-queens",
    {
      guide: nQueensGuide,
      runs: [
        buildNQueensSteps(6, { firstOnly: true }).steps,
        buildNQueensSteps(6, { maxSteps: 20_000 }).steps,
      ].map((steps) => ({
        steps: steps as BaseStep[],
        stageFor: (s: BaseStep) => nQueensGuideStepFor(s as (typeof steps)[number]),
      })),
      finalStages: ["solved"],
    },
  ],
  [
    "topological sort",
    {
      guide: topoSortGuide,
      runs: [BASE_DAG, CYCLIC_DAG].map((graph) => {
        const { steps } = buildTopoSortSteps(graph);
        return {
          steps: steps as BaseStep[],
          stageFor: (s: BaseStep) => topoGuideStepFor(s as (typeof steps)[number]),
        };
      }),
      finalStages: ["done", "cycle"],
    },
  ],
  [
    "union-find",
    {
      guide: unionFindGuide,
      runs: [buildUnionFindSteps(WEIGHTED_GRAPH).steps].map((steps) => ({
        steps: steps as BaseStep[],
        stageFor: (s: BaseStep) => unionFindGuideStepFor(s as (typeof steps)[number]),
      })),
      finalStages: ["done"],
    },
  ],
  [
    "trie",
    {
      guide: trieGuide,
      runs: [...Object.values(TRIE_PAGE_DEMOS).map((d) => d.script), trieCustomScript("cart")].map(
        (script) => {
          const { steps } = buildTrieSteps(script);
          return {
            steps: steps as BaseStep[],
            stageFor: (s: BaseStep) => trieGuideStepFor(s as (typeof steps)[number]),
          };
        },
      ),
      finalStages: ["done"],
    },
  ],
  [
    "gradient descent",
    {
      guide: gradientDescentGuide,
      runs: [
        ...Object.values(SURFACES).map((surf) =>
          run(buildGdSteps(surf, { lr: GD_DEFAULT_LR[surf.key], optimizer: "plain", start: surf.start }), gdGuideStepFor),
        ),
        run(buildGdSteps(SURFACES.valley, { lr: 0.1, optimizer: "momentum", start: SURFACES.valley.start }), gdGuideStepFor),
        run(buildGdSteps(SURFACES.bowl, { lr: 1.1, optimizer: "plain", start: SURFACES.bowl.start }), gdGuideStepFor),
        // The one-weight view that drives the highlighted stage on the page.
        ...[0.1, 0.5, 0.8, 1, 1.05].map((lr) => run(buildGd1dSteps(0, lr), gd1dGuideStepFor)),
      ],
      finalStages: ["stop", "diverged"],
    },
  ],
  [
    "linear regression",
    {
      guide: linearRegressionGuide,
      runs: [LR_DEFAULT.lr, 1.05].map((lr) => run(buildLrSteps(samplePoints(LR_DEFAULT.seed), lr), lrGuideStepFor)),
      finalStages: ["done", "diverged"],
    },
  ],
  [
    "k-means",
    {
      guide: kMeansGuide,
      runs: [...(["plusplus", "random"] as const).map((init) =>
        run(buildKMeansSteps(kMeansPoints(KMEANS_DEFAULT.seed), KMEANS_DEFAULT.k, init, KMEANS_DEFAULT.startSeed), kMeansGuideStepFor),
      ), run(buildKMeansSteps(kMeansPoints(KMEANS_DEFAULT.seed), KMEANS_DEFAULT.k, "plusplus", KMEANS_DEFAULT.startSeed, 1), kMeansGuideStepFor)],
      finalStages: ["converged", "stopped"],
    },
  ],
  [
    "self-attention",
    {
      guide: attentionGuide,
      runs: SENTENCES.map((sentence) => {
        const tokens = tokenize(sentence);
        return run(buildAttentionSteps(tokens, tokens.findIndex((t) => t.word === "it")), attentionGuideStepFor);
      }),
      finalStages: ["blend"],
    },
  ],
  [
    "next-token sampling",
    {
      guide: samplingGuide,
      runs: PROMPTS.map((p) => run(buildSamplingSteps(p, SAMPLING_DEFAULT, 1), samplingGuideStepFor)),
      finalStages: ["sample"],
    },
  ],
  [
    "caching",
    {
      guide: cachingGuide,
      runs: (["lru", "lfu", "fifo"] as const).map((p) => run(buildWalkSteps(p), cachingGuideStepFor)),
      finalStages: ["done"],
    },
  ],
  [
    "load balancing",
    {
      guide: loadBalancingGuide,
      runs: POLICY_ORDER.map((p) => run(buildLbWalk(p), loadBalancingGuideStepFor)),
      finalStages: ["done"],
    },
  ],
  [
    "consistent hashing",
    {
      guide: consistentHashingGuide,
      runs: [run(buildChWalk(), consistentHashingGuideStepFor)],
      finalStages: ["done"],
    },
  ],
  [
    "upi",
    {
      guide: upiGuide,
      // The ten-message walk, and each failure: the lookup, then what UPI does about it.
      runs: [run(buildUpiWalk(), upiGuideStepFor), ...SCENARIOS.map((s) => run([...buildUpiWalk().slice(0, 3), ...s.handling], upiGuideStepFor))],
      finalStages: ["tell", "wait"],
    },
  ],
  [
    "whatsapp",
    {
      guide: whatsappGuide,
      // The twelve-hop walk, and each failure: the key lookup, then what happens.
      runs: [run(buildChatWalk(), whatsappGuideStepFor), ...CHAT_SCENARIOS.map((s) => run([...buildChatWalk().slice(0, 2), ...s.handling], whatsappGuideStepFor))],
      finalStages: ["receipt", "send", "deliver", "wait"],
    },
  ],
  [
    "youtube",
    {
      guide: youtubeGuide,
      // The fourteen-hop walk, and each failure: the first hop, then what happens.
      runs: [run(buildVideoWalk(), youtubeGuideStepFor), ...VIDEO_SCENARIOS.map((s) => run([...buildVideoWalk().slice(0, 1), ...s.handling], youtubeGuideStepFor))],
      finalStages: ["stream", "store", "publish", "count"],
    },
  ],
  [
    "google docs",
    {
      guide: googleDocsGuide,
      // The seven-step example, moved and not, and each failure: the first step, then what happens.
      runs: [run(buildDocsWalk(), googleDocsGuideStepFor), run(buildDocsWalk(false), googleDocsGuideStepFor), ...DOCS_SCENARIOS.map((s) => run([...buildDocsWalk().slice(0, 1), ...s.handling], googleDocsGuideStepFor))],
      finalStages: ["receive", "reply", "order"],
    },
  ],
  [
    "decoding",
    {
      guide: decodingGuide,
      runs: [1, 2, 3, 4].flatMap((w) => [0, 0.5, 1].map((a) => run(buildDecodeSteps(w, a), decodingGuideStepFor))),
      finalStages: ["done"],
    },
  ],
  [
    "neural network",
    {
      guide: neuralNetworkGuide,
      runs: [
        run(
          buildMlpSteps(makeDataset(MLP_DEFAULT.dataset, MLP_DEFAULT.seed), MLP_DEFAULT.hidden, MLP_DEFAULT.lr, MLP_DEFAULT.epochs, MLP_DEFAULT.seed),
          mlpGuideStepFor,
        ),
      ],
      finalStages: ["done"],
    },
  ],
  [
    "decision tree",
    {
      guide: decisionTreeGuide,
      runs: (Object.keys(TREE_DATASETS) as TreeDatasetKey[]).flatMap((key) =>
        [2, 4].map((maxDepth) =>
          run(
            buildTreeSteps(makeTreeData(key, 1), { maxDepth, criterion: "gini", classes: TREE_DATASETS[key].classes, bounds: TREE_BOUNDS }, TREE_DATASETS[key].names),
            decisionTreeGuideStepFor,
          ),
        ),
      ),
      finalStages: ["done"],
    },
  ],
  [
    "naive Bayes",
    {
      guide: naiveBayesGuide,
      runs: [1, 0].flatMap((alpha) =>
        [...TEST_EMAILS.map((t) => t.text), "free zebra"].map((text) => run(buildNbSteps(trainNb(TRAINING_EMAILS, alpha), text), naiveBayesGuideStepFor)),
      ),
      finalStages: ["decide"],
    },
  ],
  [
    "evaluation metrics",
    {
      guide: evaluationMetricsGuide,
      runs: [0, 0.3, 0.5, 0.8, 1.01].map((t) => run(buildMetricSteps(EMAILS, t), evaluationMetricsGuideStepFor)),
      finalStages: ["accuracy"],
    },
  ],
  [
    "tokenization",
    {
      guide: tokenizationGuide,
      runs: (Object.keys(CORPORA) as CorpusKey[]).flatMap((k) => [1, CORPORA[k].defaultMerges, 40].map((n) => run(buildBpeSteps(CORPORA[k].words, n), tokenizationGuideStepFor))),
      finalStages: ["done"],
    },
  ],
  [
    "transformer",
    {
      guide: transformerGuide,
      runs: [false, true].flatMap((causal) => [false, true].map((positions) => run(buildLayerSteps(["the", "cat", "sat", "on", "the", "mat"], makeWeights(), { causal, positions }), transformerGuideStepFor))),
      finalStages: ["addnorm2"],
    },
  ],
  [
    "mixture of experts",
    {
      guide: mixtureOfExpertsGuide,
      runs: MOE_WORDS.map((w) => run(routeSteps(w), mixtureOfExpertsGuideStepFor)),
      finalStages: ["mix"],
    },
  ],
  [
    "quantization",
    {
      guide: quantizationGuide,
      runs: [run(blockSteps(), quantizationGuideStepFor)],
      finalStages: ["restore"],
    },
  ],
  [
    "KV cache",
    {
      guide: kvCacheGuide,
      runs: [true, false].map((cache) => run(generate(cache), kvCacheGuideStepFor)),
      finalStages: ["write"],
    },
  ],
  [
    "fine-tuning and LoRA",
    {
      guide: loraGuide,
      runs: [run(layerSteps(), loraGuideStepFor)],
      finalStages: ["add"],
    },
  ],
  [
    "embeddings",
    {
      guide: embeddingsGuide,
      runs: TOY.map((t) => run(buildNeighbourSteps(t.word), embeddingsGuideStepFor)),
      finalStages: ["rank"],
    },
  ],
  [
    "logistic regression",
    {
      guide: logisticRegressionGuide,
      runs: (["overlap", "separable", "ring"] as const).flatMap((k) => [false, true].map((sq) => run(buildTrainSteps(makePoints(k), sq), logisticRegressionGuideStepFor))),
      finalStages: ["done"],
    },
  ],
  [
    "overfitting",
    {
      guide: overfittingGuide,
      runs: [run(buildCvSteps(), overfittingGuideStepFor)],
      finalStages: ["pick"],
    },
  ],
  [
    "knn",
    {
      guide: knnGuide,
      runs: ([1, 5, 9] as const).flatMap((k) => (["euclidean", "manhattan"] as const).map((m) => run(buildKnnSteps([4.6, 5.2], PLAY, k, m, k === 9), knnGuideStepFor))),
      finalStages: ["vote"],
    },
  ],
  [
    "pca",
    {
      guide: pcaGuide,
      runs: [run(buildPcaSteps(), pcaGuideStepFor), run(buildPcaSteps(undefined, [0, 1]), pcaGuideStepFor)],
      finalStages: ["project"],
    },
  ],
  [
    "svm",
    {
      guide: svmGuide,
      runs: [run(buildSvmTrainSteps(), svmGuideStepFor), run(buildSvmTrainSteps(SOFT), svmGuideStepFor)],
      finalStages: ["done"],
    },
  ],
  [
    "vector search",
    {
      guide: vectorSearchGuide,
      runs: ([1, 4, 10] as const).flatMap((ef) => [[6.2, 3.1], [1.5, 8.5]].map((q) => run(buildHnswSteps(q, 3, ef), vectorSearchGuideStepFor))),
      finalStages: ["done"],
    },
  ],
  [
    "dbscan and hierarchical clustering",
    {
      guide: clusteringGuide,
      runs: [
        run(buildDbscanSteps(STEP_DATA.points, STEP_EPS, STEP_MIN_PTS), clusteringGuideStepFor),
        ...Object.values(CLUSTER_DATA).map((d) => run(buildDbscanSteps(d.points, d.eps, d.minPts), clusteringGuideStepFor)),
        ...LINKAGES.map((l) => run(buildAggloSteps(TREE_POINTS, l), clusteringGuideStepFor)),
      ],
      finalStages: ["labels", "cut"],
    },
  ],
  [
    "convolutional neural network",
    {
      guide: cnnGuide,
      runs: [1, 2].flatMap((stride) => [0, 1].map((pad) => run(buildConvSteps(STEP_INPUT, CNN_KERNELS.vertical.grid, stride, pad), cnnGuideStepFor))),
      finalStages: ["done"],
    },
  ],
  [
    "random forest",
    {
      guide: randomForestGuide,
      runs: (["groups", "noisy"] as const).map((key) => {
        const data = makeTreeData(key, 1);
        const forest = fitForest(data, { maxDepth: 50, criterion: "gini", classes: TREE_DATASETS[key].classes, bounds: TREE_BOUNDS, trees: 20, maxFeatures: 1, bootstrap: true, seed: 1 });
        return run(buildForestFrames(forest, data.length), randomForestGuideStepFor);
      }),
      finalStages: ["done"],
    },
  ],
  [
    "gradient boosting",
    {
      guide: gradientBoostingGuide,
      runs: [
        [0.1, 2],
        [1, 4],
      ].map(([lr, depth]) => run(buildBoostSteps(waveData(1), fitBoost(waveData(1), lr, depth, 30)), gradientBoostingGuideStepFor)),
      finalStages: ["done"],
    },
  ],
];

describe.each(cases)("%s guide", (_name, { guide, runs, finalStages }) => {
  const ids = guide.stages.map((s) => s.id);

  it("has unique stage ids", () => {
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("maps every step of every page run to a stage the guide defines", () => {
    for (const [r, run] of runs.entries()) {
      for (const [i, step] of run.steps.entries()) {
        const stage = run.stageFor(step);
        expect(ids, `run ${r} step ${i} → "${stage}"`).toContain(stage);
      }
    }
  });

  // A stage nothing reaches is a line in the guide that never lights up.
  it("reaches every stage in at least one page run", () => {
    const reached = new Set(runs.flatMap((run) => run.steps.map(run.stageFor)));
    for (const id of ids) expect(reached, `stage "${id}" is never reached`).toContain(id);
  });

  it("starts each run on the first stage and ends on a final one", () => {
    for (const run of runs) {
      expect(run.stageFor(run.steps[0])).toBe(ids[0]);
      expect(finalStages).toContain(run.stageFor(run.steps[run.steps.length - 1]));
    }
  });

  it("is complete enough to teach from", () => {
    expect(guide.idea.length).toBeGreaterThan(0);
    expect(guide.whenToUse.length).toBeGreaterThan(0);
    expect(guide.pitfalls.length).toBeGreaterThan(0);
    expect(guide.tryThis.length).toBeGreaterThan(0);
    expect(guide.legend.length).toBeGreaterThan(0);
    // The ?raw import really loaded the file, rather than an empty string.
    expect(guide.python).toMatch(/^(def|class|from|import) /m);
  });
});
