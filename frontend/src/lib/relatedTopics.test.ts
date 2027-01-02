import { describe, expect, it } from "vitest";

import { allVisualizations } from "../components/homepage/catalog";
import { topicPlace } from "./progress/topics";
import { RELATED_TOPICS } from "./relatedTopics";

const AI_GROUPS = ["foundations", "classic", "deep", "apps"];
const aiPages = allVisualizations.filter((v) => AI_GROUPS.includes(v.group ?? "")).map((v) => v.key as string);

describe("related topics", () => {
  it("cover every ML & AI page, with two or three links each", () => {
    expect(Object.keys(RELATED_TOPICS).sort()).toEqual([...aiPages].sort());
    for (const [key, links] of Object.entries(RELATED_TOPICS)) {
      expect(links.length, key).toBeGreaterThanOrEqual(2);
      expect(links.length, key).toBeLessThanOrEqual(3);
      expect(new Set(links.map((l) => l.key)).size, key).toBe(links.length);
    }
  });

  it("go to real pages, and not to the page itself or its neighbours", () => {
    const known = new Set<string>(allVisualizations.map((v) => v.key));
    for (const [key, links] of Object.entries(RELATED_TOPICS)) {
      const place = topicPlace(key);
      for (const l of links) {
        expect(known.has(l.key), `${key} → ${l.key}`).toBe(true);
        expect([key, place?.prev?.key, place?.next?.key], `${key} → ${l.key}`).not.toContain(l.key);
      }
    }
  });
});
