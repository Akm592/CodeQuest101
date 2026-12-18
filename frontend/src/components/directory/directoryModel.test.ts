import { describe, expect, it } from "vitest";

import { categories, visualizations, type Visualization } from "../homepage/catalog";
import { matches, parseDirectoryHash, themesOf, THEME_AFTER } from "./directoryModel";

const KEYS = categories.map((c) => c.key);
const page = (over: Partial<Visualization>): Visualization => ({ title: "Binary Search", description: "Find a target in a sorted array.", icon: null as never, key: "x", level: "Easy", ...over });

describe("search and difficulty", () => {
  it("matches every word, in any order, ignoring case and accents", () => {
    const v = page({ seoTitle: "Binary Search Visualizer: Step-by-Step" });
    expect(matches(v, "", "all")).toBe(true);
    expect(matches(v, "SORTED binary", "all")).toBe(true);
    expect(matches(v, "step-by-step", "all")).toBe(true);
    expect(matches(page({ title: "Café" }), "cafe", "all")).toBe(true);
    expect(matches(v, "binary tree", "all")).toBe(false);
  });

  it("filters by difficulty", () => {
    expect(matches(page({ level: "Hard" }), "", "Hard")).toBe(true);
    expect(matches(page({ level: "Hard" }), "", "Easy")).toBe(false);
  });

  it("finds real pages", () => {
    const all = categories.flatMap((c) => visualizations[c.key]);
    expect(all.filter((v) => matches(v, "tree", "all")).length).toBeGreaterThan(5);
    expect(all.every((v) => matches(v, "", "all"))).toBe(true);
  });
});

describe("addresses that link back to the directory", () => {
  it("opens the topic, and scrolls to the group when there is one", () => {
    expect(parseDirectoryHash("#directory-machineLearning", KEYS)).toEqual({ topic: "machineLearning", anchor: "directory-machineLearning" });
    expect(parseDirectoryHash("#directory-systemDesign-lab", KEYS)).toEqual({ topic: "systemDesign", anchor: "directory-systemDesign-lab" });
  });

  it("ignores anything else", () => {
    expect(parseDirectoryHash("", KEYS)).toBeNull();
    expect(parseDirectoryHash("#directory-cooking", KEYS)).toBeNull();
    expect(parseDirectoryHash("#top", KEYS)).toBeNull();
  });
});

describe("building-block themes", () => {
  const blocks = (n: number, themes: string[]) => Array.from({ length: n }, (_, i) => page({ key: `b${i}`, theme: themes[i % themes.length] }));

  it("appear only once there are many pages in two or more themes", () => {
    expect(themesOf(blocks(THEME_AFTER, ["Data", "Scaling"]))).toEqual([]);
    expect(themesOf(blocks(THEME_AFTER + 1, ["Data"]))).toEqual([]);
    expect(themesOf(blocks(THEME_AFTER + 1, ["Data", "Scaling"]))).toEqual(["Data", "Scaling"]);
  });

  it("aren't shown for today's System Design pages", () => {
    expect(themesOf(visualizations.systemDesign.filter((v) => v.group === "blocks"))).toEqual([]);
  });
});
