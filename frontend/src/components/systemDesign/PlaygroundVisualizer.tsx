// System Design Playground v1: a guided builder. The learner picks a
// challenge (or the sandbox), changes a fixed pipeline's knobs (users → load
// balancer → app servers → cache → database), runs it through the shared
// request simulator on a few seeds, and gets pass/fail against the goals, a
// plain-language diagnosis of the bottleneck, charts over time, and hints.

import { CheckCircle2, Copy, Lightbulb, Loader2, Lock, Play, RotateCcw, XCircle } from "lucide-react";
import * as React from "react";
import { useNavigate } from "react-router-dom";

import { POLICY_LABEL, type Policy } from "../../lib/sysdesign/cache";
import { cancelRuns } from "../../lib/sysdesign/engine/background";
import type { LbPolicy } from "../../lib/sysdesign/engine/types";
import { CHALLENGE_SEEDS, CHALLENGES, challengeById, enforceLocks, lessonFor, type Challenge, type Knob } from "../../lib/sysdesign/playground/challenges";
import {
  DEFAULT_CONFIG,
  FAULT_FROM,
  FAULT_UNTIL,
  HEALTH_CHECK_MS,
  LIMITS,
  RUN_MS,
  serverCount,
  SPIKE_UNTIL,
  WARMUP_MS,
  type PlaygroundConfig,
} from "../../lib/sysdesign/playground/config";
import { PRICE_NOTE, usd } from "../../lib/sysdesign/cost";
import { checkGoals, configCost, diagnose, type RunSummary } from "../../lib/sysdesign/playground/evaluate";
import { decodeConfig, encodeConfig, runPlayground, type PlaygroundRun } from "../../lib/sysdesign/playground/run";
import { cn } from "../../lib/utils";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import { C } from "../ml/colors";
import { SectionTitle } from "../ml/mathBlocks";
import { Segmented, Stat } from "../ml/shared";
import { reviewPayload } from "../../lib/sysdesign/playground/review";
import { TutorReview } from "./playground/TutorReview";
import { TimeChart } from "./TimeChart";

const SANDBOX = "sandbox";
const SANDBOX_SEEDS = [1];

const LB_LABEL: Record<LbPolicy, string> = { roundRobin: "Round robin", random: "Random", leastOutstanding: "Least busy", powerOfTwo: "Best of two" };
const LB_OPTIONS = (Object.keys(LB_LABEL) as LbPolicy[]).map((p) => ({ value: p, label: LB_LABEL[p] }));
const CACHE_OPTIONS = (Object.keys(POLICY_LABEL) as Policy[]).map((p) => ({ value: p, label: POLICY_LABEL[p] }));
const ON_OFF = [
  { value: "off", label: "Off" },
  { value: "on", label: "On" },
] as const;

const msLabel = (x: number) => (x >= 1000 ? `${(x / 1000).toFixed(1)} s` : `${Math.round(x)} ms`);
const pct = (x: number, d = 1) => `${(x * 100).toFixed(d)}%`;
/** Round a chart's top up to 1, 2 or 5 × a power of ten, with 10% headroom. */
const niceTop = (v: number) => {
  const x = v * 1.1;
  const p = 10 ** Math.floor(Math.log10(x));
  return ([1, 2, 5, 10].find((m) => m * p >= x) ?? 10) * p;
};
const utilColor = (u: number) => (u >= 0.9 ? C.red : u >= 0.7 ? C.amber : C.green);

// ---------------------------------------------------------------------------
// Knobs

const Knob: React.FC<{
  id: string;
  label: string;
  shown: string;
  value: number;
  range: readonly [number, number, number];
  locked: boolean;
  onChange: (v: number) => void;
  disabled?: boolean;
}> = ({ id, label, shown, value, range, locked, onChange, disabled }) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        {label}
        {locked && <Lock className="h-3 w-3" aria-label="fixed in this challenge" />}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider id={id} value={[value]} min={range[0]} max={range[1]} step={range[2]} onValueChange={([v]) => onChange(v)} disabled={locked || disabled} aria-label={label} />
  </div>
);

const Group: React.FC<{ title: string; note?: string; children: React.ReactNode }> = ({ title, note, children }) => (
  <fieldset className="space-y-3 rounded-2xl border border-ink/[0.08] p-4">
    <legend className="px-1 text-sm font-semibold text-foreground">{title}</legend>
    {note && <p className="-mt-1 text-xs text-muted-foreground">{note}</p>}
    {children}
  </fieldset>
);

// ---------------------------------------------------------------------------
// The pipeline: one box per tier, coloured by how busy it was in the last run.

const TierBox: React.FC<{ title: string; detail: string; util?: number | null; extra?: string; off?: boolean; tone: string }> = ({ title, detail, util, extra, off, tone }) => (
  <div
    className={cn("min-w-0 flex-1 rounded-xl border-2 px-3 py-2.5", off ? "border-dashed opacity-60" : "")}
    style={{ borderColor: off ? C.grid : tone, background: off ? undefined : `color-mix(in srgb, ${tone} 10%, transparent)` }}
  >
    <p className="text-sm font-semibold text-foreground">{title}</p>
    <p className="text-xs text-muted-foreground">{detail}</p>
    {util != null && (
      <div className="mt-2 space-y-1">
        <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.08]" role="meter" aria-label={`${title} busy`} aria-valuenow={Math.round(util * 100)} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full" style={{ width: `${Math.min(100, util * 100)}%`, background: utilColor(util) }} />
        </div>
        <p className="font-mono text-[11px] tabular-nums" style={{ color: utilColor(util) }}>
          {Math.round(util * 100)}% busy
        </p>
      </div>
    )}
    {extra && <p className="mt-1 font-mono text-[11px] tabular-nums text-muted-foreground">{extra}</p>}
  </div>
);

const Arrow: React.FC = () => (
  <div aria-hidden className="flex shrink-0 items-center justify-center text-muted-foreground lg:px-0.5">
    <span className="lg:hidden">↓</span>
    <span className="hidden lg:inline">→</span>
  </div>
);

const Pipeline: React.FC<{ c: PlaygroundConfig; s: RunSummary | null }> = ({ c, s }) => {
  const t = s?.tiers;
  return (
    <div className="flex flex-col gap-1.5 lg:flex-row lg:items-center" aria-label="Your design">
      <TierBox title="Users" detail={`${c.users.rps.toLocaleString()} req/s · ${c.users.writePct}% writes`} tone={C.sky} extra={c.users.retries ? `${c.users.retries} ${c.users.retries === 1 ? "retry" : "retries"}` : undefined} />
      <Arrow />
      <TierBox title="Load balancer" detail={LB_LABEL[c.lb.policy]} tone={C.teal} />
      <Arrow />
      <TierBox title={c.app.servers === 1 ? "App server" : `${c.app.servers} app servers`} detail={`${c.app.workers} workers · ${c.app.ms} ms each`} util={t?.app?.util} tone={C.violet} extra={t?.app ? `up to ${Math.round(t.app.maxQueue).toLocaleString()} waiting` : undefined} />
      <Arrow />
      <TierBox
        title="Cache"
        detail={c.cache.enabled ? `${c.cache.size.toLocaleString()} keys · ${POLICY_LABEL[c.cache.policy]}` : "off"}
        off={!c.cache.enabled}
        tone={C.amber}
        extra={s?.hitRate != null ? `${pct(s.hitRate, 0)} of reads hit` : undefined}
      />
      <Arrow />
      <TierBox
        title={c.db.replicas ? `Database + ${c.db.replicas} ${c.db.replicas === 1 ? "replica" : "replicas"}` : "Database"}
        detail={`${c.db.workers} at a time · ${c.db.ms} ms each`}
        util={t?.db?.util}
        tone={C.red}
        extra={t?.db ? `up to ${Math.round(t.db.maxQueue).toLocaleString()} waiting` : undefined}
      />
    </div>
  );
};

// ---------------------------------------------------------------------------
// Results

const Charts: React.FC<{ run: PlaygroundRun; c: PlaygroundConfig }> = ({ run, c }) => {
  const tl = run.timeline;
  const n = tl.t.length;
  const rpsTop = niceTop(Math.max(10, ...tl.ok.map((v, i) => v + tl.failed[i])));
  const qTop = niceTop(Math.max(10, ...tl.appQueue, ...tl.dbQueue));
  const ticks = (top: number) => [0, top / 2, top].map((v) => ({ v, label: Math.round(v).toLocaleString() }));
  // No p99 for a second where nothing succeeded: leave a gap rather than draw it as fast.
  const p99 = tl.p99.map((v, i) => (tl.ok[i] > 0 && v > 0 ? Math.max(1, v) : NaN));
  const noSuccess = p99.some((v) => Number.isNaN(v));
  const faultNote = [
    c.faults.crashApp && `app server 1 is down from ${FAULT_FROM / 1000} to ${FAULT_UNTIL / 1000} s`,
    c.faults.slowDb && `the database is slow from ${FAULT_FROM / 1000} to ${FAULT_UNTIL / 1000} s`,
    c.faults.spike && `traffic doubles from ${FAULT_FROM / 1000} to ${SPIKE_UNTIL / 1000} s`,
  ].filter(Boolean);
  return (
    <div className="space-y-2">
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Requests a second</p>
          <TimeChart
            label="Succeeded and failed requests a second"
            series={[
              { name: "succeeded", values: tl.ok, color: C.green },
              { name: "failed", values: tl.failed, color: C.red },
            ]}
            upto={n - 1}
            step={1}
            yDomain={[0, rpsTop]}
            yTicks={ticks(rpsTop)}
          />
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Slowest 1% (p99, log scale)</p>
          <TimeChart
            label="p99 latency over time"
            series={[{ name: "p99", values: p99, color: C.red }]}
            upto={n - 1}
            step={1}
            yDomain={[0, 4]}
            yTicks={[1, 10, 100, 1000, 10000].map((v) => ({ v, label: msLabel(v) }))}
            transform={Math.log10}
            reference={{ v: c.users.timeoutMs, label: "users give up", color: C.muted }}
          />
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Requests waiting</p>
          <TimeChart
            label="Requests waiting at the app servers and the database"
            series={[
              { name: "app servers", values: tl.appQueue, color: C.violet },
              { name: "database", values: tl.dbQueue, color: C.amber },
            ]}
            upto={n - 1}
            step={1}
            yDomain={[0, qTop]}
            yTicks={ticks(qTop)}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        One of the runs, second by second. The first {WARMUP_MS / 1000} s are a warm-up and don't count towards the totals.
        {noSuccess ? " Gaps in the p99 line are seconds where no request succeeded." : ""}{faultNote.length ? ` Here ${faultNote.join(", and ")}.` : ""}
      </p>
    </div>
  );
};

const Results: React.FC<{ run: PlaygroundRun; c: PlaygroundConfig; challenge?: Challenge; stale: boolean }> = ({ run, c, challenge, stale }) => {
  const s = run.summary;
  const verdict = challenge ? checkGoals(s, c, challenge.goals) : null;
  const notes = diagnose(s, c);
  return (
    <div className={cn("space-y-4 transition-opacity", stale && "opacity-60")} aria-live="polite">
      {stale && <p className="text-sm font-medium text-muted-foreground">You changed the design since this run. Press Run again to test it.</p>}
      {verdict && (
        <div
          className="space-y-3 rounded-2xl border-2 p-4"
          style={{ borderColor: verdict.passed ? C.green : C.red, background: `color-mix(in srgb, ${verdict.passed ? C.green : C.red} 8%, transparent)` }}
        >
          <p className="flex items-center gap-2 text-base font-semibold text-foreground">
            {verdict.passed ? <CheckCircle2 className="h-5 w-5" style={{ color: C.green }} /> : <XCircle className="h-5 w-5" style={{ color: C.red }} />}
            {verdict.passed ? "Challenge passed" : "Not yet"}
          </p>
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {verdict.checks.map((k) => (
              <li key={k.label} className="rounded-xl border border-ink/[0.06] bg-well/20 px-3 py-2 text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  {k.ok ? <CheckCircle2 className="h-3.5 w-3.5" style={{ color: C.green }} /> : <XCircle className="h-3.5 w-3.5" style={{ color: C.red }} />}
                  {k.label}
                </span>
                <span className="font-mono tabular-nums text-foreground">{k.actual}</span> <span className="text-xs text-muted-foreground">({k.target})</span>
              </li>
            ))}
          </ul>
          {verdict.passed && challenge && <p className="text-sm leading-relaxed text-foreground">{lessonFor(challenge, c.app.servers)}</p>}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        <Stat label="Median (p50)" value={s.p50 > 0 ? msLabel(s.p50) : "–"} />
        <Stat label="Slowest 1% (p99)" value={s.p99 > 0 ? msLabel(s.p99) : "–"} tone={s.p99 > 0 && s.p99 < 200 ? undefined : C.redText} />
        <Stat label="Failed" value={pct(s.errorRate)} tone={s.errorRate > 0.01 ? C.redText : undefined} />
        <Stat label="Served a second" value={Math.round(s.goodputRps).toLocaleString()} />
        <Stat label="Machines" value={serverCount(c)} />
        <Stat label="A month, before usage" value={usd(configCost(c))} />
        <Stat label="Cache hits" value={s.hitRate == null ? "no cache" : pct(s.hitRate, 0)} />
      </dl>

      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-foreground">What happened</p>
        <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>

      <Charts run={run} c={c} />

      {run.runs.length > 1 && (
        <p className="text-xs text-muted-foreground">
          Traffic is random, so each run differs a little. p99 in the {run.runs.length} runs: {run.runs.map((r) => (r.p99 > 0 ? msLabel(r.p99) : "–")).join(", ")}. Pass or fail uses the middle one.
        </p>
      )}
    </div>
  );
};

// ---------------------------------------------------------------------------

function readHash(): { config: PlaygroundConfig; mode: string } | null {
  if (typeof window === "undefined") return null;
  const m = window.location.hash.match(/^#d=([A-Za-z0-9_-]+)$/);
  const d = m && decodeConfig(m[1]);
  if (!d) return null;
  const ch = d.challenge ? challengeById(d.challenge) : undefined;
  return { config: enforceLocks(d.config, ch), mode: ch ? ch.id : SANDBOX };
}

const GuidedPlayground: React.FC<{ active: boolean }> = ({ active }) => {
  const initial = React.useMemo(readHash, []);
  const [mode, setMode] = React.useState<string>(initial?.mode ?? CHALLENGES[0].id);
  const challenge = challengeById(mode);
  const [config, setConfigRaw] = React.useState<PlaygroundConfig>(initial?.config ?? CHALLENGES[0].start);
  const [result, setResult] = React.useState<{ id: number; run: PlaygroundRun; config: PlaygroundConfig; mode: string } | null>(null);
  const [running, setRunning] = React.useState<{ done: number; of: number } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [hints, setHints] = React.useState(0);
  const [copied, setCopied] = React.useState(false);
  const [passed, setPassed] = React.useState<Set<string>>(() => new Set());
  const token = React.useRef(0);

  const locked = (k: Knob) => !!challenge?.locked.includes(k);
  const setConfig = (f: (c: PlaygroundConfig) => PlaygroundConfig) => setConfigRaw((c) => enforceLocks(f(c), challenge));

  const choose = (id: string) => {
    token.current++;
    cancelRuns();
    setRunning(null);
    setMode(id);
    setConfigRaw(challengeById(id)?.start ?? DEFAULT_CONFIG);
    setResult(null);
    setError(null);
    setHints(0);
  };

  // The directory links straight to a challenge or the sandbox with
  // ?challenge=<id> (or =sandbox). Read after mount, not during render, so the
  // prerendered page hydrates unchanged; a share link (#d=…) wins over it.
  React.useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get("challenge");
    if (id === null) return;
    if (!initial && (id === SANDBOX || challengeById(id))) choose(id);
    url.searchParams.delete("challenge");
    window.history.replaceState(window.history.state, "", url.toString());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const run = async () => {
    const my = ++token.current;
    cancelRuns();
    const seeds = challenge ? CHALLENGE_SEEDS : SANDBOX_SEEDS;
    setRunning({ done: 0, of: seeds.length });
    setError(null);
    try {
      const r = await runPlayground(config, seeds, undefined, (done) => my === token.current && setRunning({ done, of: seeds.length }));
      if (my !== token.current) return;
      setResult({ id: my, run: r, config, mode });
      if (challenge && checkGoals(r.summary, config, challenge.goals).passed) setPassed((p) => new Set(p).add(challenge.id));
    } catch (e) {
      if (my === token.current) setError(e instanceof Error ? e.message : "The simulation failed.");
    } finally {
      if (my === token.current) setRunning(null);
    }
  };

  // Stop a run on leaving the guided builder: both builders share one simulator worker.
  React.useEffect(() => {
    if (!active) return;
    return () => {
      token.current++;
      cancelRuns();
      setRunning(null);
    };
  }, [active]);

  const share = async () => {
    const url = `${window.location.origin}${window.location.pathname}#d=${encodeConfig(config, challenge?.id)}`;
    window.history.replaceState(null, "", url);
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const shown = result && result.mode === mode ? result : null;
  const stale = !!shown && JSON.stringify(shown.config) !== JSON.stringify(config);
  const machines = serverCount(config);
  const cost = configCost(config);
  const overCost = challenge?.goals.maxMonthly !== undefined && cost > challenge.goals.maxMonthly;
  const overBudget = challenge?.goals.maxServers !== undefined && machines > challenge.goals.maxServers;

  return (
    <div className="space-y-10">
      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="pg-pick-title" className="space-y-4">
        <SectionTitle id="pg-pick-title" kicker="Pick a problem" title="Challenges">
          <p>
            Each challenge starts with a design that fails. Change the design, press Run, and the simulator sends {RUN_MS / 1000} seconds of traffic through it. Pass all the goals without going over the machine and cost limits.
          </p>
        </SectionTitle>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...CHALLENGES.map((ch, i) => ({ id: ch.id, title: `${i + 1}. ${ch.title}`, sub: ch.brief })), { id: SANDBOX, title: "Free sandbox", sub: "No goals and nothing locked: try any design, up to 5,000 requests a second." }].map((o) => (
            <button
              key={o.id}
              type="button"
              aria-pressed={mode === o.id}
              onClick={() => choose(o.id)}
              className={cn(
                "glass-hover rounded-2xl border p-3 text-left transition-colors",
                mode === o.id ? "border-primary bg-primary/[0.08]" : "border-ink/[0.08]",
              )}
            >
              <span className="flex items-center justify-between gap-2 text-sm font-semibold text-foreground">
                {o.title}
                {passed.has(o.id) && <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: C.green }} aria-label="passed" />}
              </span>
              <span className="mt-1 line-clamp-2 block text-xs text-muted-foreground">{o.sub}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="pg-build-title" className="space-y-4">
        <SectionTitle id="pg-build-title" kicker={challenge ? "The challenge" : "Sandbox"} title={challenge ? challenge.title : "Build anything"}>
          <p>{challenge ? challenge.brief : "Every knob is yours. Turn on the faults to see how your design copes."}</p>
        </SectionTitle>

        {challenge && (
          <div className="flex flex-wrap gap-2 text-sm">
            <span className="text-muted-foreground">Goals:</span>
            {challenge.goals.p99Ms !== undefined && <span className="glass-pill px-3 py-1">p99 under {msLabel(challenge.goals.p99Ms)}</span>}
            {challenge.goals.maxErrorRate !== undefined && <span className="glass-pill px-3 py-1">at most {pct(challenge.goals.maxErrorRate, challenge.goals.maxErrorRate < 0.01 ? 1 : 0)} failed</span>}
            {challenge.goals.maxServers !== undefined && (
              <span className="glass-pill px-3 py-1" style={overBudget ? { color: C.redText } : undefined}>
                at most {challenge.goals.maxServers} machines (now {machines})
              </span>
            )}
            {challenge.goals.maxMonthly !== undefined && (
              <span className="glass-pill px-3 py-1" style={overCost ? { color: C.redText } : undefined}>
                at most {usd(challenge.goals.maxMonthly)} a month before usage (now {usd(cost)})
              </span>
            )}
          </div>
        )}

        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <Pipeline c={config} s={shown && !stale ? shown.run.summary : null} />
          <p className="text-xs text-muted-foreground">
            Machines count app servers, the cache, the database and each replica. The load balancer isn't counted. The whole design costs about {usd(cost)} a month before usage. {PRICE_NOTE} {shown && !stale ? "Colours show how busy each tier was in the last run." : ""}
          </p>
        </Surface>

        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          <Group title="Users" note={challenge ? "The traffic is part of the problem, so most of it is fixed." : undefined}>
            <Knob id="pg-rps" label="Requests a second" shown={config.users.rps.toLocaleString()} value={config.users.rps} range={LIMITS.rps} locked={locked("rps")} onChange={(v) => setConfig((c) => ({ ...c, users: { ...c.users, rps: v } }))} />
            <Knob id="pg-writes" label="Writes" shown={`${config.users.writePct}%`} value={config.users.writePct} range={LIMITS.writePct} locked={locked("writePct")} onChange={(v) => setConfig((c) => ({ ...c, users: { ...c.users, writePct: v } }))} />
            <Knob id="pg-timeout" label="Give up after" shown={msLabel(config.users.timeoutMs)} value={config.users.timeoutMs} range={LIMITS.timeoutMs} locked={locked("timeoutMs")} onChange={(v) => setConfig((c) => ({ ...c, users: { ...c.users, timeoutMs: v } }))} />
            <Knob id="pg-retries" label="Retries after a failure" shown={String(config.users.retries)} value={config.users.retries} range={LIMITS.retries} locked={locked("retries")} onChange={(v) => setConfig((c) => ({ ...c, users: { ...c.users, retries: v } }))} />
          </Group>

          <Group title="Load balancer and app servers">
            <Segmented label="Policy" value={config.lb.policy} options={LB_OPTIONS} disabled={locked("policy")} onChange={(v) => setConfig((c) => ({ ...c, lb: { policy: v } }))} />
            <Knob id="pg-servers" label="App servers" shown={String(config.app.servers)} value={config.app.servers} range={LIMITS.servers} locked={locked("servers")} onChange={(v) => setConfig((c) => ({ ...c, app: { ...c.app, servers: v } }))} />
            <Knob id="pg-workers" label="Workers per server" shown={String(config.app.workers)} value={config.app.workers} range={LIMITS.workers} locked={locked("workers")} onChange={(v) => setConfig((c) => ({ ...c, app: { ...c.app, workers: v } }))} />
            <Knob id="pg-appms" label="Own work per request" shown={`${config.app.ms} ms`} value={config.app.ms} range={LIMITS.appMs} locked={locked("appMs")} onChange={(v) => setConfig((c) => ({ ...c, app: { ...c.app, ms: v } }))} />
            <p className="text-xs text-muted-foreground">
              One server handles about {Math.round((config.app.workers * 1000) / config.app.ms).toLocaleString()} requests a second before it waits on anything. Health checks notice a dead server after {HEALTH_CHECK_MS / 1000} s.
            </p>
          </Group>

          <Group title="Cache" note="Reads check the cache first; a miss goes to the database and fills the cache. Users read 10,000 keys, a few far more than the rest.">
            <Segmented
              label="Cache"
              value={config.cache.enabled ? "on" : "off"}
              options={[...ON_OFF]}
              disabled={locked("cache")}
              onChange={(v) => setConfig((c) => ({ ...c, cache: { ...c.cache, enabled: v === "on" } }))}
            />
            <Knob id="pg-cachesize" label="Keys it holds" shown={config.cache.size.toLocaleString()} value={config.cache.size} range={LIMITS.cacheSize} locked={locked("cache")} disabled={!config.cache.enabled} onChange={(v) => setConfig((c) => ({ ...c, cache: { ...c.cache, size: v } }))} />
            <Segmented label="Evicts" value={config.cache.policy} options={CACHE_OPTIONS} disabled={locked("cache") || !config.cache.enabled} onChange={(v) => setConfig((c) => ({ ...c, cache: { ...c.cache, policy: v } }))} />
          </Group>

          <Group title="Database" note="Writes always go to the primary. Reads are shared between the primary and its replicas.">
            <Knob id="pg-dbworkers" label="Queries at once" shown={String(config.db.workers)} value={config.db.workers} range={LIMITS.dbWorkers} locked={locked("dbWorkers")} onChange={(v) => setConfig((c) => ({ ...c, db: { ...c.db, workers: v } }))} />
            <Knob id="pg-dbms" label="Time per query" shown={`${config.db.ms} ms`} value={config.db.ms} range={LIMITS.dbMs} locked={locked("dbMs")} onChange={(v) => setConfig((c) => ({ ...c, db: { ...c.db, ms: v } }))} />
            <Knob id="pg-replicas" label="Read replicas" shown={String(config.db.replicas)} value={config.db.replicas} range={LIMITS.replicas} locked={locked("replicas")} onChange={(v) => setConfig((c) => ({ ...c, db: { ...c.db, replicas: v } }))} />
          </Group>

          <Group title="What goes wrong" note={challenge ? "Set by the challenge." : "Each fault hits partway through the run."}>
            {(
              [
                ["crashApp", `App server 1 crashes from ${FAULT_FROM / 1000} to ${FAULT_UNTIL / 1000} s`],
                ["slowDb", `Database 3× slower from ${FAULT_FROM / 1000} to ${FAULT_UNTIL / 1000} s`],
                ["spike", `Traffic doubles from ${FAULT_FROM / 1000} to ${SPIKE_UNTIL / 1000} s`],
              ] as const
            ).map(([k, label]) => (
              <Segmented
                key={k}
                label={label}
                value={config.faults[k] ? "on" : "off"}
                options={[...ON_OFF]}
                disabled={locked("faults")}
                onChange={(v) => setConfig((c) => ({ ...c, faults: { ...c.faults, [k]: v === "on" } }))}
              />
            ))}
          </Group>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={run}
            disabled={!!running}
            className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-5 text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-60"
          >
            {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            {running ? (running.of > 1 ? `Running ${Math.min(running.done + 1, running.of)} of ${running.of}…` : "Running…") : "Run"}
          </button>
          <button type="button" onClick={() => choose(mode)} className="glass-pill glass-hover inline-flex min-h-10 items-center gap-2 px-4 text-sm text-foreground">
            <RotateCcw className="h-4 w-4" /> Start over
          </button>
          <button type="button" onClick={share} className="glass-pill glass-hover inline-flex min-h-10 items-center gap-2 px-4 text-sm text-foreground">
            <Copy className="h-4 w-4" /> {copied ? "Link copied" : "Copy link to this design"}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-sm" style={{ color: C.redText }}>
            {error}
          </p>
        )}

        {shown && (
          <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
            <Results run={shown.run} c={shown.config} challenge={challenge} stale={stale} />
          </Surface>
        )}

        {shown && <TutorReview key={shown.id} payload={(q) => reviewPayload(shown.config, shown.run.summary, challenge, hints, q)} stale={stale} />}

        {challenge && (
          <div className="space-y-2">
            {challenge.hints.slice(0, hints).map((h, i) => (
              <p key={h} className="flex gap-2 rounded-xl border border-ink/[0.08] px-3 py-2 text-sm text-foreground">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" style={{ color: C.amber }} />
                <span>
                  <span className="font-medium">Hint {i + 1}.</span> {h}
                </span>
              </p>
            ))}
            <div className="flex flex-wrap gap-2">
              {hints < challenge.hints.length && (
                <button type="button" onClick={() => setHints((h) => h + 1)} className="glass-pill glass-hover inline-flex min-h-9 items-center gap-2 px-4 text-sm text-foreground">
                  <Lightbulb className="h-4 w-4" /> {hints ? "Another hint" : "Show a hint"} ({hints + 1} of {challenge.hints.length})
                </button>
              )}
              {hints >= challenge.hints.length && (
                <button type="button" onClick={() => setConfigRaw(challenge.solution)} className="glass-pill glass-hover inline-flex min-h-9 items-center gap-2 px-4 text-sm text-foreground">
                  Load a design that passes
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="pg-how-title" className="space-y-4">
        <SectionTitle id="pg-how-title" kicker="Under the hood" title="How the simulator works">
          <p>The same request-level simulator as the Caching and Load Balancing pages, checked against queueing theory in its tests. What it models, and what it leaves out:</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          <Surface variant="card" radius="2xl" className="space-y-2 p-4 text-sm leading-relaxed text-muted-foreground">
            <p className="font-semibold text-foreground">Modelled</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Every request on its own: random arrivals, random work times around the average you set, and a queue at each machine.</li>
              <li>An app server keeps its worker busy while it waits for the cache and database, the way most web servers work.</li>
              <li>Users give up at the timeout. The server doesn't know, so it keeps working on the abandoned request.</li>
              <li>Retries wait a little (with random jitter) and may land on a different server.</li>
              <li>Health checks take {HEALTH_CHECK_MS / 1000} s to notice a crash. Until then, requests sent there fail at once.</li>
              <li>The cache really stores keys (LRU, LFU or FIFO), and popular keys are requested far more often than the rest.</li>
            </ul>
          </Surface>
          <Surface variant="card" radius="2xl" className="space-y-2 p-4 text-sm leading-relaxed text-muted-foreground">
            <p className="font-semibold text-foreground">Left out (for now)</p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Network bandwidth, CPU versus disk, and memory limits: each machine is just a number of workers and a time per request.</li>
              <li>Replication lag and stale reads: replicas are always up to date here.</li>
              <li>Writes don't update or invalidate the cache.</li>
              <li>Circuit breakers. Auto-scaling, serverless functions, rate limiting and queues are only on the canvas.</li>
            </ul>
            <p>Numbers like 20 ms per request are typical, not measured from a real system. Use the results to compare designs, not to promise a real p99.</p>
          </Surface>
        </div>
      </section>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Two ways to build: the guided builder above, or the free canvas (beta),
// which is loaded only when chosen so React Flow stays out of this page's
// first download. ?mode=canvas, or a canvas share link (#c=…), opens it. Once
// opened, a builder stays mounted and is only hidden, so switching back and
// forth keeps the design, its results and undo history.

const PlaygroundCanvas = React.lazy(() => import("./playground/canvas/PlaygroundCanvas"));

type BuildMode = "guided" | "canvas";
const BUILD_MODES: { value: BuildMode; label: string }[] = [
  { value: "guided", label: "Guided builder" },
  { value: "canvas", label: "Canvas (beta)" },
];

function readBuildMode(): BuildMode {
  if (typeof window === "undefined") return "guided";
  return new URLSearchParams(window.location.search).get("mode") === "canvas" || window.location.hash.startsWith("#c=") ? "canvas" : "guided";
}

const PlaygroundVisualizer: React.FC = () => {
  const navigate = useNavigate();
  const [build, setBuild] = React.useState<BuildMode>(readBuildMode);
  const [opened, setOpened] = React.useState<Record<BuildMode, boolean>>({ guided: build === "guided", canvas: build === "canvas" });
  const choose = (m: BuildMode) => {
    setBuild(m);
    setOpened((o) => ({ ...o, [m]: true }));
    // Through the router, so Back and the login links still know this address.
    const params = new URLSearchParams(window.location.search);
    if (m === "canvas") params.set("mode", "canvas");
    else params.delete("mode");
    navigate({ search: params.toString() }, { replace: true, state: { keepScroll: true } });
  };
  return (
    <div className="space-y-6">
      <Segmented label="How to build" value={build} options={BUILD_MODES} onChange={choose} />
      {opened.guided && (
        <div hidden={build !== "guided"}>
          <GuidedPlayground active={build === "guided"} />
        </div>
      )}
      {opened.canvas && (
        <React.Suspense fallback={<p className="p-8 text-center text-sm text-muted-foreground">Loading the canvas…</p>}>
          <PlaygroundCanvas active={build === "canvas"} onGuided={() => choose("guided")} />
        </React.Suspense>
      )}
    </div>
  );
};

export default PlaygroundVisualizer;
