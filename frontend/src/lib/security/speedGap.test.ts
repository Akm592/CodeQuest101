import { describe, expect, it } from "vitest";

import { commandsBefore, GAP_SECONDS } from "./speedGap";

describe("speed gap", () => {
  it("counts whole commands finished before the response", () => {
    expect(commandsBefore("human", 10)).toBe(0);
    expect(commandsBefore("ai", 10)).toBe(7);
    expect(commandsBefore("human", 900)).toBe(37);
    expect(commandsBefore("ai", 900)).toBe(642);
  });

  it("matches the article's claim of about 17 times faster", () => {
    expect(Math.round(GAP_SECONDS.human / GAP_SECONDS.ai)).toBe(17);
  });
});
