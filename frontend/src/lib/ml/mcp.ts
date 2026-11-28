// The Model Context Protocol, as a sequence of real messages.
//
// The message shapes follow the MCP specification, revision 2026-07-28
// (modelcontextprotocol.io/specification/2026-07-28): JSON-RPC 2.0, no
// initialize handshake, and every request carrying its protocol version,
// client info and client capabilities in `_meta`. The weather server and its
// answer are illustrative, as in the spec's own examples.

import type { BaseStep } from "../algorithms/types";

export const SPEC_VERSION = "2026-07-28";
/** When this page's facts were last checked against the spec. */
export const CHECKED_ON = "2026-11-27";

export type Lane = "user" | "host" | "client" | "server";

export const LANES: { id: Lane; label: string; sub: string }[] = [
  { id: "user", label: "You", sub: "the person" },
  { id: "host", label: "Host + model", sub: "the AI app" },
  { id: "client", label: "MCP client", sub: "inside the host" },
  { id: "server", label: "MCP server", sub: "e.g. a weather tool" },
];

const META = {
  "io.modelcontextprotocol/protocolVersion": SPEC_VERSION,
  "io.modelcontextprotocol/clientInfo": { name: "ExampleClient", version: "1.0.0" },
  "io.modelcontextprotocol/clientCapabilities": {},
};

export interface McpMessage {
  from: Lane;
  to: Lane;
  /** Short label drawn on the arrow. */
  label: string;
  /** A JSON-RPC message, when this hop is MCP; plain text when it happens inside the host. */
  body: unknown;
  mcp: boolean;
}

export interface McpStep extends BaseStep {
  phase: "discover" | "list" | "ask" | "consent" | "call" | "answer";
  title: string;
  messages: McpMessage[];
}

const WEATHER_TOOL = {
  name: "get_weather",
  title: "Weather Information Provider",
  description: "Get current weather information for a location",
  inputSchema: {
    type: "object",
    properties: { location: { type: "string", description: "City name or zip code" } },
    required: ["location"],
  },
};

export const MCP_STEPS: McpStep[] = [
  {
    phase: "discover",
    title: "1. Find out what the server can do",
    explanation:
      "The client asks the server which protocol versions and features it supports. There is no handshake to set up a session: every request carries its own version and client details in _meta, so this call is optional, but servers must answer it.",
    messages: [
      {
        from: "client",
        to: "server",
        label: "server/discover",
        mcp: true,
        body: { jsonrpc: "2.0", id: "discover-1", method: "server/discover", params: { _meta: META } },
      },
      {
        from: "server",
        to: "client",
        label: "versions + capabilities",
        mcp: true,
        body: {
          jsonrpc: "2.0",
          id: "discover-1",
          result: {
            resultType: "complete",
            supportedVersions: [SPEC_VERSION],
            capabilities: { tools: {} },
            _meta: { "io.modelcontextprotocol/serverInfo": { name: "WeatherServer", version: "1.0.0" } },
          },
        },
      },
    ],
  },
  {
    phase: "list",
    title: "2. List the tools",
    explanation:
      "The client asks for the server's tools. Each comes with a name, a description written for the model, and a JSON Schema for its arguments. The host will show these to the model.",
    messages: [
      { from: "client", to: "server", label: "tools/list", mcp: true, body: { jsonrpc: "2.0", id: 1, method: "tools/list", params: { _meta: META } } },
      { from: "server", to: "client", label: "[get_weather]", mcp: true, body: { jsonrpc: "2.0", id: 1, result: { resultType: "complete", tools: [WEATHER_TOOL] } } },
    ],
  },
  {
    phase: "ask",
    title: "3. The model decides to use a tool",
    explanation:
      "You ask a question. The host gives the model your message plus the tool list, and the model replies with a request to call get_weather. This part is the model's ordinary tool calling, inside the host: it isn't MCP.",
    messages: [
      { from: "user", to: "host", label: "“Weather in Seattle?”", mcp: false, body: "What's the weather in Seattle right now?" },
      {
        from: "host",
        to: "host",
        label: "model picks a tool",
        mcp: false,
        body: { tool: "get_weather", arguments: { location: "Seattle, WA" } },
      },
    ],
  },
  {
    phase: "consent",
    title: "4. You approve the call",
    explanation:
      "Tools can do real things, so the spec says hosts must get explicit consent before invoking one, and there should always be a human who can say no. Many hosts let you approve a trusted tool once.",
    messages: [
      { from: "host", to: "user", label: "Allow get_weather?", mcp: false, body: "WeatherServer wants to run get_weather with { \"location\": \"Seattle, WA\" }. Allow?" },
      { from: "user", to: "host", label: "Allow", mcp: false, body: "Allow" },
    ],
  },
  {
    phase: "call",
    title: "5. Call the tool",
    explanation:
      "The client sends tools/call with the tool's name and arguments. The server runs it and returns content, here one text block. If the tool itself failed, the result would say isError: true, so the model can see what went wrong.",
    messages: [
      {
        from: "client",
        to: "server",
        label: "tools/call get_weather",
        mcp: true,
        body: { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "get_weather", arguments: { location: "Seattle, WA" }, _meta: META } },
      },
      {
        from: "server",
        to: "client",
        label: "content: text",
        mcp: true,
        body: {
          jsonrpc: "2.0",
          id: 2,
          result: { resultType: "complete", content: [{ type: "text", text: "Current weather in Seattle, WA:\nTemperature: 58°F\nConditions: Light rain" }], isError: false },
        },
      },
    ],
  },
  {
    phase: "answer",
    title: "6. The model answers",
    explanation:
      "The host hands the tool's result back to the model, which writes the reply. The same client could now call other tools on this server, and the host can hold clients for many servers at once.",
    messages: [
      { from: "host", to: "host", label: "result → model", mcp: false, body: "Tool result: Current weather in Seattle, WA: 58°F, light rain." },
      { from: "host", to: "user", label: "the answer", mcp: false, body: "It's 58°F and lightly raining in Seattle right now." },
    ],
    done: true,
  },
];

/** Integrations needed without and with a shared protocol, for m apps and n tools. */
export const integrations = (apps: number, tools: number) => ({ without: apps * tools, with: apps + tools });
