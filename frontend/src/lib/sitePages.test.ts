import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { sitePages } from "./sitePages";

const COPY = new URL("../../../backend/app/data/site_pages.json", import.meta.url);

describe("site pages offered to the chat", () => {
  it("match the backend's copy", () => {
    const expected = JSON.stringify(sitePages(), null, 1) + "\n";
    if (process.env.UPDATE_SITE_PAGES) writeFileSync(COPY, expected);
    expect(readFileSync(COPY, "utf8")).toBe(expected);
  });

  it("have unique keys", () => {
    const keys = sitePages().map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
