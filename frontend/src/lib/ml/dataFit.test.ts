import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { allVisualizations } from "../../components/homepage/catalog";
import { DATA_FIT, DATA_KINDS } from "./dataFit";

// The model pages: every page where a reader picks a model for their data.
const MODEL_PAGES: Record<string, string> = {
  linearRegression: "LinearRegressionVisualizer",
  logisticRegression: "LogisticRegressionVisualizer",
  knn: "KnnVisualizer",
  naiveBayes: "NaiveBayesVisualizer",
  decisionTree: "DecisionTreeVisualizer",
  randomForest: "RandomForestVisualizer",
  gradientBoosting: "GradientBoostingVisualizer",
  svm: "SvmVisualizer",
  kMeans: "KMeansVisualizer",
  clustering: "ClusteringVisualizer",
  pca: "PcaVisualizer",
  neuralNetwork: "NeuralNetworkTrainer",
  cnn: "CnnVisualizer",
  transformer: "TransformerVisualizer",
};

describe("Is it right for your data?", () => {
  it("has a card for exactly the model pages", () => {
    expect(Object.keys(DATA_FIT).sort()).toEqual(Object.keys(MODEL_PAGES).sort());
  });

  it("is shown on every model page, for that page", () => {
    for (const [key, file] of Object.entries(MODEL_PAGES)) {
      const src = readFileSync(join(__dirname, "../../components/ml", `${file}.tsx`), "utf8");
      expect(src, file).toContain(`<DataFitCard page="${key}" />`);
    }
  });

  it("rates every kind of data and fills every field", () => {
    for (const [key, fit] of Object.entries(DATA_FIT)) {
      for (const kind of DATA_KINDS) expect(fit!.suits[kind.key].note.length, `${key} ${kind.key}`).toBeGreaterThan(10);
      for (const field of [fit!.task, fit!.size, fit!.prep, fit!.patterns, fit!.explain, fit!.useWhen, fit!.avoidWhen]) expect(field.length, key).toBeGreaterThan(10);
    }
  });

  it("only suggests real pages, never itself", () => {
    const keys = new Set(allVisualizations.map((v) => v.key));
    for (const [key, fit] of Object.entries(DATA_FIT)) {
      expect(fit!.instead.length, key).toBeGreaterThan(0);
      for (const alt of fit!.instead) {
        expect(keys.has(alt.key), `${key} -> ${alt.key}`).toBe(true);
        expect(alt.key).not.toBe(key);
      }
    }
  });
});
