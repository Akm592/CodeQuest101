// Load Balancing: the second System Design page, the first built on the
// playground engine. Live traffic through a load balancer to N servers (with
// a slow server or a crash to tell the policies apart), a step-by-step look
// at how each policy picks, p99 against load for every policy, the maths,
// and what goes wrong in production.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { loadBalancingGuide, loadBalancingGuideStepFor } from "../../lib/guides/systemDesignGuides";
import { runInBackground } from "../../lib/sysdesign/engine/background";
import type { LbPolicy } from "../../lib/sysdesign/engine/types";
import {
  buildLbWalk,
  capacity,
  CRASH_AT,
  CRASH_UNTIL,
  CURVE_LOADS,
  CURVE_MS,
  CURVE_SERVERS,
  curveJobs,
  FRAME_MS,
  LB_POLICIES,
  PER_SERVER,
  POLICY_ORDER,
  runLb,
  SLOW_FACTOR,
  TIMEOUT_MS,
  WALK_DURATIONS,
  WALK_SERVERS,
} from "../../lib/sysdesign/loadBalancing";
import { cn } from "../../lib/utils";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "../ml/colors";
import { SectionTitle } from "../ml/mathBlocks";
import { type Resource, Resources } from "../ml/Resources";
import { ConceptFigures, Plot, Segmented, Stat } from "../ml/shared";
import { loadBalancingFigures } from "./figures/loadBalancingFigures";
import { LbDiagram } from "./loadBalancing/LbDiagram";
import LbMath from "./loadBalancing/LbMath";
import { TimeChart } from "./TimeChart";

const JUMPS: [string, string][] = [
  ["#lb-traffic-title", "Run traffic"],
  ["#lb-walk-title", "Watch it pick"],
  ["#lb-curves-title", "Policies under load"],
  ["#lb-math-title", "The maths"],
  ["#lb-wrong-title", "What goes wrong"],
  ["#lb-interview-title", "In the interview"],
  ["#lb-res-title", "Resources"],
  ["#lb-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "Load Balancing",
    source: "Sam Rose (samwho.dev)",
    url: "https://samwho.dev/load-balancing/",
    kind: "course",
    note: "An interactive essay with animated requests: round robin, weighted round robin, least connections and latency-aware balancing, with their percentiles compared.",
  },
  {
    title: "Load Balancing in the Datacenter",
    source: "Google SRE book, chapter 20",
    url: "https://sre.google/sre-book/load-balancing-datacenter/",
    kind: "book",
    note: "How Google spreads load inside a datacenter: round robin vs least-loaded, why connection counts mislead, lame-duck servers and subsetting.",
  },
  {
    title: "Supported load balancers",
    source: "Envoy proxy docs",
    url: "https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/load_balancers",
    kind: "docs",
    note: "A real proxy's options. Its “least request” picks two random hosts and takes the less busy one: the best-of-two policy on this page.",
  },
  {
    title: "The Power of Two Random Choices: A Survey",
    source: "Mitzenmacher, Richa & Sitaraman",
    url: "https://www.eecs.harvard.edu/~michaelm/postscripts/handbook2001.pdf",
    kind: "paper",
    note: "The theory behind best of two: checking just two random servers instead of one cuts the worst pile-up dramatically.",
  },
  {
    title: "How Elastic Load Balancing works",
    source: "Amazon Web Services",
    url: "https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html",
    kind: "docs",
    note: "A managed load balancer: health checks, spreading across availability zones, and which routing algorithm each AWS balancer uses.",
  },
  {
    title: "The System Design Primer: Load balancer",
    source: "Donne Martin, GitHub",
    url: "https://github.com/donnemartin/system-design-primer",
    kind: "book",
    note: "The free classic. Its load balancer section covers active-passive vs active-active, layer 4 vs layer 7 and horizontal scaling.",
  },
];

const msLabel = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);
const POLICY_OPTIONS = POLICY_ORDER.map((p) => ({ value: p, label: LB_POLICIES[p].label }));
const POLICY_COLOR: Record<LbPolicy, string> = { roundRobin: C.amber, random: C.red, leastOutstanding: C.teal, powerOfTwo: C.violet };
const ON_OFF = [
  { value: "off", label: "No" },
  { value: "on", label: "Yes" },
];

const LabeledSlider: React.FC<{ id: string; label: string; shown: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void; disabled?: boolean }> = ({
  id,
  label,
  shown,
  value,
  min,
  max,
  step,
  onChange,
  disabled,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider id={id} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} disabled={disabled} aria-label={label} />
  </div>
);

type CurvePoint = { load: number; p99: number };
type Curves = Record<LbPolicy, CurvePoint[]>;

/** The policy curves take a second or so of simulation, so they run in a background worker, once per setting. */
function useCurves(slow: boolean): Curves | null {
  const cache = React.useRef(new Map<boolean, Curves>());
  const [, rerender] = React.useState(0);
  React.useEffect(() => {
    if (cache.current.has(slow)) return;
    let live = true;
    const jobs = curveJobs(slow);
    Promise.all(jobs.map((j) => runInBackground(j.design, j.scenario))).then((results) => {
      const curves = Object.fromEntries(POLICY_ORDER.map((p) => [p, [] as CurvePoint[]])) as Curves;
      results.forEach((r, i) => curves[jobs[i].policy].push({ load: jobs[i].load, p99: r.clients.users.latency.p99 }));
      cache.current.set(slow, curves);
      if (live) rerender((n) => n + 1);
    });
    return () => {
      live = false;
    };
  }, [slow]);
  return cache.current.get(slow) ?? null;
}

const LoadBalancingVisualizer: React.FC = () => {
  // --- Live traffic
  const [servers, setServers] = React.useState(4);
  const [rate, setRate] = React.useState(300);
  const [policy, setPolicy] = React.useState<LbPolicy>("roundRobin");
  const [slow, setSlow] = React.useState(false);
  const [crash, setCrash] = React.useState(false);
  const [healthCheck, setHealthCheck] = React.useState(3);
  const options = { servers, rate, policy, slow, crash: crash && servers > 1, healthCheckMs: healthCheck * 1000 };
  const run = React.useMemo(() => runLb(options), [servers, rate, policy, slow, crash, healthCheck]); // eslint-disable-line react-hooks/exhaustive-deps
  const traffic = useAlgorithmPlayer(run.frames, { initialDelayMs: 250 });
  const frame = traffic.current;
  const upto = frame ? traffic.index : -1;
  const locked = traffic.status === "running";
  const cap = capacity(servers, slow);

  // --- Walkthrough
  const [walkPolicy, setWalkPolicy] = React.useState<LbPolicy>("roundRobin");
  const walkSteps = React.useMemo(() => buildLbWalk(walkPolicy), [walkPolicy]);
  const walk = useAlgorithmPlayer(walkSteps, { initialDelayMs: 1100 });
  const ws = walk.current ?? walkSteps[0];
  const walkTotals = React.useMemo(() => POLICY_ORDER.map((p) => ({ p, wait: buildLbWalk(p).at(-1)!.totalWait })), []);

  // --- Curves
  const [curveSlow, setCurveSlow] = React.useState(false);
  const curves = useCurves(curveSlow);

  const latencyTicks = [10, 100, 1000, 10000].map((v) => ({ v, label: msLabel(v) }));
  // Size the p99 axis to the data, so the normal case isn't squashed by the slow-server scale.
  const curveTop = curves ? Math.max(500, 1.4 * Math.max(...POLICY_ORDER.flatMap((p) => curves[p].map((c) => c.p99)))) : 1000;
  const curveTicks = [100, 200, 500, 1000, 3000, 10000].filter((v) => v < curveTop / 1.3);
  const yLo = Math.log10(60);
  const yHi = Math.log10(curveTop);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={loadBalancingFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lb-traffic-title" className="space-y-4">
        <SectionTitle id="lb-traffic-title" kicker="Simulate it" title="Run traffic through a load balancer">
          <p>
            Each server has 2 workers and takes about 20 ms a request, so it handles about {PER_SERVER} requests a second. Users give up after{" "}
            {TIMEOUT_MS / 1000} s. Press Start with Round robin, then turn on the slow server or the crash and try the other policies.
          </p>
        </SectionTitle>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-4 sm:p-5">
            <LbDiagram frame={frame} servers={servers} rate={rate} policyLabel={LB_POLICIES[policy].label} slow={slow} />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Latency (log scale)</p>
                <TimeChart
                  label="Median and 99th-percentile latency over time, log scale"
                  series={[
                    { name: "p99", values: run.frames.map((f) => Math.max(f.p99, 10)), color: C.red },
                    { name: "p50", values: run.frames.map((f) => Math.max(f.p50, 10)), color: C.sky },
                  ]}
                  upto={upto}
                  step={FRAME_MS / 1000}
                  yDomain={[1, 4]}
                  yTicks={latencyTicks}
                  transform={Math.log10}
                />
                <div className="mt-1 flex gap-4 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-viz-pointer" /> median (p50)</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-viz-swap" /> slowest 1% (p99)</span>
                </div>
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Requests a second</p>
                <TimeChart
                  label="Successful and failed requests per second over time"
                  series={[
                    { name: "succeeded", values: run.frames.map((f) => f.ok), color: C.green },
                    { name: "failed", values: run.frames.map((f) => f.failed), color: C.red },
                  ]}
                  upto={upto}
                  step={FRAME_MS / 1000}
                  yDomain={[0, Math.max(100, Math.ceil((rate * 1.3) / 100) * 100)]}
                  yTicks={[0, Math.round(rate / 2), rate].map((v) => ({ v, label: String(v) }))}
                />
                <div className="mt-1 flex gap-4 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4" style={{ background: C.green }} /> succeeded</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-viz-swap" /> failed</span>
                </div>
              </div>
            </div>
            <VisualizerControls
              status={traffic.status}
              onPlay={traffic.play}
              onPause={traffic.pause}
              onReset={traffic.reset}
              onStepForward={traffic.stepForward}
              onStepBack={traffic.stepBack}
              delayMs={traffic.delayMs}
              onDelayChange={traffic.setDelayMs}
              minDelayMs={60}
              maxDelayMs={1500}
              stepMs={20}
              stepIndex={traffic.index}
              stepCount={traffic.stepCount}
            />
            <p className="min-h-[3rem] text-sm text-foreground" aria-live="polite">
              {frame ? frame.explanation : "Each step is half a second of traffic. The faint lines are the whole run; press Start to play it."}
            </p>
          </Surface>

          <div className="flex min-w-0 flex-col gap-4">
            <Surface variant="card" radius="2xl" className="space-y-4 p-4">
              <Segmented label="Policy" value={policy} onChange={setPolicy} disabled={locked} options={POLICY_OPTIONS} />
              <p className="-mt-2 text-xs text-muted-foreground">{LB_POLICIES[policy].blurb}</p>
              <LabeledSlider id="lb-servers" label="Servers" shown={`${servers} (up to ${cap.toLocaleString()}/s)`} value={servers} min={1} max={8} step={1} onChange={setServers} disabled={locked} />
              <LabeledSlider id="lb-rate" label="Traffic" shown={`${rate} req/s`} value={rate} min={50} max={800} step={25} onChange={setRate} disabled={locked} />
              <Segmented label={`One slow server (×${SLOW_FACTOR})`} value={slow ? "on" : "off"} onChange={(v) => setSlow(v === "on")} disabled={locked} options={ON_OFF} />
              <Segmented label={`Crash the last server at ${CRASH_AT / 1000} s`} value={crash ? "on" : "off"} onChange={(v) => setCrash(v === "on")} disabled={locked || servers === 1} options={ON_OFF} />
              <LabeledSlider id="lb-health" label="Health check notices after" shown={`${healthCheck} s`} value={healthCheck} min={1} max={5} step={1} onChange={setHealthCheck} disabled={locked || !crash || servers === 1} />
            </Surface>
            <Surface variant="card" radius="2xl" className="space-y-2 p-4">
              <p className="text-sm font-semibold text-foreground">Whole run ({run.total.sent.toLocaleString()} requests)</p>
              <dl className="grid grid-cols-2 gap-2">
                <Stat label="Median latency" value={msLabel(run.total.p50)} />
                <Stat label="p99 latency" value={msLabel(run.total.p99)} tone={run.total.p99 > 1000 ? C.redText : undefined} />
                <Stat label="Failed" value={run.total.failed.toLocaleString()} tone={run.total.failed ? C.redText : undefined} />
                <Stat label="Longest queue" value={run.total.maxQueue.toLocaleString()} tone={run.total.maxQueue > 50 ? C.redText : undefined} />
              </dl>
              <p className="text-xs text-muted-foreground">
                Share of requests per server: {run.total.share.map((s) => `${Math.round(s * 100)}%`).join(" · ")}
                {crash && servers > 1 ? `. The crash lasts until ${CRASH_UNTIL / 1000} s.` : ""}
              </p>
            </Surface>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lb-walk-title" className="space-y-4">
        <SectionTitle id="lb-walk-title" kicker="Up close" title="Watch the balancer pick">
          <p>
            {WALK_SERVERS.length} servers, each doing one request at a time, and {WALK_DURATIONS.length} requests arriving one a tick. Request 0 is slow (
            {WALK_DURATIONS[0]} ticks). Step through, then switch the policy: the only thing that changes is which server each request goes to.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
          <Segmented label="Policy" value={walkPolicy} onChange={setWalkPolicy} disabled={walk.status === "running"} options={POLICY_OPTIONS} />
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Requests (number = ticks of work)</p>
            <ol className="flex flex-wrap gap-1.5" aria-label="Request sequence">
              {WALK_DURATIONS.map((d, i) => {
                const step = walkSteps[i + 1];
                const done = ws.phase === "done" || (ws.phase !== "start" && i <= ws.t);
                return (
                  <li
                    key={i}
                    className={cn(
                      "grid h-10 w-10 place-items-center rounded-lg border font-mono text-sm",
                      ws.phase !== "start" && ws.phase !== "done" && i === ws.t ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : "",
                      done ? (step.wait ? "border-viz-compare bg-viz-compare/15 text-foreground" : "border-viz-found bg-viz-found/20 text-foreground") : "border-ink/15 text-muted-foreground",
                    )}
                  >
                    <span className="leading-none">
                      <span className="block text-[9px] text-muted-foreground">#{i}</span>
                      <span className="font-semibold">{d}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <div className="space-y-2">
              <p className="text-xs text-muted-foreground">Unfinished requests on each server at tick {ws.t} (first one is being worked on)</p>
              {WALK_SERVERS.map((name, i) => {
                const jobs = ws.servers[i];
                const picked = ws.chosen === i;
                const compared = ws.compared?.includes(i);
                return (
                  <div key={name} className="flex items-center gap-2">
                    <span
                      className={cn(
                        "grid h-10 w-10 shrink-0 place-items-center rounded-lg border-2 font-mono font-bold",
                        picked ? "border-viz-found bg-viz-found/20" : compared ? "border-viz-pointer bg-viz-pointer/10" : "border-ink/15",
                      )}
                    >
                      {name}
                    </span>
                    <div className="flex min-h-10 flex-wrap items-center gap-1">
                      {jobs.length === 0 && <span className="text-xs text-muted-foreground">idle</span>}
                      {jobs.map((j, k) => (
                        <span
                          key={j.req}
                          className={cn(
                            "rounded-md border px-2 py-1 font-mono text-xs",
                            k === 0 ? "border-viz-current bg-viz-current/15" : "border-viz-compare bg-viz-compare/15",
                            j.req === ws.t && ws.phase !== "start" && ws.phase !== "done" ? "ring-2 ring-viz-found" : "",
                          )}
                        >
                          #{j.req}
                          <span className="text-muted-foreground"> → {j.end}</span>
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <dl className="grid grid-cols-2 gap-2 self-start">
              <Stat label="Total wait" value={`${ws.totalWait} tick${ws.totalWait === 1 ? "" : "s"}`} tone={ws.totalWait ? C.amber : C.green} />
              <Stat label="Longest wait" value={`${ws.maxWait} tick${ws.maxWait === 1 ? "" : "s"}`} />
            </dl>
          </div>
          <VisualizerControls
            status={walk.status}
            onPlay={walk.play}
            onPause={walk.pause}
            onReset={walk.reset}
            onStepForward={walk.stepForward}
            onStepBack={walk.stepBack}
            delayMs={walk.delayMs}
            onDelayChange={walk.setDelayMs}
            minDelayMs={300}
            maxDelayMs={3000}
            stepMs={100}
            stepIndex={walk.index}
            stepCount={walk.stepCount}
          />
          <p className="min-h-[2.5rem] text-sm text-foreground" aria-live="polite">
            {walk.current ? ws.explanation : "Press Step to send the first request."}
          </p>
          <p className="border-t border-ink/10 pt-3 text-sm text-muted-foreground">
            Same requests, four policies, total wait: {walkTotals.map((t) => `${LB_POLICIES[t.p].label} ${t.wait}`).join(", ")} ticks. “→ 6” means the request
            finishes at tick 6. Least busy is a min-heap problem in code: keep servers ordered by unfinished requests and take the top.
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lb-curves-title" className="space-y-4">
        <SectionTitle id="lb-curves-title" kicker="Where they differ" title="Policies under rising load">
          <p>
            p99 latency for {CURVE_SERVERS} servers as traffic rises from half to 95% of what they can handle together, each point a{" "}
            {CURVE_MS / 1000}-second simulated run. Users wait as long as it takes here, so every request counts.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-3 p-4 sm:p-5">
          <Segmented label={`One slow server (×${SLOW_FACTOR})`} value={curveSlow ? "on" : "off"} onChange={(v) => setCurveSlow(v === "on")} options={ON_OFF} />
          <div className="mx-auto max-w-lg">
            {curves ? (
              <Plot xDomain={[0.48, 0.97]} yDomain={[yLo, yHi]} width={440} height={250} label="p99 latency against load for each load balancing policy, log scale">
                {(s) => (
                  <>
                    {curveTicks.map((v) => (
                      <g key={v}>
                        <line x1={s.x(0.48)} x2={s.x(0.97)} y1={s.y(Math.log10(v))} y2={s.y(Math.log10(v))} stroke={C.grid} strokeWidth={0.6} />
                        <text x={s.x(0.48) + 4} y={s.y(Math.log10(v)) - 3} fontSize={11} fill={C.muted}>
                          {msLabel(v)}
                        </text>
                      </g>
                    ))}
                    {CURVE_LOADS.map((l) => (
                      <text key={l} x={s.x(l)} y={s.y(yLo) - 4} textAnchor="middle" fontSize={11} fill={C.muted}>
                        {Math.round(l * 100)}%
                      </text>
                    ))}
                    {POLICY_ORDER.map((p) => (
                      <g key={p}>
                        <path d={curves[p].map((c, i) => `${i ? "L" : "M"}${s.x(c.load).toFixed(1)},${s.y(Math.log10(Math.max(c.p99, 60))).toFixed(1)}`).join(" ")} fill="none" stroke={POLICY_COLOR[p]} strokeWidth={2.4} />
                        {curves[p].map((c) => (
                          <circle key={c.load} cx={s.x(c.load)} cy={s.y(Math.log10(Math.max(c.p99, 60)))} r={3} fill={POLICY_COLOR[p]} />
                        ))}
                      </g>
                    ))}
                  </>
                )}
              </Plot>
            ) : (
              <div className="grid h-64 place-items-center text-sm text-muted-foreground" role="status">
                Simulating {POLICY_ORDER.length * CURVE_LOADS.length} runs…
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            {POLICY_ORDER.map((p) => (
              <span key={p} className="flex items-center gap-1.5">
                <span className="h-0.5 w-5" style={{ background: POLICY_COLOR[p] }} /> {LB_POLICIES[p].label}
              </span>
            ))}
            <span>across: traffic as a share of capacity · up: p99, log scale</span>
          </div>
          <p className="text-sm text-foreground">
            {curveSlow
              ? `With one server ${SLOW_FACTOR}× slower, round robin and random (their lines overlap at the top) still send it an eighth of the traffic, more than it can handle even at half load, so its queue grows for the whole run. Least busy and best of two notice it stays busy and send it less. Near the right edge every policy struggles: the slow server took away three quarters of one server's capacity.`
              : "With identical servers the gap is about luck: random and round robin let queues build at one server while another is idle. Least busy and best of two keep p99 low until the servers are nearly full."}
          </p>
        </Surface>
      </section>

      <LbMath />

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lb-wrong-title" className="space-y-4">
        <SectionTitle id="lb-wrong-title" kicker="In production" title="What goes wrong">
          <p>“Add a load balancer” is rarely the end of the question. These are the follow-ups interviewers like.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[
            ["The balancer is a single point of failure", "If the one load balancer dies, everything does. Run a pair (active-passive with a floating IP, or active-active), and use DNS to spread users over several."],
            ["Health checks are slow to notice", "Between a crash and the next failed checks, requests still go to the dead server and fail, as in the crash run. Shorter checks find failures sooner but can flap on a brief hiccup."],
            ["Fast errors look like an idle server", "A broken server that answers instantly with errors has no requests in progress, so least-busy policies send it more. Count errors as load, or eject servers that fail too often."],
            ["A slow server isn't a dead one", "A server that is overloaded, swapping or garbage-collecting still passes health checks. Blind policies keep feeding it; least busy and best of two route around it."],
            ["Sticky sessions", "Pinning each user to one server keeps their in-memory session but makes load uneven and loses sessions when that server dies. Keep servers stateless: put sessions in Redis or a database."],
            ["Long-lived connections", "WebSockets and gRPC streams stay on the server they first landed on, so new servers get none of the existing load. Balance per request where you can, or rebalance connections slowly."],
          ].map(([title, body]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </Surface>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="lb-interview-title" className="space-y-4">
        <SectionTitle id="lb-interview-title" kicker="Say it out loud" title="Adding a load balancer in an interview">
          <p>When one server isn't enough, walk through these instead of just drawing a box labelled “LB”.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground marker:text-primary">
            <li><span className="font-semibold">Why:</span> the traffic estimate is more than one server handles. Say both numbers (for example 5,000 req/s against about 1,000 per server).</li>
            <li><span className="font-semibold">Stateless servers:</span> any server can take any request because sessions and data live in shared stores, not in a server's memory.</li>
            <li><span className="font-semibold">Layer 4 or 7:</span> layer 4 balances connections by IP and port (fast, simple); layer 7 reads HTTP, so it can route by path or header and terminate TLS.</li>
            <li><span className="font-semibold">Policy:</span> round robin for identical servers and similar requests; least connections (or best of two) when request times vary or servers differ.</li>
            <li><span className="font-semibold">Health checks:</span> how often, and what happens to requests in the window before a failure is noticed (retry on another server, with a limit).</li>
            <li><span className="font-semibold">Redundancy:</span> two balancers, so the balancer isn't the new single point of failure; several zones or regions behind DNS for big systems.</li>
            <li><span className="font-semibold">The numbers:</span> how many servers at about 70% busy, plus spare capacity for a failure (see the maths above), and autoscaling for daily peaks.</li>
          </ol>
        </Surface>
      </section>

      <Resources id="lb-res-title" items={RESOURCES} />

      <div id="lb-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={loadBalancingGuide} activeStageId={walk.current ? loadBalancingGuideStepFor(walk.current) : null} />
      </div>
    </div>
  );
};

export default LoadBalancingVisualizer;
