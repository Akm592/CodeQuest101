// Settings for whatever is selected on the canvas: a block or a connection.
// Every change goes through the model's functions and back to the canvas as a
// whole new CanvasDesign. `key` names the setting so the canvas can fold one
// slider drag into a single undo step.

import { Lock, Trash2 } from "lucide-react";
import * as React from "react";

import { POLICY_LABEL, type Policy } from "../../../../lib/sysdesign/cache";
import type { CallSpec, DesignNode, LbPolicy } from "../../../../lib/sysdesign/engine/types";
import { FAULT_FROM, FAULT_UNTIL, LIMITS, SLOW_DB_FACTOR } from "../../../../lib/sysdesign/playground/config";
import type { CanvasLocks } from "../../../../lib/sysdesign/canvas/challenge";
import { connect, connectionProblem, JUMP_FROM, JUMP_UNTIL, JUMPS, jumpSteps, jumpTimes, linksOf, removeNode, updateCall, updateNode, disconnect, type BlockFault, type CanvasDesign, type Link } from "../../../../lib/sysdesign/canvas/model";
import { CANVAS_LIMITS } from "../../../../lib/sysdesign/canvas/share";
import { FUNCTION_GB, FUNCTION_PER_MILLION, fixedCost, monthly, QUEUE_PER_MILLION, sizedAs, sizeOf, SIZES, usd } from "../../../../lib/sysdesign/cost";
import { Slider } from "../../../ui/slider";
import { cn } from "../../../../lib/utils";
import { Segmented } from "../../../ml/shared";
import { LB_LABEL, msLabel } from "./labels";

type Apply = (next: CanvasDesign, key?: string) => void;

const usd2 = (v: number) => `$${v.toFixed(2)}`;

const LB_OPTIONS = (Object.keys(LB_LABEL) as LbPolicy[]).map((p) => ({ value: p, label: LB_LABEL[p] }));
const CACHE_OPTIONS = (Object.keys(POLICY_LABEL) as Policy[]).map((p) => ({ value: p, label: POLICY_LABEL[p] }));
const FAULT_OPTIONS: { value: "none" | BlockFault; label: string }[] = [
  { value: "none", label: "None" },
  { value: "crash", label: "Crashes" },
  { value: "slow", label: `${SLOW_DB_FACTOR}× slower` },
];
const BUDGET_OPTIONS = [
  { value: "none", label: "No limit" },
  { value: "0.1", label: "10%" },
  { value: "0.2", label: "20%" },
];
const JUMP_OPTIONS = JUMPS.map((t) => ({ value: String(t), label: t === 1 ? "None" : `${t}× traffic` }));
const ON_OPTIONS: { value: NonNullable<CallSpec["on"]>; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "read", label: "Reads" },
  { value: "write", label: "Writes" },
];

const Knob: React.FC<{ id: string; label: string; shown: string; value: number; range: readonly [number, number, number]; onChange: (v: number) => void; disabled?: boolean }> = ({ id, label, shown, value, range, onChange, disabled }) => (
  <div className={cn("space-y-1.5", disabled && "opacity-60")}>
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={id} className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
        {label}
        {disabled && <Lock className="h-3 w-3" aria-label="fixed in this challenge" />}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider id={id} value={[value]} min={range[0]} max={range[1]} step={range[2]} onValueChange={([v]) => onChange(v)} disabled={disabled} aria-label={label} />
  </div>
);

/** Timeout and retries on one call: the caller gives up after the timeout and may try again. */
function CallKnobs({ id, spec, onChange, lockTimeout }: { id: string; spec: CallSpec; onChange: (patch: Partial<CallSpec>, key: string) => void; lockTimeout?: boolean }) {
  const timeout = spec.timeoutMs;
  const retries = spec.retry?.max ?? 0;
  return (
    <>
      <Segmented
        label="Give up after"
        value={timeout === undefined ? "never" : "set"}
        options={[
          { value: "never", label: "Never" },
          { value: "set", label: "A time limit" },
        ]}
        onChange={(v) => onChange({ timeoutMs: v === "never" ? undefined : 2000 }, `${id}-timeout-mode`)}
        disabled={lockTimeout}
      />
      {timeout !== undefined && <Knob id={`${id}-timeout`} label="Time limit" shown={msLabel(timeout)} value={timeout} range={LIMITS.timeoutMs} onChange={(v) => onChange({ timeoutMs: v }, `${id}-timeout`)} disabled={lockTimeout} />}
      <Knob
        id={`${id}-retries`}
        label="Retries after a failure"
        shown={String(retries)}
        value={retries}
        range={LIMITS.retries}
        onChange={(v) => onChange({ retry: v ? { max: v, baseMs: 50, capMs: 1000, jitter: true, ...(spec.retry?.budget ? { budget: spec.retry.budget } : {}) } : undefined }, `${id}-retries`)}
      />
      {spec.retry && (
        <>
          <Segmented
            label="Retry budget"
            value={spec.retry.budget ? String(spec.retry.budget) : "none"}
            options={BUDGET_OPTIONS}
            onChange={(v) => {
              const { budget: _old, ...rest } = spec.retry!;
              onChange({ retry: v === "none" ? rest : { ...rest, budget: Number(v) } }, `${id}-budget`);
            }}
          />
          <p className="text-xs text-muted-foreground">A budget stops retrying once retries would be more than that share of the requests, so a struggling block isn't buried under them.</p>
        </>
      )}
    </>
  );
}

const LockNote: React.FC<{ by: CanvasLocks["by"] }> = ({ by }) => (
  <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
    <Lock className="h-3 w-3" aria-hidden /> Greyed-out settings are part of this {by}.
  </p>
);

/** Small, Medium or Large, with prices: a shortcut for the slider under it. In between, the block is priced as the next size up. */
function SizePicker({ cd, node, onPick, disabled }: { cd: CanvasDesign; node: DesignNode; onPick: (holds: number) => void; disabled?: boolean }) {
  const as = sizedAs(node, cd.roles);
  const now = sizeOf(node, cd.roles);
  if (!as || !now) return null;
  return (
    <div role="group" aria-label="Size" className="space-y-1.5">
      <p className="text-sm font-medium text-muted-foreground">Size and price a month</p>
      {SIZES[as].map((s) => {
        const on = now.count === 1 && now.size === s;
        return (
          <button
            key={s.name}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onPick(s.holds)}
            className={cn("flex min-h-11 w-full items-center justify-between gap-2 rounded-xl border px-3 py-1.5 text-left text-sm text-foreground transition-colors disabled:cursor-not-allowed disabled:opacity-60", on ? "border-primary bg-primary/[0.08]" : "border-ink/[0.12] hover:bg-ink/[0.04]")}
          >
            <span>
              <span className="font-semibold">{s.name}</span> <span className="text-muted-foreground">up to {s.holds.toLocaleString()} {as === "cache" ? "keys" : "at once"}</span>
            </span>
            <span className="font-semibold tabular-nums">{usd(monthly(s.hourly))}</span>
          </button>
        );
      })}
      {now.count > 1 && (
        <p className="text-xs text-muted-foreground">
          Bigger than Large, so it is priced as {now.count} Large ones: {usd(monthly(now.size.hourly) * now.count)} a month.
        </p>
      )}
    </div>
  );
}

/** Connect by tapping: every block this one can send to, as a button. The same rules as dragging a connection. */
function ConnectTo({ cd, node, apply }: { cd: CanvasDesign; node: DesignNode; apply: Apply }) {
  const linked = new Set(linksOf(cd.design).filter((l) => l.source === node.id).map((l) => l.target));
  // Users, caches and queues send to one block: connecting again would quietly move that connection.
  if ((node.kind === "client" || node.kind === "cache" || node.kind === "queue" || node.kind === "rateLimiter") && linked.size) return null;
  const options = cd.design.nodes.filter((n) => n.id !== node.id && !linked.has(n.id) && !connectionProblem(cd.design, node.id, n.id));
  if (!options.length) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-muted-foreground">Connect to</p>
      <div className="flex flex-wrap gap-1.5">
        {options.map((n) => (
          <button key={n.id} type="button" onClick={() => apply({ ...cd, design: connect(cd.design, node.id, n.id) })} className="glass-pill glass-hover inline-flex min-h-10 items-center px-3 text-sm text-foreground">
            {n.label ?? n.id}
          </button>
        ))}
      </div>
    </div>
  );
}

function BlockSettings({ cd, node, apply, locks, priced }: { cd: CanvasDesign; node: DesignNode; apply: Apply; locks: CanvasLocks | null; priced?: boolean }) {
  const set = (patch: Partial<DesignNode>, key: string) => apply({ ...cd, design: updateNode(cd.design, node.id, patch) }, `${node.id}-${key}`);
  const isUsers = !!locks && locks.users.has(node.id);
  const role = cd.roles?.[node.id] ?? "app";
  const lockWorkers = !!locks && (role === "app" ? locks.appWorkers : locks.dbWorkers);
  const anyLock = isUsers || (!!locks && node.kind === "service") || (!!locks && node.kind !== "client" && node.kind !== "loadBalancer");
  const fault = cd.faults[node.id] ?? "none";
  const L = CANVAS_LIMITS;
  const id = `cv-${node.id}`;
  if (locks?.fixed?.has(node.id) && node.kind === "service")
    return (
      <div className="space-y-3">
        <p className="text-sm font-semibold text-foreground">{node.label ?? node.id}</p>
        <p className="text-sm text-muted-foreground">
          Run by someone else: {node.workers} requests at once, {node.service.meanMs} ms each on average, about {Math.round((node.workers * 1000) / Math.max(1, node.service.meanMs)).toLocaleString()} a second. Your design can send requests to it, but can't change or add to it.
        </p>
        <LockNote by={locks.by} />
      </div>
    );
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor={`${id}-name`} className="text-sm font-medium text-muted-foreground">
          Name
        </label>
        <input
          id={`${id}-name`}
          value={node.label ?? ""}
          maxLength={40}
          onChange={(e) => set({ label: e.target.value }, "label")}
          className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
      </div>

      {node.kind === "client" && (
        <>
          <Knob id={`${id}-rps`} label="Requests a second" shown={node.rps.toLocaleString()} value={node.rps} range={L.rps} onChange={(v) => set({ rps: v, ...(node.steps ? { steps: jumpSteps(v, jumpTimes(node.rps, node.steps)) } : {}) }, "rps")} disabled={isUsers} />
          {!locks && (
            <Segmented label={`Traffic jump (${JUMP_FROM / 1000}–${JUMP_UNTIL / 1000} s)`} value={String(jumpTimes(node.rps, node.steps))} options={JUMP_OPTIONS} onChange={(v) => set({ steps: jumpSteps(node.rps, Number(v)) }, "jump")} />
          )}
          <Knob id={`${id}-writes`} label="Writes" shown={`${Math.round((node.writeShare ?? 0) * 100)}%`} value={Math.round((node.writeShare ?? 0) * 100)} range={L.writePct} onChange={(v) => set({ writeShare: v / 100 }, "writes")} disabled={isUsers} />
          <CallKnobs id={id} spec={node.call} onChange={(patch, key) => apply({ ...cd, design: updateCall(cd.design, { source: node.id, index: 0 }, patch) }, key)} lockTimeout={isUsers} />
        </>
      )}

      {node.kind === "loadBalancer" && <Segmented label="Policy" value={node.policy} options={LB_OPTIONS} onChange={(v) => set({ policy: v }, "policy")} />}
      {priced && node.kind === "loadBalancer" && <p className="text-xs text-muted-foreground">It costs about {usd(fixedCost(node))} a month, plus usage: more requests cost more. Every request is counted as a new connection.</p>}

      {node.kind === "rateLimiter" && (
        <>
          <Knob id={`${id}-limit`} label="Let through a second" shown={node.rps.toLocaleString()} value={node.rps} range={L.limitRps} onChange={(v) => set({ rps: v }, "limit")} />
          <Knob id={`${id}-burst`} label="Extra allowed in a burst" shown={node.burst.toLocaleString()} value={node.burst} range={L.burst} onChange={(v) => set({ burst: v }, "burst")} />
          <p className="text-xs text-muted-foreground">Requests over the limit get a quick “too many requests” answer. They count as throttled, not failed.{priced ? " It is counted as part of the load balancer, so it has no price of its own." : ""}</p>
        </>
      )}

      {node.kind === "service" && node.serverless && (
        <>
          <Knob id={`${id}-calls`} label="Most calls at once" shown={node.workers.toLocaleString()} value={node.workers} range={L.functionCalls} onChange={(v) => set({ workers: v }, "calls")} />
          <Knob id={`${id}-cold`} label="Slow first start" shown={msLabel(node.serverless.coldMs)} value={node.serverless.coldMs} range={L.coldMs} onChange={(v) => set({ serverless: { coldMs: v } }, "cold")} />
          <Knob id={`${id}-ms`} label="Own work per request" shown={`${node.service.meanMs} ms`} value={node.service.meanMs} range={L.serviceMs} onChange={(v) => set({ service: { ...node.service, meanMs: v } }, "ms")} disabled={!!locks} />
          <p className="text-xs text-muted-foreground">
            A call that needs a new copy waits for the slow first start. Calls over the limit are turned away.{priced ? ` You pay for each call and how long it runs, and nothing when idle: ${usd2(FUNCTION_PER_MILLION)} a million calls, plus time at ${FUNCTION_GB * 1024} MB of memory.` : ""}
          </p>
        </>
      )}

      {node.kind === "service" && node.scale && (
        <>
          <Knob id={`${id}-min`} label="Fewest servers" shown={String(node.scale.min)} value={node.scale.min} range={L.groupServers} onChange={(v) => set({ scale: { ...node.scale!, min: v, max: Math.max(v, node.scale!.max) } }, "min")} />
          <Knob id={`${id}-max`} label="Most servers" shown={String(node.scale.max)} value={node.scale.max} range={L.groupServers} onChange={(v) => set({ scale: { ...node.scale!, max: v, min: Math.min(v, node.scale!.min) } }, "max")} />
          <Knob id={`${id}-target`} label="Add servers above" shown={`${Math.round(node.scale.targetUtil * 100)}% busy`} value={node.scale.targetUtil} range={L.targetUtil} onChange={(v) => set({ scale: { ...node.scale!, targetUtil: Math.round(v * 100) / 100 } }, "target")} />
          <Knob id={`${id}-start`} label="A new server is ready after" shown={msLabel(node.scale.startMs)} value={node.scale.startMs} range={L.startMs} onChange={(v) => set({ scale: { ...node.scale!, startMs: v } }, "start")} disabled={locks?.startMs} />
          <p className="text-xs text-muted-foreground">{priced ? "You pay only for the servers that are running. " : ""}Scaling is sped up to fit a 30-second run. In real life, new servers take minutes.</p>
        </>
      )}

      {node.kind === "service" && !node.serverless && (
        <>
          {priced && <SizePicker cd={cd} node={node} onPick={(v) => set({ workers: v }, "size-pick")} disabled={lockWorkers} />}
          <Knob id={`${id}-workers`} label="Requests it works on at once" shown={String(node.workers)} value={node.workers} range={L.workers} onChange={(v) => set({ workers: v }, "workers")} disabled={lockWorkers} />
          <Knob id={`${id}-ms`} label="Own work per request" shown={`${node.service.meanMs} ms`} value={node.service.meanMs} range={L.serviceMs} onChange={(v) => set({ service: { ...node.service, meanMs: v } }, "ms")} disabled={!!locks} />
          <p className="text-xs text-muted-foreground">
            {node.scale ? "On its own each server handles about" : "On its own it handles about"} {Math.round((node.workers * 1000) / Math.max(1, node.service.meanMs)).toLocaleString()} requests a second. It waits for its calls before taking the next one.
          </p>
          {(node.calls?.length ?? 0) > 1 && (
            <Segmented
              label="Its calls"
              value={node.parallel ? "parallel" : "sequence"}
              options={[
                { value: "sequence", label: "One after another" },
                { value: "parallel", label: "All at once" },
              ]}
              onChange={(v) => set({ parallel: v === "parallel" ? true : undefined }, "parallel")}
            />
          )}
          <Segmented
            label="Waiting line"
            value={node.queueCap === undefined ? "none" : "limit"}
            options={[
              { value: "none", label: "No limit" },
              { value: "limit", label: "A limit" },
            ]}
            onChange={(v) => set({ queueCap: v === "none" ? undefined : 100 }, "queuecap-mode")}
          />
          {node.queueCap !== undefined && (
            <>
              <Knob id={`${id}-queuecap`} label="Turn away beyond" shown={`${node.queueCap.toLocaleString()} waiting`} value={node.queueCap} range={L.queueCap} onChange={(v) => set({ queueCap: v }, "queuecap")} />
              <p className="text-xs text-muted-foreground">Requests that arrive when this many are already waiting are turned away at once, instead of waiting until the user gives up.</p>
            </>
          )}
        </>
      )}

      {node.kind === "cache" && (
        <>
          {priced && <SizePicker cd={cd} node={node} onPick={(v) => set({ capacity: v }, "size-pick")} disabled={locks?.cacheSize !== undefined} />}
          <Knob id={`${id}-size`} label="Keys it holds" shown={node.capacity.toLocaleString()} value={node.capacity} range={L.cacheSize} onChange={(v) => set({ capacity: v }, "size")} disabled={locks?.cacheSize !== undefined} />
          <Segmented label="Evicts" value={node.policy} options={CACHE_OPTIONS} onChange={(v) => set({ policy: v }, "policy")} />
          <p className="text-xs text-muted-foreground">Hits answer at once. A miss asks the block it's connected to, then keeps the answer. A write is passed on, then clears the key.</p>
        </>
      )}

      {node.kind === "queue" && (
        <>
          <Knob id={`${id}-consumers`} label="Consumers" shown={String(node.consumers)} value={node.consumers} range={L.consumers} onChange={(v) => set({ consumers: v }, "consumers")} />
          <Knob id={`${id}-capacity`} label="Messages it holds" shown={node.capacity.toLocaleString()} value={node.capacity} range={L.queueCapacity} onChange={(v) => set({ capacity: v }, "capacity")} />
          <p className="text-xs text-muted-foreground">Accepts work at once and answers straight away. Consumers pass each message on to the block it's connected to.</p>
          {priced && <p className="text-xs text-muted-foreground">No monthly price: you pay {usd(QUEUE_PER_MILLION)} for every million requests to it. Each message takes three: send, receive and delete.</p>}
        </>
      )}

      {/* A problem's failures come from its scenarios, so there is nothing to set here. */}
      {node.kind !== "client" && node.kind !== "loadBalancer" && node.kind !== "rateLimiter" && locks?.by !== "problem" && (
        <Segmented
          label={`What goes wrong (${FAULT_FROM / 1000}–${FAULT_UNTIL / 1000} s)`}
          value={fault}
          options={FAULT_OPTIONS}
          disabled={!!locks}
          onChange={(v) => {
            const { [node.id]: _old, ...rest } = cd.faults;
            apply({ ...cd, faults: v === "none" ? rest : { ...rest, [node.id]: v } }, `${node.id}-fault`);
          }}
        />
      )}

      <ConnectTo cd={cd} node={node} apply={apply} />

      {anyLock && locks && <LockNote by={locks.by} />}

      {!locks?.undeletable.has(node.id) && (
        <button type="button" onClick={() => apply(removeNode(cd, node.id))} className="glass-pill glass-hover inline-flex min-h-10 items-center gap-2 px-4 text-sm text-foreground">
          <Trash2 className="h-4 w-4" /> Delete block
        </button>
      )}
    </div>
  );
}

function LinkSettings({ cd, link, apply, locks }: { cd: CanvasDesign; link: Link; apply: Apply; locks: CanvasLocks | null }) {
  const lockTimeout = !!locks && locks.users.has(link.source);
  const source = cd.design.nodes.find((n) => n.id === link.source);
  const target = cd.design.nodes.find((n) => n.id === link.target);
  const id = `cv-link-${link.source}-${link.index}`;
  const patch = (p: Partial<CallSpec>, key: string) => apply({ ...cd, design: updateCall(cd.design, link, p) }, `${id}-${key}`);
  return (
    <div className="space-y-4">
      <p className="text-sm text-foreground">
        <span className="font-semibold">{source?.label ?? link.source}</span> → <span className="font-semibold">{target?.label ?? link.target}</span>
      </p>
      {link.spec === null && (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Lock className="h-3 w-3" aria-hidden /> A load balancer just passes requests on, so this connection has no settings.
        </p>
      )}
      {link.spec && source?.kind === "service" && <Segmented label="Sends" value={link.spec.on ?? "all"} options={ON_OPTIONS} onChange={(v) => patch({ on: v === "all" ? undefined : v }, "on")} />}
      {link.spec && source?.kind !== "cache" && source?.kind !== "rateLimiter" && <CallKnobs id={id} spec={link.spec} onChange={(p, key) => patch(p, key)} lockTimeout={lockTimeout} />}
      {lockTimeout && locks && <LockNote by={locks.by} />}
      <button type="button" onClick={() => apply({ ...cd, design: disconnect(cd.design, link) })} className="glass-pill glass-hover inline-flex min-h-10 items-center gap-2 px-4 text-sm text-foreground">
        <Trash2 className="h-4 w-4" /> Remove connection
      </button>
    </div>
  );
}

export function SettingsPanel({ cd, selected, links, apply, locks, priced }: { cd: CanvasDesign; selected: { type: "node" | "link"; id: string } | null; links: Link[]; apply: Apply; locks: CanvasLocks | null; /** Show sizes and prices. */ priced?: boolean }) {
  const node = selected?.type === "node" ? cd.design.nodes.find((n) => n.id === selected.id) : undefined;
  const link = selected?.type === "link" ? links.find((l) => l.id === selected.id) : undefined;
  if (node) return <BlockSettings key={node.id} cd={cd} node={node} apply={apply} locks={locks} priced={priced} />;
  if (link) return <LinkSettings key={link.id} cd={cd} link={link} apply={apply} locks={locks} />;
  return null;
}
