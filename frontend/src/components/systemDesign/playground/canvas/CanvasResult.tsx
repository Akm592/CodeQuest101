// What a canvas run found: in a challenge, pass or fail goal by goal; then
// the headline numbers, the plain-words diagnosis, and the run second by
// second. Laid out like the guided builder's results, so both read the same.

import { CheckCircle2, XCircle } from "lucide-react";
import * as React from "react";

import { canvasLesson, checkCanvasGoals, diagnoseCanvas } from "../../../../lib/sysdesign/canvas/challenge";
import { hasFiles, hasLlm, machineCount, type CanvasDesign } from "../../../../lib/sysdesign/canvas/model";
import { llmRate } from "../../../../lib/sysdesign/engine/types";
import { designCost, usd } from "../../../../lib/sysdesign/cost";
import type { CanvasRun } from "../../../../lib/sysdesign/canvas/run";
import type { AnyChallenge } from "../../../../lib/sysdesign/canvas/canvasChallenges";
import { FAULT_FROM, FAULT_UNTIL, SLOW_DB_FACTOR, WARMUP_MS } from "../../../../lib/sysdesign/playground/config";
import { cn } from "../../../../lib/utils";
import { C, CLUSTER } from "../../../ml/colors";
import { Stat } from "../../../ml/shared";
import { TimeChart } from "../../TimeChart";
import { msLabel, pct } from "./labels";

const niceTop = (v: number) => {
  const x = v * 1.1;
  const p = 10 ** Math.floor(Math.log10(x));
  return ([1, 2, 5, 10].find((m) => m * p >= x) ?? 10) * p;
};

/** The run second by second. `notes` replaces the line on what happened (faults, traffic changes), for pages that set those up themselves. */
export const CanvasCharts: React.FC<{ cd: CanvasDesign; run: Pick<CanvasRun, "runs">; notes?: string[] }> = ({ cd, run, notes: given }) => {
  const tl = run.runs[0].series;
  const n = tl.t.length;
  const top = niceTop(Math.max(10, ...tl.ok.map((v, i) => v + tl.failed[i] + tl.throttled[i])));
  const ticks = [0, top / 2, top].map((v) => ({ v, label: Math.round(v).toLocaleString() }));
  // No p99 for a second where nothing succeeded: leave a gap rather than draw it as fast.
  const p99 = tl.p99.map((v, i) => (tl.ok[i] > 0 && v > 0 ? Math.max(1, v) : NaN));
  const users = cd.design.nodes.find((x) => x.kind === "client");
  const timeout = users?.kind === "client" ? users.call.timeoutMs : undefined;
  const throttled = tl.throttled.some(Boolean);
  const groups = cd.design.nodes.filter((x) => run.runs[0].blocks[x.id]?.servers);
  const mostServers = Math.max(1, ...groups.map((g) => run.runs[0].blocks[g.id].servers!.max));
  const name = (id: string) => cd.design.nodes.find((x) => x.id === id)?.label || id;
  const llms = cd.design.nodes.filter((x) => x.kind === "llm" && run.runs[0].blocks[x.id]?.llm);
  const callsOf = (id: string) => run.runs[0].blocks[id].llm!.series;
  // Only calls with nowhere else to go were refused for good.
  const refused = tl.t.map((_, i) => llms.reduce((a, x) => a + (x.kind === "llm" && !x.call.to ? callsOf(x.id).refused[i] : 0), 0));
  const mostCalls = niceTop(Math.max(5, ...refused, ...llms.flatMap((x) => callsOf(x.id).served)));
  const main = llms[0]?.kind === "llm" ? llmRate(llms[0]) : 0;
  const partial = tl.partial;
  const whole = partial ? tl.ok.map((v, i) => v - partial[i]) : tl.ok;
  const slow = Math.max(0, ...tl.p99) > 10_000;
  const notes = given ?? [
    ...Object.entries(cd.faults).map(([id, f]) => (f === "crash" ? `${name(id)} is down from ${FAULT_FROM / 1000} to ${FAULT_UNTIL / 1000} s` : `${name(id)} is ${SLOW_DB_FACTOR}× slower from ${FAULT_FROM / 1000} to ${FAULT_UNTIL / 1000} s`)),
    ...[...new Set(cd.design.nodes.flatMap((x) => (x.kind === "client" && x.steps?.length ? [`traffic changes at ${x.steps.map((s) => `${s.atMs / 1000} s`).join(" and ")}`] : [])))],
  ];
  return (
    <div className="space-y-2">
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Requests a second</p>
          <TimeChart
            label={throttled ? "Succeeded, failed and throttled requests a second" : "Succeeded and failed requests a second"}
            series={[
              { name: partial ? "answered in full" : "succeeded", values: whole, color: C.green },
              ...(partial ? [{ name: "a part left out", values: partial, color: C.sky }] : []),
              { name: "failed", values: tl.failed, color: C.red },
              ...(throttled ? [{ name: "throttled", values: tl.throttled, color: C.amber }] : []),
            ]}
            upto={n - 1}
            step={1}
            yDomain={[0, top]}
            yTicks={ticks}
          />
          {partial && (
            <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              {[["answered in full", C.green], ["a part left out", C.sky], ["failed", C.red]].map(([label, color]) => (
                <span key={label} className="inline-flex items-center gap-1">
                  <span aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: color }} /> {label}
                </span>
              ))}
            </p>
          )}
        </div>
        <div>
          <p className="mb-1 text-xs font-medium text-muted-foreground">Slowest 1% (p99, log scale)</p>
          <TimeChart
            label="p99 latency over time"
            series={[{ name: "p99", values: p99, color: C.red }]}
            upto={n - 1}
            step={1}
            yDomain={[0, slow ? 5 : 4]}
            yTicks={[1, 10, 100, 1000, 10000, ...(slow ? [100000] : [])].map((v) => ({ v, label: msLabel(v) }))}
            transform={Math.log10}
            reference={timeout !== undefined ? { v: timeout, label: "users give up", color: C.muted } : undefined}
          />
        </div>
        {llms.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">LLM calls a second</p>
            <TimeChart
              label="LLM calls a second over time"
              series={[...llms.map((x, i) => ({ name: name(x.id), values: callsOf(x.id).served, color: [C.teal, C.sky, C.violet][i % 3] })), ...(refused.some(Boolean) ? [{ name: "refused", values: refused, color: C.red }] : [])]}
              upto={n - 1}
              step={1}
              yDomain={[0, mostCalls]}
              yTicks={[0, mostCalls / 2, mostCalls].map((v) => ({ v, label: String(v) }))}
              reference={main <= mostCalls ? { v: main, label: `${name(llms[0].id)}'s limit`, color: C.muted } : undefined}
            />
            <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
              {[...llms.map((x, i) => [name(x.id), [C.teal, C.sky, C.violet][i % 3]]), ...(refused.some(Boolean) ? [["refused", C.red]] : [])].map(([label, color]) => (
                <span key={label} className="inline-flex items-center gap-1">
                  <span aria-hidden="true" className="h-2 w-2 rounded-sm" style={{ background: color }} /> {label}
                </span>
              ))}
            </p>
          </div>
        )}
        {groups.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-medium text-muted-foreground">Servers running</p>
            <TimeChart
              label="Servers running over time"
              series={groups.map((g, i) => ({ name: name(g.id), values: run.runs[0].blocks[g.id].servers!.series, color: CLUSTER[(i + 1) % CLUSTER.length] }))}
              upto={n - 1}
              step={1}
              yDomain={[0, mostServers + 1]}
              yTicks={[...new Set([0, Math.round(mostServers / 2), mostServers])].map((v) => ({ v, label: String(v) }))}
            />
          </div>
        )}
      </div>
      {groups.length > 0 && <p className="text-xs text-muted-foreground">Scaling is sped up to fit a 30-second run. In real life, new servers take minutes.</p>}
      <p className="text-xs text-muted-foreground">
        One of the runs, second by second. The first {WARMUP_MS / 1000} s are a warm-up and don't count towards the totals.
        {p99.some((v) => Number.isNaN(v)) ? " Gaps in the p99 line are seconds where no request succeeded." : ""}
        {llms.length > 0 ? " An LLM's answers take many seconds, so some of the last requests finish after the charts end. They still count." : ""}
        {notes.length ? ` Here ${notes.join(", and ")}.` : ""}
      </p>
    </div>
  );
};

export const CanvasResult: React.FC<{
  cd: CanvasDesign;
  run: CanvasRun;
  challenge?: AnyChallenge;
  stale: boolean;
}> = ({ cd, run, challenge, stale }) => {
  const s = run.summary;
  const verdict = challenge ? checkCanvasGoals(s, cd, challenge.goals) : null;
  const notes = diagnoseCanvas(cd, s);
  const limited = cd.design.nodes.some((n) => n.kind === "rateLimiter");
  const groups = cd.design.nodes.flatMap((n) => s.blocks[n.id]?.servers ?? []);
  const cost = designCost(cd.design, cd.roles, s.blocks);
  return (
    <div className={cn("space-y-4 transition-opacity", stale && "opacity-60")} aria-live="polite">
      {stale && <p className="text-sm font-medium text-muted-foreground">You changed the design since this run. Press Run again to test it.</p>}
      {verdict && challenge && (
        <div
          className="space-y-3 rounded-2xl border-2 p-4"
          style={{ borderColor: verdict.passed ? C.green : C.red, background: `color-mix(in srgb, ${verdict.passed ? C.green : C.red} 8%, transparent)` }}
        >
          <p className="flex items-center gap-2 text-base font-semibold text-foreground">
            {verdict.passed ? <CheckCircle2 className="h-5 w-5" style={{ color: C.green }} /> : <XCircle className="h-5 w-5" style={{ color: C.red }} />}
            {verdict.passed ? "Challenge passed" : "Not yet"}
            <span className="text-sm font-normal text-muted-foreground">
              {verdict.checks.filter((k) => k.ok).length} of {verdict.checks.length} goals met
            </span>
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
          {verdict.passed && <p className="text-sm leading-relaxed text-foreground">{canvasLesson(cd, challenge)}</p>}
        </div>
      )}

      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Requests sent" value={s.sent.toLocaleString()} />
        <Stat label="Failed" value={pct(s.errorRate)} tone={s.errorRate > 0.01 ? C.redText : undefined} />
        {s.partialRate > 0 && <Stat label="A part left out" value={pct(s.partialRate)} />}
        {limited && <Stat label="Throttled on purpose" value={pct(s.throttledRate)} />}
        {groups.length > 0 && <Stat label="Servers on average" value={groups.reduce((a, g) => a + g.series.reduce((x, y) => x + y, 0) / g.series.length, 0).toFixed(1)} />}
        <Stat label="Typical (p50)" value={s.p50 > 0 ? msLabel(s.p50) : "–"} />
        {hasLlm(cd.design) && <Stat label="Average full answer" value={s.mean > 0 ? msLabel(s.mean) : "–"} />}
        <Stat label="Slowest 1% (p99)" value={s.p99 > 0 ? msLabel(s.p99) : "–"} />
        <Stat label="Answered a second" value={Math.round(s.goodputRps).toLocaleString()} />
        <Stat label="Machines" value={machineCount(cd.design)} />
        <Stat label="A month, with usage" value={usd(cost.total)} />
        {hasLlm(cd.design) ? (
          <Stat label="Per 1,000 chats" value={cost.perMillion === null ? "–" : usd(cost.perMillion / 1000)} />
        ) : (
          <Stat label="Per million requests" value={cost.perMillion === null ? "–" : usd(cost.perMillion)} />
        )}
      </dl>

      {hasFiles(cd.design) && Object.keys(s.clients).length > 1 && (
        <ul className="grid gap-2 sm:grid-cols-2" aria-label="Each group of users">
          {Object.entries(s.clients).map(([id, c]) => (
            <li key={id} className="rounded-xl border border-ink/[0.06] bg-well/20 px-3 py-2 text-sm text-muted-foreground">
              <span className="font-semibold text-foreground">{cd.design.nodes.find((n) => n.id === id)?.label || id}</span>: {pct(c.ok / Math.max(1, c.sent))} answered
              {c.ok > 0 ? `, ${msLabel(c.mean)} on average` : ""}
            </li>
          ))}
        </ul>
      )}

      <div className="space-y-1.5">
        <p className="text-sm font-semibold text-foreground">What happened</p>
        <ul className="list-disc space-y-1 pl-5 text-sm leading-relaxed text-muted-foreground">
          {notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      </div>

      <CanvasCharts cd={cd} run={run} />

      {run.runs.length > 1 && (
        <p className="text-xs text-muted-foreground">
          Traffic is random, so each run differs a little. p99 in the {run.runs.length} runs: {run.runs.map((r) => (r.p99 > 0 ? msLabel(r.p99) : "–")).join(", ")}. Pass or fail uses the middle one.
        </p>
      )}

    </div>
  );
};
