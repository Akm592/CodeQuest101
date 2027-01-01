import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { allVisualizations } from "../../components/homepage/catalog";
import { publicPages } from "../seo";
import { ARTICLES, articlePath, articlesAbout } from "./index";

describe("articles", () => {
  it("have unique, URL-safe slugs and dates", () => {
    expect(new Set(ARTICLES.map((a) => a.slug)).size).toBe(ARTICLES.length);
    for (const a of ARTICLES) {
      expect(a.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(a.published).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(a.published))).toBe(false);
    }
  });

  it("have a search-friendly description and some content", () => {
    for (const a of ARTICLES) {
      expect(a.description.length).toBeGreaterThan(60);
      expect(a.description.length).toBeLessThan(200);
      expect(a.blocks.length).toBeGreaterThan(0);
      expect(a.readMinutes).toBeGreaterThan(0);
    }
  });

  it("only link to pages that exist", () => {
    const visualizers = new Set(allVisualizations.map((v) => `/visualize/${v.key}`));
    for (const a of ARTICLES) {
      for (const r of a.related) expect(visualizers.has(r.to), `${a.slug} → ${r.to}`).toBe(true);
      const body = a.blocks.flatMap((b) => (b.type === "md" ? [b.text] : [])).join("\n");
      for (const [, href] of body.matchAll(/\]\((\/[^)]*)\)/g)) {
        expect(visualizers.has(href) || href.startsWith("/articles/"), `${a.slug} links ${href}`).toBe(true);
      }
    }
  });

  it("fit in a search result and say when they changed", () => {
    for (const a of ARTICLES) {
      expect(`${a.seoTitle ?? a.title} | CodeQuest101`.length, a.slug).toBeLessThanOrEqual(65);
      if (a.updated) expect(a.updated > a.published, a.slug).toBe(true);
    }
  });

  it("are linked from the visualizers they build on", () => {
    expect(articlesAbout("upi").map((a) => a.slug)).toContain("upi-payment-failed-money-debited");
    expect(articlesAbout("pVsNp").map((a) => a.slug)).toContain("is-rsa-built-on-an-np-hard-problem");
    expect(articlesAbout("binarySearch")).toEqual([]);
  });

  it("have a picture for shared links", () => {
    for (const a of ARTICLES) expect(existsSync(new URL(`../../../public/og/${a.slug}.png`, import.meta.url)), a.slug).toBe(true);
  });

  it("are all listed as public pages for SEO", () => {
    const paths = new Set(publicPages.map((p) => p.path));
    expect(paths.has("/articles")).toBe(true);
    for (const a of ARTICLES) expect(paths.has(articlePath(a.slug))).toBe(true);
  });
});
