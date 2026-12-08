// The Coding Interview Patterns learning path (problem selection based on the
// NeetCode 150): the interview-pattern pages in a suggested
// order, in three stages. It only orders pages the catalogue already has.
// Titles, descriptions and levels shown on the path come from the catalogue,
// so this file holds keys and the stage wording and nothing else.

// NEETCODE_PATH keeps its old name so importers don't change; the public URL
// is brand-neutral and the old one redirects (App.tsx, vercel.json).
export const NEETCODE_PATH = "/learn/interview-patterns";
export const OLD_NEETCODE_PATH = "/learn/neetcode-150";

export interface PathStage {
  id: string;
  title: string;
  blurb: string;
  /** Catalogue keys, in learning order. */
  keys: string[];
}

export const PATH_STAGES: PathStage[] = [
  {
    id: "core-techniques",
    title: "Core techniques",
    blurb: "The tools that show up in almost every interview: hash maps, pointers, windows, stacks and binary search.",
    keys: ["arraysHashing", "twoPointers", "slidingWindow", "stackPattern", "binarySearchPattern"],
  },
  {
    id: "linked-structures",
    title: "Linked structures",
    blurb: "Pointers, trees, prefix trees and heaps: problems where the shape of the data is the hint.",
    keys: ["linkedListPattern", "treesPattern", "triesPattern", "heapPattern"],
  },
  {
    id: "advanced-problem-solving",
    title: "Advanced problem solving",
    blurb: "Recursion, graphs, dynamic programming and the tricks that finish the list.",
    keys: [
      "backtrackingPattern",
      "graphsPattern",
      "advancedGraphsPattern",
      "dp1Pattern",
      "dp2Pattern",
      "greedyPattern",
      "intervalsPattern",
      "mathPattern",
      "bitsPattern",
    ],
  },
];
