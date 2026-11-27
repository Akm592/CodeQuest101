import { describe, expect, it } from "vitest";

import { assertStepInvariants } from "../algorithms/testHelpers";
import { integrations, LANES, MCP_STEPS, SPEC_VERSION } from "./mcp";

type Rpc = { jsonrpc: string; id?: string | number; method?: string; params?: { _meta?: Record<string, unknown> }; result?: unknown };

describe("the MCP walkthrough", () => {
  it("is a well-formed step list", () => {
    assertStepInvariants(MCP_STEPS);
  });

  it("uses JSON-RPC 2.0 for every MCP hop, and every request carries the spec's _meta fields", () => {
    for (const step of MCP_STEPS) {
      for (const m of step.messages.filter((x) => x.mcp)) {
        const rpc = m.body as Rpc;
        expect(rpc.jsonrpc).toBe("2.0");
        if (rpc.method) {
          const meta = rpc.params?._meta ?? {};
          expect(meta["io.modelcontextprotocol/protocolVersion"]).toBe(SPEC_VERSION);
          expect(meta).toHaveProperty("io.modelcontextprotocol/clientInfo");
          expect(meta).toHaveProperty("io.modelcontextprotocol/clientCapabilities");
        }
      }
    }
  });

  it("answers every request with a response carrying the same id", () => {
    const requests = MCP_STEPS.flatMap((s) => s.messages).filter((m) => m.mcp && (m.body as Rpc).method);
    const responses = MCP_STEPS.flatMap((s) => s.messages).filter((m) => m.mcp && (m.body as Rpc).result);
    expect(requests.length).toBe(responses.length);
    for (const r of requests) expect(responses.some((x) => (x.body as Rpc).id === (r.body as Rpc).id)).toBe(true);
  });

  it("only sends MCP messages between client and server", () => {
    for (const m of MCP_STEPS.flatMap((s) => s.messages)) {
      if (m.mcp) expect(new Set([m.from, m.to])).toEqual(new Set(["client", "server"]));
      else expect([m.from, m.to]).not.toContain("server");
    }
    expect(LANES.map((l) => l.id)).toEqual(["user", "host", "client", "server"]);
  });

  it("counts integrations: m × n without a shared protocol, m + n with one", () => {
    expect(integrations(3, 4)).toEqual({ without: 12, with: 7 });
  });
});
