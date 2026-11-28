// MCP, the Model Context Protocol: a short, direct explainer. What it is, the
// three roles, what a server offers, one tool call message by message, how
// messages travel, and the principles that keep it safe. Facts follow the
// MCP specification, revision 2026-07-28.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { CHECKED_ON, MCP_STEPS, SPEC_VERSION } from "../../lib/ml/mcp";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "./colors";
import { SectionTitle } from "./mathBlocks";
import { IntegrationsDiagram, RolesDiagram, SequenceDiagram } from "./mcp/McpDiagrams";

const JUMPS: [string, string][] = [
  ["#mcp-what-title", "What is MCP?"],
  ["#mcp-roles-title", "Host, client, server"],
  ["#mcp-offer-title", "What a server offers"],
  ["#mcp-call-title", "One tool call"],
  ["#mcp-wire-title", "How messages travel"],
  ["#mcp-principles-title", "Key principles"],
  ["#mcp-vs-title", "MCP vs …"],
];

const Prose: React.FC<{ children: React.ReactNode }> = ({ children }) => <div className="max-w-3xl space-y-3 text-[15px] leading-relaxed text-muted-foreground">{children}</div>;

const Code: React.FC<{ children: React.ReactNode }> = ({ children }) => <code className="rounded bg-white/[0.07] px-1.5 py-0.5 font-mono text-[13px] text-foreground">{children}</code>;

const PRIMITIVES = [
  {
    name: "Tools",
    who: "Model-controlled",
    tone: C.teal,
    what: "Functions the model can call to do something or look something up: search flights, query a database, create a ticket.",
    methods: ["tools/list", "tools/call"],
    example: "get_weather(location)",
  },
  {
    name: "Resources",
    who: "Application-driven",
    tone: C.sky,
    what: "Data the host can read and add to the model's context, each with a URI: a file, a database schema, a document.",
    methods: ["resources/list", "resources/read"],
    example: "file:///project/README.md",
  },
  {
    name: "Prompts",
    who: "User-controlled",
    tone: C.violet,
    what: "Ready-made templates a person picks, often as a slash command, that fill in a message for the model.",
    methods: ["prompts/list", "prompts/get"],
    example: "/summarize-pull-request",
  },
];

const PRINCIPLES = [
  {
    title: "User consent and control",
    points: [
      "Users must explicitly consent to and understand all data access and operations.",
      "Users must retain control over what data is shared and what actions are taken.",
      "Implementors should provide clear UIs for reviewing and authorizing activities.",
    ],
  },
  {
    title: "Data privacy",
    points: [
      "Hosts must obtain explicit user consent before exposing user data to servers.",
      "Hosts must not transmit resource data elsewhere without user consent.",
      "User data should be protected with appropriate access controls.",
    ],
  },
  {
    title: "Tool safety",
    points: [
      "Tools represent arbitrary code execution and must be treated with appropriate caution.",
      "Descriptions of tool behavior, such as annotations, should be considered untrusted unless obtained from a trusted server.",
      "Hosts must obtain explicit user consent before invoking any tool, and users should understand what each tool does first.",
    ],
  },
];

const McpVisualizer: React.FC = () => {
  const [apps, setApps] = React.useState(3);
  const [tools, setTools] = React.useState(4);
  const player = useAlgorithmPlayer(MCP_STEPS, { initialDelayMs: 2500 });
  const index = Math.max(0, player.index);
  const step = MCP_STEPS[index];
  // On a narrow screen the diagram scrolls sideways; bring the current step's lanes into view.
  const seqBox = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = seqBox.current;
    if (!el || el.scrollWidth <= el.clientWidth || player.index < 0) return;
    const onWire = MCP_STEPS[player.index].messages.some((m) => m.mcp);
    el.scrollTo({ left: onWire ? el.scrollWidth : 0 });
  }, [player.index]);

  return (
    <article className="space-y-10">
      <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Jump to:</span>
        {JUMPS.map(([href, label]) => (
          <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
            {label}
          </a>
        ))}
      </nav>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="mcp-what-title" className="space-y-4">
        <SectionTitle id="mcp-what-title" kicker="In one sentence" title="What is MCP?" />
        <Prose>
          <p>
            <span className="text-foreground">The Model Context Protocol (MCP) is an open standard for connecting AI applications to the tools and
            data they need.</span> A server written once (for your calendar, your database, GitHub) works with any AI app that speaks MCP, and an
            app that speaks MCP can use any server. The official site's analogy: think of MCP like a USB-C port for AI applications.
          </p>
          <p>
            The problem it solves is counting. Without a shared protocol, every AI app needs its own custom integration with every tool. With one,
            each app and each tool only has to implement MCP once.
          </p>
        </Prose>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <IntegrationsDiagram apps={apps} tools={tools} />
          <div className="grid gap-4 sm:grid-cols-2">
            {(
              [
                ["mcp-apps", "AI apps", apps, setApps, 5],
                ["mcp-tools", "Tools and data sources", tools, setTools, 6],
              ] as const
            ).map(([id, label, v, set, max]) => (
              <div key={id} className="space-y-1.5">
                <div className="flex items-baseline justify-between">
                  <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
                    {label}
                  </label>
                  <span className="font-mono text-sm text-foreground">{v}</span>
                </div>
                <Slider id={id} value={[v]} min={1} max={max} step={1} onValueChange={([x]) => set(x)} aria-label={label} />
              </div>
            ))}
          </div>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="mcp-roles-title" className="space-y-4">
        <SectionTitle id="mcp-roles-title" kicker="Who's who" title="Three roles: host, client, server" />
        <Prose>
          <p>
            <span className="text-foreground">The host</span> is the AI application you use: a chat app, a code editor, an agent. It runs the model
            and decides what to do. <span className="text-foreground">A client</span> lives inside the host and holds the connection to one server:
            the host creates one client for each server it connects to. <span className="text-foreground">A server</span> is a program that offers
            capabilities over MCP. It can run on your machine or on the internet.
          </p>
        </Prose>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <div className="mx-auto max-w-3xl">
            <RolesDiagram />
          </div>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="mcp-offer-title" className="space-y-4">
        <SectionTitle id="mcp-offer-title" kicker="The building blocks" title="What a server offers" />
        <Prose>
          <p>
            A server can offer three kinds of thing. The useful way to tell them apart is <span className="text-foreground">who decides when they're
            used</span>.
          </p>
        </Prose>
        <div className="grid gap-3 md:grid-cols-3">
          {PRIMITIVES.map((p) => (
            <Surface key={p.name} variant="card" radius="2xl" className="space-y-2 p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-lg font-semibold" style={{ color: p.tone }}>
                  {p.name}
                </h3>
                <span className="rounded-full border px-2 py-0.5 text-[11px] text-foreground" style={{ borderColor: p.tone }}>
                  {p.who}
                </span>
              </div>
              <p className="text-sm leading-relaxed text-muted-foreground">{p.what}</p>
              <p className="font-mono text-xs text-foreground">{p.example}</p>
              <p className="text-xs text-muted-foreground">
                {p.methods.map((m, i) => (
                  <React.Fragment key={m}>
                    {i > 0 && " · "}
                    <Code>{m}</Code>
                  </React.Fragment>
                ))}
              </p>
            </Surface>
          ))}
        </div>
        <Prose>
          <p>
            It also works the other way. With <span className="text-foreground">elicitation</span>, a server can ask the person a question through
            the host, for example to confirm an option or fill in a missing detail. For anything sensitive, such as a password, it sends the person to a
            URL instead, so the secret never passes through the AI app. Servers can also tell the client when their list of tools, resources or
            prompts changes.
          </p>
        </Prose>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="mcp-call-title" className="space-y-4">
        <SectionTitle id="mcp-call-title" kicker="Message by message" title="One tool call, start to finish">
          <p>
            You ask an AI app about the weather, and it has a weather server connected. Step through to see every message. Solid teal arrows are
            MCP messages (between client and server); dashed grey ones happen inside the host or with you.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
            {/* Kept readable on phones: it scrolls sideways rather than shrinking its labels. */}
            <div ref={seqBox} className="min-w-0 overflow-x-auto scroll-smooth">
              <div className="min-w-[32rem]">
                <SequenceDiagram upTo={player.index} />
              </div>
            </div>
            <div className="min-w-0 space-y-3">
              <h3 className="font-semibold text-foreground">{player.index < 0 ? "Press Step to begin" : step.title}</h3>
              {player.index >= 0 &&
                step.messages.map((m, i) => (
                  <div key={i} className="space-y-1">
                    <p className="text-xs text-muted-foreground">
                      {m.from === m.to ? `inside the ${m.from}` : `${m.from} → ${m.to}`}
                      {m.mcp ? " · MCP (JSON-RPC 2.0)" : " · not MCP"}
                    </p>
                    <pre
                      className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-xl border bg-black/30 p-3 font-mono text-[12px] leading-relaxed text-foreground"
                      style={{ borderColor: m.mcp ? C.teal : "hsl(var(--border))" }}
                    >
                      {typeof m.body === "string" ? m.body : JSON.stringify(m.body, null, 2)}
                    </pre>
                  </div>
                ))}
            </div>
          </div>
          <VisualizerControls
            status={player.status}
            onPlay={player.play}
            onPause={player.pause}
            onReset={player.reset}
            onStepForward={player.stepForward}
            onStepBack={player.stepBack}
            delayMs={player.delayMs}
            onDelayChange={player.setDelayMs}
            minDelayMs={1000}
            maxDelayMs={6000}
            stepMs={250}
            stepIndex={player.index}
            stepCount={player.stepCount}
          />
          <p className="min-h-[3rem] text-sm text-foreground" aria-live="polite">
            {player.index < 0 ? "Six short steps: discover, list, decide, approve, call, answer." : step.explanation}
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="mcp-wire-title" className="space-y-4">
        <SectionTitle id="mcp-wire-title" kicker="Under the hood" title="How messages travel" />
        <Prose>
          <p>
            Every MCP message is <span className="text-foreground">JSON-RPC 2.0</span>: a request has a method and an id, a response carries the same
            id back, and a notification is a one-way message that expects no reply. The spec defines two standard ways to carry them:
          </p>
        </Prose>
        <div className="grid gap-3 md:grid-cols-2">
          <Surface variant="card" radius="2xl" className="space-y-1.5 p-4">
            <h3 className="font-semibold text-foreground">stdio, for local servers</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              The host starts the server as a program on your machine and exchanges messages through its standard input and output, one per line.
              No network involved; credentials usually come from the environment.
            </p>
          </Surface>
          <Surface variant="card" radius="2xl" className="space-y-1.5 p-4">
            <h3 className="font-semibold text-foreground">Streamable HTTP, for remote servers</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Each message is an HTTP POST to one endpoint; the reply comes back as JSON or as a stream. Remote servers that need sign-in use OAuth 2.1,
              so the person authorises access instead of pasting an API key into the app.
            </p>
          </Surface>
        </div>
        <Prose>
          <p>
            In the current version ({SPEC_VERSION}) the protocol is <span className="text-foreground">stateless</span>: there is no handshake and no
            session. Every request carries its protocol version, client details and capabilities in <Code>_meta</Code>, and a client can call{" "}
            <Code>server/discover</Code> to learn what a server supports. Earlier versions (up to 2025-11-25) opened each connection with an{" "}
            <Code>initialize</Code> handshake, and plenty of servers still speak them.
          </p>
        </Prose>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="mcp-principles-title" className="space-y-4">
        <SectionTitle id="mcp-principles-title" kicker="Trust and safety" title="Key principles">
          <p>
            MCP lets an AI app read real data and take real actions, so the spec is direct about safety. These are its three principles, in its own
            words.
          </p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-3">
          {PRINCIPLES.map((p) => (
            <Surface key={p.title} variant="card" radius="2xl" className="space-y-2 p-4">
              <h3 className="font-semibold text-foreground">{p.title}</h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
                {p.points.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </Surface>
          ))}
        </div>
        <Surface variant="card" radius="2xl" className="space-y-1.5 p-4">
          <h3 className="font-semibold text-foreground">What that means in practice</h3>
          <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-muted-foreground">
            <li>Only connect servers you trust: a server's tool descriptions go straight into the model's context, and a malicious one can try to steer it.</li>
            <li>Read what a tool will do before you allow it, especially tools that send, delete, buy or publish.</li>
            <li>Give servers the narrowest access that works: a read-only token, one folder, one repository.</li>
          </ul>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="mcp-vs-title" className="space-y-4">
        <SectionTitle id="mcp-vs-title" kicker="Where it fits" title="MCP vs …" />
        <div className="grid gap-3 md:grid-cols-3">
          {[
            ["Tool calling", "Tool (function) calling is how a model asks for a tool inside one app. MCP doesn't replace it: it standardises where the tools come from and how they're called, so the same tools work in every app.", "/visualize/aiAgents", "AI Agents & Tool Calling"],
            ["RAG", "RAG is a technique: retrieve passages, then answer with them. MCP is plumbing: a retrieval system can be exposed as an MCP tool or as resources, and any MCP app can then use it.", "/visualize/rag", "RAG"],
            ["A plain API", "An MCP server often wraps an existing API. What it adds is a standard, self-describing interface: the app can discover the tools, their arguments and their descriptions at run time.", null, null],
          ].map(([title, body, href, link]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {body}
                {href && (
                  <>
                    {" "}
                    <a href={href} className="text-primary underline-offset-2 hover:underline">
                      Open {link} →
                    </a>
                  </>
                )}
              </p>
            </Surface>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          Facts on this page follow the MCP specification, revision {SPEC_VERSION}, checked on {CHECKED_ON}. MCP changes quickly; see{" "}
          <a href="https://modelcontextprotocol.io" target="_blank" rel="noreferrer" className="text-primary underline-offset-2 hover:underline">
            modelcontextprotocol.io
          </a>{" "}
          for the latest.
        </p>
      </section>
    </article>
  );
};

export default McpVisualizer;
