// Caching: the first System Design page. Live traffic through a cache in
// front of a database (the shared request simulator), a step-by-step eviction
// walkthrough, eviction policies compared, what writes do to freshness, the
// back-of-the-envelope maths and what goes wrong in production.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { cachingGuide, cachingGuideStepFor } from "../../lib/guides/systemDesignGuides";
import { POLICY_LABEL, type Policy } from "../../lib/sysdesign/cache";
import {
  buildWalkSteps,
  CURVE_SIZES,
  DB_CAPACITY,
  FRAME_MS,
  policyCurves,
  runTraffic,
  runWrites,
  SKEW,
  WALK_CAPACITY,
  WALK_SEQUENCE,
  WORKLOADS,
  WRITE_KEYS,
  WRITE_RATE,
  WRITE_STRATEGIES,
  type Skew,
  type Workload,
  type WriteStrategy,
} from "../../lib/sysdesign/caching";
import { cn } from "../../lib/utils";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "../ml/colors";
import { SectionTitle } from "../ml/mathBlocks";
import { type Resource, Resources } from "../ml/Resources";
import { ConceptFigures, Plot, Segmented, Stat } from "../ml/shared";
import CachingMath from "./caching/CachingMath";
import { TrafficDiagram } from "./caching/TrafficDiagram";
import { cachingFigures } from "./figures/cachingFigures";
import { TimeChart } from "./TimeChart";

const JUMPS: [string, string][] = [
  ["#sd-traffic-title", "Run traffic"],
  ["#sd-walk-title", "Watch it evict"],
  ["#sd-policy-title", "LRU vs LFU vs FIFO"],
  ["#sd-writes-title", "Writes & stale data"],
  ["#sd-math-title", "The maths"],
  ["#sd-wrong-title", "What goes wrong"],
  ["#sd-interview-title", "In the interview"],
  ["#sd-res-title", "Resources"],
  ["#sd-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "Caching (System Design in a Hurry)",
    source: "Hello Interview",
    url: "https://www.hellointerview.com/learn/system-design/core-concepts/caching",
    kind: "course",
    note: "Where caches sit, cache-aside vs write-through, eviction and the stampede problem, written for interviews.",
  },
  {
    title: "Caching Best Practices",
    source: "Amazon Web Services",
    url: "https://aws.amazon.com/caching/best-practices/",
    kind: "docs",
    note: "Lazy loading vs write-through, choosing TTLs, eviction and the thundering herd, from the people who run ElastiCache.",
  },
  {
    title: "Key eviction",
    source: "Redis docs",
    url: "https://redis.io/docs/latest/develop/reference/eviction/",
    kind: "docs",
    note: "The real eviction policies (allkeys-lru, allkeys-lfu, volatile-ttl…) and how Redis approximates LRU by sampling.",
  },
  {
    title: "Cache Systems Every Developer Should Know",
    source: "ByteByteGo",
    url: "https://bytebytego.com/guides/cache-systems-every-developer-should-know/",
    kind: "course",
    note: "One diagram of every layer that caches, from the CPU and browser to the CDN, load balancer and database.",
  },
  {
    title: "The System Design Primer: Cache",
    source: "Donne Martin, GitHub",
    url: "https://github.com/donnemartin/system-design-primer",
    kind: "book",
    note: "The free classic. Its cache section compares cache-aside, write-through, write-behind and refresh-ahead.",
  },
  {
    title: "Scaling Memcache at Facebook",
    source: "Nishtala et al., NSDI 2013",
    url: "https://www.usenix.org/conference/nsdi13/technical-sessions/presentation/nishtala",
    kind: "paper",
    note: "How a huge cache fleet really works: delete-on-write, stale sets, thundering herds and the leases that fix them.",
  },
];

const pct = (x: number) => `${Math.round(x * 100)}%`;
const msLabel = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);

const SKEW_OPTIONS = (Object.keys(SKEW) as Skew[]).map((k) => ({ value: k, label: SKEW[k].label }));
const POLICY_OPTIONS = (Object.keys(POLICY_LABEL) as Policy[]).map((p) => ({ value: p, label: POLICY_LABEL[p] }));
const POLICY_COLOR: Record<Policy, string> = { lru: C.teal, lfu: C.violet, fifo: C.amber };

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

const CachingVisualizer: React.FC = () => {
  // --- Live traffic
  const [cacheSize, setCacheSize] = React.useState(0);
  const [skew, setSkew] = React.useState<Skew>("strong");
  const [rate, setRate] = React.useState(300);
  const [policy, setPolicy] = React.useState<Policy>("lru");
  const [shift, setShift] = React.useState(false);
  const run = React.useMemo(() => runTraffic({ cacheSize, policy, skew, rate, shift }), [cacheSize, policy, skew, rate, shift]);
  const traffic = useAlgorithmPlayer(run.frames, { initialDelayMs: 250 });
  const frame = traffic.current;
  const upto = frame ? traffic.index : -1;
  const trafficLocked = traffic.status === "running";

  // --- Walkthrough
  const [walkPolicy, setWalkPolicy] = React.useState<Policy>("lru");
  const walkSteps = React.useMemo(() => buildWalkSteps(walkPolicy), [walkPolicy]);
  const walk = useAlgorithmPlayer(walkSteps, { initialDelayMs: 1100 });
  const ws = walk.current ?? walkSteps[0];
  const walkTotals = React.useMemo(
    () => (Object.keys(POLICY_LABEL) as Policy[]).map((p) => ({ p, hits: buildWalkSteps(p).at(-1)!.hits })),
    [],
  );

  // --- Policy curves
  const [workload, setWorkload] = React.useState<Workload>("zipf");
  const curves = React.useMemo(() => policyCurves(workload), [workload]);
  const at100 = (p: Policy) => curves[p].find((c) => c.size === 100)!.hitRate;
  const bestAt100 = (Object.keys(curves) as Policy[]).sort((a, b) => at100(b) - at100(a))[0];

  // --- Writes
  const [ttl, setTtl] = React.useState(30);
  const [writeShare, setWriteShare] = React.useState(0.1);
  const writes = React.useMemo(
    () => (Object.keys(WRITE_STRATEGIES) as WriteStrategy[]).map((s) => ({ s, r: runWrites(s, ttl, writeShare) })),
    [ttl, writeShare],
  );

  // Tick values are raw milliseconds; the chart applies the same log transform as to the data.
  const latencyTicks = [1, 10, 100, 1000, 10000].map((v) => ({ v, label: msLabel(v) }));

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={cachingFigures} />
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
      <section aria-labelledby="sd-traffic-title" className="space-y-4">
        <SectionTitle id="sd-traffic-title" kicker="Simulate it" title="Run traffic through a cache">
          <p>
            Simulated users request 1,000 different keys. The database answers a query in about 20 ms and runs 4 at a time, so it tops out near{" "}
            {DB_CAPACITY} requests a second. Start with no cache at 300 a second and press Start, then give it a cache and run it again.
          </p>
        </SectionTitle>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-4 sm:p-5">
            <TrafficDiagram frame={frame} rate={rate} cacheSize={cacheSize} />
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Hit rate</p>
                <TimeChart
                  label="Cache hit rate over time"
                  series={[{ name: "hit rate", values: run.frames.map((f) => f.hitRate), color: C.green }]}
                  upto={upto}
                  step={FRAME_MS / 1000}
                  yDomain={[0, 1]}
                  yTicks={[0, 0.5, 1].map((v) => ({ v, label: pct(v) }))}
                />
              </div>
              <div>
                <p className="mb-1 text-xs font-medium text-muted-foreground">Latency (log scale)</p>
                <TimeChart
                  label="Median and 99th-percentile latency over time, log scale"
                  series={[
                    { name: "p99", values: run.frames.map((f) => Math.max(f.p99, 1)), color: C.red },
                    { name: "p50", values: run.frames.map((f) => Math.max(f.p50, 1)), color: C.sky },
                  ]}
                  upto={upto}
                  step={FRAME_MS / 1000}
                  yDomain={[0, 4]}
                  yTicks={latencyTicks}
                  transform={Math.log10}
                />
                <div className="mt-1 flex gap-4 text-[11px] text-muted-foreground">
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-viz-pointer" /> median (p50)</span>
                  <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-viz-swap" /> slowest 1% (p99)</span>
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
              <LabeledSlider id="sd-size" label="Cache size" shown={cacheSize ? `${cacheSize} keys (${pct(cacheSize / 1000)})` : "none"} value={cacheSize} min={0} max={200} step={10} onChange={setCacheSize} disabled={trafficLocked} />
              <LabeledSlider id="sd-rate" label="Traffic" shown={`${rate} req/s`} value={rate} min={50} max={400} step={25} onChange={setRate} disabled={trafficLocked} />
              <Segmented label="Popularity" value={skew} onChange={setSkew} disabled={trafficLocked} options={SKEW_OPTIONS} />
              <p className="-mt-2 text-xs text-muted-foreground">{SKEW[skew].blurb}</p>
              <Segmented label="Eviction policy" value={policy} onChange={setPolicy} disabled={trafficLocked || cacheSize === 0} options={POLICY_OPTIONS} />
              <Segmented
                label="Favourites change halfway"
                value={shift ? "on" : "off"}
                onChange={(v) => setShift(v === "on")}
                disabled={trafficLocked}
                options={[
                  { value: "off", label: "No" },
                  { value: "on", label: "Yes" },
                ]}
              />
            </Surface>
            <Surface variant="card" radius="2xl" className="space-y-2 p-4">
              <p className="text-sm font-semibold text-foreground">Whole run ({run.total.requests.toLocaleString()} requests)</p>
              <dl className="grid grid-cols-2 gap-2">
                <Stat label="Hit rate" value={pct(run.total.hitRate)} tone={C.green} />
                <Stat label="Median latency" value={msLabel(run.total.p50)} />
                <Stat label="p99 latency" value={msLabel(run.total.p99)} tone={run.total.p99 > 1000 ? C.redText : undefined} />
                <Stat label="Longest DB queue" value={run.total.maxQueue.toLocaleString()} tone={run.total.maxQueue > 50 ? C.redText : undefined} />
              </dl>
              <p className="text-xs text-muted-foreground">p99: 99% of requests were faster than this. Interviewers care about it more than the average.</p>
            </Surface>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="sd-walk-title" className="space-y-4">
        <SectionTitle id="sd-walk-title" kicker="Up close" title="Watch the cache decide what to evict">
          <p>
            A cache with room for {WALK_CAPACITY} keys and {WALK_SEQUENCE.length} requests. “A” and “B” are popular; “E”, “F” and “G” are read
            once, like a report scanning old data. Step through, then switch the policy and compare.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
          <Segmented label="Eviction policy" value={walkPolicy} onChange={setWalkPolicy} disabled={walk.status === "running"} options={POLICY_OPTIONS} />
          <div>
            <p className="mb-2 text-xs text-muted-foreground">Requests</p>
            <ol className="flex flex-wrap gap-1.5" aria-label="Request sequence">
              {WALK_SEQUENCE.map((k, i) => {
                const step = walkSteps.find((s) => s.at === i && (s.phase === "hit" || s.phase === "insert" || s.phase === "miss"));
                const done = i < ws.at || (i === ws.at && ws.phase !== "start");
                const hit = step?.phase === "hit";
                return (
                  <li
                    key={i}
                    className={cn(
                      "grid h-9 w-9 place-items-center rounded-lg border font-mono text-sm font-semibold",
                      i === ws.at ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : "",
                      done ? (hit ? "border-viz-found bg-viz-found/20 text-foreground" : "border-viz-compare bg-viz-compare/15 text-foreground") : "border-ink/15 text-muted-foreground",
                    )}
                  >
                    {k}
                  </li>
                );
              })}
            </ol>
          </div>
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_14rem]">
            <div>
              <p className="mb-2 text-xs text-muted-foreground">
                Cache, next to be evicted on the left{walkPolicy === "lfu" ? " (number = times read)" : ""}
              </p>
              <div className="flex gap-2">
                {Array.from({ length: WALK_CAPACITY }, (_, i) => {
                  const slot = ws.slots[i];
                  const isNew = slot && ws.key === slot.key && (ws.phase === "insert" || ws.phase === "evict");
                  const isHit = slot && ws.key === slot.key && ws.phase === "hit";
                  const victim = ws.phase === "miss" && i === 0;
                  return (
                    <div
                      key={i}
                      className={cn(
                        "relative grid h-16 w-16 place-items-center rounded-xl border-2 font-mono text-xl font-bold transition-colors",
                        !slot ? "border-dashed border-ink/15 text-muted-foreground" : victim ? "border-viz-swap bg-viz-swap/15" : isHit ? "border-viz-found bg-viz-found/20" : isNew ? "border-viz-compare bg-viz-compare/15" : "border-viz-current bg-viz-current/10",
                      )}
                    >
                      {slot?.key ?? "·"}
                      {slot && walkPolicy === "lfu" && <span className="absolute bottom-0.5 right-1.5 text-[10px] font-normal text-muted-foreground">{slot.freq}</span>}
                    </div>
                  );
                })}
                {ws.evicted && (
                  <div className="grid h-16 place-items-center px-2 text-sm text-destructive-bright">
                    <span>
                      out: <span className="font-mono font-bold line-through">{ws.evicted}</span>
                    </span>
                  </div>
                )}
              </div>
            </div>
            <dl className="grid grid-cols-2 gap-2 self-start">
              <Stat label="Hits" value={ws.hits} tone={C.green} />
              <Stat label="Misses" value={ws.misses} tone={C.amber} />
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
            Same requests, three policies: {walkTotals.map((t) => `${POLICY_LABEL[t.p]} ${t.hits} hits`).join(", ")}. LFU remembers that A and B
            are popular, so the one-off keys can't push them out. Coding it: LRU is a hash map plus a doubly linked list, and it's a classic
            interview problem.{" "}
            <a href="/visualize/linkedListPattern" className="text-primary underline-offset-2 hover:underline">
              Open Linked List → LRU Cache
            </a>
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="sd-policy-title" className="space-y-4">
        <SectionTitle id="sd-policy-title" kicker="No policy wins everywhere" title="LRU vs LFU vs FIFO">
          <p>
            Hit rate for every cache size, on 20,000 requests over 1,000 keys. Change the workload: the best policy depends on how the traffic
            behaves, not just how big the cache is.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-3 p-4 sm:p-5">
          <Segmented label="Workload" value={workload} onChange={setWorkload} options={(Object.keys(WORKLOADS) as Workload[]).map((w) => ({ value: w, label: WORKLOADS[w].label }))} />
          <p className="text-xs text-muted-foreground">{WORKLOADS[workload].blurb}</p>
          <div className="mx-auto max-w-2xl">
            <Plot xDomain={[0, 300]} yDomain={[0, 1]} width={560} height={260} ticks={[0, 50, 100, 150, 200, 250, 300]} yTicks={[0, 0.25, 0.5, 0.75, 1]} label="Hit rate against cache size for LRU, LFU and FIFO">
              {(s) => (
                <>
                  {(Object.keys(curves) as Policy[]).map((p) => (
                    <g key={p}>
                      <path d={curves[p].map((c, i) => `${i ? "L" : "M"}${s.x(c.size).toFixed(1)},${s.y(c.hitRate).toFixed(1)}`).join(" ")} fill="none" stroke={POLICY_COLOR[p]} strokeWidth={2.4} />
                      {curves[p].map((c) => (
                        <circle key={c.size} cx={s.x(c.size)} cy={s.y(c.hitRate)} r={3} fill={POLICY_COLOR[p]} />
                      ))}
                    </g>
                  ))}
                </>
              )}
            </Plot>
          </div>
          <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            {(Object.keys(curves) as Policy[]).map((p) => (
              <span key={p} className="flex items-center gap-1.5">
                <span className="h-0.5 w-5" style={{ background: POLICY_COLOR[p] }} /> {POLICY_LABEL[p]}: {pct(at100(p))} at 100 keys
              </span>
            ))}
            <span>across: cache size in keys · up: hit rate</span>
          </div>
          <p className="text-sm text-foreground">
            {workload === "shift"
              ? `When favourites change, ${POLICY_LABEL[bestAt100]} wins: LFU's old counts keep yesterday's favourites in the cache long after they stop being read.`
              : workload === "scan"
                ? `With scans, ${POLICY_LABEL[bestAt100]} wins: a burst of one-off keys pushes hot keys out of an LRU or FIFO cache, but can't out-count them in LFU.`
                : `With steady favourites, ${POLICY_LABEL[bestAt100]} wins: counting uses keeps the truly popular keys. FIFO is worst at every size because it ignores reads.`}{" "}
            Redis offers both LRU and LFU (approximated by sampling); LRU is the usual default.
          </p>
          <p className="text-xs text-muted-foreground">Sizes tried: {CURVE_SIZES.join(", ")} keys.</p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="sd-writes-title" className="space-y-4">
        <SectionTitle id="sd-writes-title" kicker="The hard part" title="Writes and stale data">
          <p>
            Once the cache holds a copy, a write to the database leaves that copy out of date. Here {WRITE_RATE} requests a second read and write{" "}
            {WRITE_KEYS} keys for a minute. A read is stale if it returns an older value than the database holds.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <LabeledSlider id="sd-ttl" label="TTL (time to live)" shown={`${ttl} s`} value={ttl} min={1} max={60} step={1} onChange={setTtl} />
            <Segmented
              label="Share of requests that are writes"
              value={writeShare}
              onChange={setWriteShare}
              options={[
                { value: 0.02, label: "2%" },
                { value: 0.1, label: "10%" },
                { value: 0.25, label: "25%" },
              ]}
            />
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            {writes.map(({ s, r }) => (
              <div key={s} className="space-y-2 rounded-xl border border-ink/[0.08] bg-well/20 p-3">
                <p className="font-semibold text-foreground">{WRITE_STRATEGIES[s].label}</p>
                <p className="min-h-[3.5rem] text-xs text-muted-foreground">{WRITE_STRATEGIES[s].blurb}</p>
                <dl className="grid grid-cols-2 gap-2">
                  <Stat label="Hit rate" value={pct(r.hitRate)} tone={C.green} />
                  <Stat label="Stale reads" value={`${(r.staleRate * 100).toFixed(1)}%`} tone={r.staleRate > 0.05 ? C.redText : undefined} />
                  <Stat label="DB reads" value={r.dbReads.toLocaleString()} />
                  <Stat label="DB writes" value={r.dbWrites.toLocaleString()} />
                </dl>
              </div>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Delete-on-write still serves a few stale reads: a slow read fetches the old value, a write lands and deletes the key, then the read
            puts the old value back. The TTL limits how long that copy lives. A shorter TTL means fresher data and more database reads.
          </p>
        </Surface>
      </section>

      <CachingMath />

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="sd-wrong-title" className="space-y-4">
        <SectionTitle id="sd-wrong-title" kicker="In production" title="What goes wrong">
          <p>Interviewers often follow “add a cache” with “and what could go wrong?”. These are the usual answers.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[
            ["Cache stampede", "A hot key expires and thousands of requests miss at the same moment, all hitting the database. Let one request refill it while the rest wait, or refresh popular keys before they expire."],
            ["Stale data", "Users see old values. Pick how stale is acceptable per kind of data (a like count vs a bank balance), then choose TTLs and invalidation to match."],
            ["Cold start", "After a deploy or restart the cache is empty, and the database takes the full load, like the no-cache run above. Warm the cache first, or roll out gradually."],
            ["Missing keys", "Requests for keys that don't exist always miss and always reach the database. Cache “not found” for a short time, or check a Bloom filter first."],
            ["Hot keys", "One key (a celebrity's profile) gets so much traffic that a single cache server can't keep up. Copy it to several servers or keep it in each app's memory."],
            ["The cache goes down", "If the database can't survive without the cache, losing the cache takes everything down. Run it replicated, and plan what the database does without it."],
          ].map(([title, body]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </Surface>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="sd-interview-title" className="space-y-4">
        <SectionTitle id="sd-interview-title" kicker="Say it out loud" title="Adding a cache in an interview">
          <p>When the design needs faster reads, walk through these in order instead of just drawing a box labelled “Redis”.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground marker:text-primary">
            <li><span className="font-semibold">Why:</span> reads outnumber writes, and the same data is read again and again. Give the read/write ratio if you can.</li>
            <li><span className="font-semibold">What:</span> which data, keyed how (for example <code className="rounded bg-ink/[0.08] px-1">user:42:profile</code>), and roughly how much memory it needs.</li>
            <li><span className="font-semibold">Where:</span> a shared cache such as Redis between the app servers and the database; a CDN for static files.</li>
            <li><span className="font-semibold">How it's filled:</span> cache-aside on reads (miss → database → store).</li>
            <li><span className="font-semibold">How it stays fresh:</span> delete or update on write, plus a TTL as a safety net. Say how stale each kind of data may be.</li>
            <li><span className="font-semibold">When it's full:</span> LRU eviction, unless the access pattern argues otherwise.</li>
            <li><span className="font-semibold">The numbers:</span> expected hit rate, the latency it saves and the load it takes off the database (see the maths above).</li>
            <li><span className="font-semibold">The risks:</span> stampedes, hot keys and what happens if the cache is down.</li>
          </ol>
        </Surface>
      </section>

      <Resources id="sd-res-title" items={RESOURCES} />

      <div id="sd-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={cachingGuide} activeStageId={walk.current ? cachingGuideStepFor(walk.current) : null} />
      </div>
    </div>
  );
};

export default CachingVisualizer;
