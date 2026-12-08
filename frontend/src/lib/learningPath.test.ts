import { describe, expect, it } from "vitest";
import { visualizations } from "../components/homepage/catalog";
import { PATH_STAGES } from "./learningPath";

describe("Interview patterns learning path", () => {
  it("lists every interview pattern in the catalogue exactly once", () => {
    const pathKeys = PATH_STAGES.flatMap((stage) => stage.keys);
    const catalogKeys = visualizations.interviewPatterns.map((viz) => viz.key);
    expect(new Set(pathKeys).size).toBe(pathKeys.length);
    expect([...pathKeys].sort()).toEqual([...catalogKeys].sort());
  });

  it("keeps the catalogue's own order", () => {
    const pathKeys = PATH_STAGES.flatMap((stage) => stage.keys);
    expect(pathKeys).toEqual(visualizations.interviewPatterns.map((viz) => viz.key));
  });
});
