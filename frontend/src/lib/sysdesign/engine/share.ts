// Share links: the design, the scenario and the engine version, packed into
// the URL. Opening one replays exactly the same run, because the run is fully
// determined by those three things.

import { ENGINE_VERSION, validateDesign, type Design, type Scenario } from "./types";

export interface Shared {
  v: number;
  design: Design;
  scenario: Scenario;
}

function toBase64Url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const s = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

export function encodeShare(design: Design, scenario: Scenario): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify({ v: ENGINE_VERSION, design, scenario } satisfies Shared)));
}

/**
 * Read a share link back. `sameEngine` is false when it was made with a
 * different engine version: the design still loads, but its numbers may differ.
 */
export function decodeShare(text: string): { ok: true; shared: Shared; sameEngine: boolean } | { ok: false; error: string } {
  let shared: Shared;
  try {
    shared = JSON.parse(new TextDecoder().decode(fromBase64Url(text)));
  } catch {
    return { ok: false, error: "This link is damaged or incomplete." };
  }
  if (!shared || typeof shared.v !== "number" || !Array.isArray(shared.design?.nodes) || typeof shared.scenario?.durationMs !== "number") {
    return { ok: false, error: "This link doesn't hold a design." };
  }
  const errors = validateDesign(shared.design, shared.scenario);
  if (errors.length) return { ok: false, error: errors[0] };
  return { ok: true, shared, sameEngine: shared.v === ENGINE_VERSION };
}
