// Settings for whatever is selected on the canvas: a block or a connection.
// Every change goes through the model's functions and back to the canvas as a
// whole new CanvasDesign. `key` names the setting so the canvas can fold one
// slider drag into a single undo step.

import { Lock, Trash2 } from "lucide-react";
import * as React from "react";

import { POLICY_LABEL, type Policy } from "../../../../lib/sysdesign/cache";
import type { CallSpec, DesignNode, LbPolicy } from "../../../../lib/sysdesign/engine/types";
import { FAULT_FROM, FAULT_UNTIL, LIMITS, SLOW_DB_FACTOR } from "../../../../lib/sysdesign/playground/config";
import { removeNode, updateCall, updateNode, disconnect, type BlockFault, type CanvasDesign, type Link } from "../../../../lib/sysdesign/canvas/model";
import { CANVAS_LIMITS } from "../../../../lib/sysdesign/canvas/share";
import { Slider } from "../../../ui/slider";
import { Segmented } from "../../../ml/shared";
import { LB_LABEL, msLabel } from "./labels";

type Apply = (next: CanvasDesign, key?: string) => void;

const LB_OPTIONS = (Object.keys(LB_LABEL) as LbPolicy[]).map((p) => ({ value: p, label: LB_LABEL[p] }));
const CACHE_OPTIONS = (Object.keys(POLICY_LABEL) as Policy[]).map((p) => ({ value: p, label: POLICY_LABEL[p] }));
const FAULT_OPTIONS: { value: "none" | BlockFault; label: string }[] = [
  { value: "none", label: "None" },
  { value: "crash", label: "Crashes" },
  { value: "slow", label: `${SLOW_DB_FACTOR}× slower` },
];
const ON_OPTIONS: { value: NonNullable<CallSpec["on"]>; label: string }[] = [
  { value: "all", label: "Everything" },
  { value: "read", label: "Reads" },
  { value: "write", label: "Writes" },
];

const Knob: React.FC<{ id: string; label: string; shown: string; value: number; range: readonly [number, number, number]; onChange: (v: number) => void; disabled?: boolean }> = ({ id, label, shown, value, range, onChange, disabled }) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider id={id} value={[value]} min={range[0]} max={range[1]} step={range[2]} onValueChange={([v]) => onChange(v)} disabled={disabled} aria-label={label} />
  </div>
);

/** Timeout and retries on one call: the caller gives up after the timeout and may try again. */
function CallKnobs({ id, spec, onChange }: { id: string; spec: CallSpec; onChange: (patch: Partial<CallSpec>, key: string) => void }) {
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
      />
      {timeout !== undefined && <Knob id={`${id}-timeout`} label="Time limit" shown={msLabel(timeout)} value={timeout} range={LIMITS.timeoutMs} onChange={(v) => onChange({ timeoutMs: v }, `${id}-timeout`)} />}
      <Knob
        id={`${id}-retries`}
        label="Retries after a failure"
        shown={String(retries)}
        value={retries}
        range={LIMITS.retries}
        onChange={(v) => onChange({ retry: v ? { max: v, baseMs: 50, capMs: 1000, jitter: true } : undefined }, `${id}-retries`)}
      />
    </>
  );
}

function BlockSettings({ cd, node, apply }: { cd: CanvasDesign; node: DesignNode; apply: Apply }) {
  const set = (patch: Partial<DesignNode>, key: string) => apply({ ...cd, design: updateNode(cd.design, node.id, patch) }, `${node.id}-${key}`);
  const fault = cd.faults[node.id] ?? "none";
  const L = CANVAS_LIMITS;
  const id = `cv-${node.id}`;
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
          <Knob id={`${id}-rps`} label="Requests a second" shown={node.rps.toLocaleString()} value={node.rps} range={L.rps} onChange={(v) => set({ rps: v }, "rps")} />
          <Knob id={`${id}-writes`} label="Writes" shown={`${Math.round((node.writeShare ?? 0) * 100)}%`} value={Math.round((node.writeShare ?? 0) * 100)} range={L.writePct} onChange={(v) => set({ writeShare: v / 100 }, "writes")} />
          <CallKnobs id={id} spec={node.call} onChange={(patch, key) => apply({ ...cd, design: updateCall(cd.design, { source: node.id, index: 0 }, patch) }, key)} />
        </>
      )}

      {node.kind === "loadBalancer" && <Segmented label="Policy" value={node.policy} options={LB_OPTIONS} onChange={(v) => set({ policy: v }, "policy")} />}

      {node.kind === "service" && (
        <>
          <Knob id={`${id}-workers`} label="Requests it works on at once" shown={String(node.workers)} value={node.workers} range={L.workers} onChange={(v) => set({ workers: v }, "workers")} />
          <Knob id={`${id}-ms`} label="Own work per request" shown={`${node.service.meanMs} ms`} value={node.service.meanMs} range={L.serviceMs} onChange={(v) => set({ service: { ...node.service, meanMs: v } }, "ms")} />
          <p className="text-xs text-muted-foreground">
            On its own it handles about {Math.round((node.workers * 1000) / Math.max(1, node.service.meanMs)).toLocaleString()} requests a second. It waits for its calls before taking the next one.
          </p>
        </>
      )}

      {node.kind === "cache" && (
        <>
          <Knob id={`${id}-size`} label="Keys it holds" shown={node.capacity.toLocaleString()} value={node.capacity} range={L.cacheSize} onChange={(v) => set({ capacity: v }, "size")} />
          <Segmented label="Evicts" value={node.policy} options={CACHE_OPTIONS} onChange={(v) => set({ policy: v }, "policy")} />
          <p className="text-xs text-muted-foreground">Hits answer at once. A miss asks the block it's connected to, then keeps the answer. Writes clear the key.</p>
        </>
      )}

      {node.kind === "queue" && (
        <>
          <Knob id={`${id}-consumers`} label="Consumers" shown={String(node.consumers)} value={node.consumers} range={L.consumers} onChange={(v) => set({ consumers: v }, "consumers")} />
          <Knob id={`${id}-capacity`} label="Messages it holds" shown={node.capacity.toLocaleString()} value={node.capacity} range={L.queueCapacity} onChange={(v) => set({ capacity: v }, "capacity")} />
          <p className="text-xs text-muted-foreground">Accepts work at once and answers straight away. Consumers pass each message on to the block it's connected to.</p>
        </>
      )}

      {node.kind !== "client" && node.kind !== "loadBalancer" && (
        <Segmented
          label={`What goes wrong (${FAULT_FROM / 1000}–${FAULT_UNTIL / 1000} s)`}
          value={fault}
          options={FAULT_OPTIONS}
          onChange={(v) => {
            const { [node.id]: _old, ...rest } = cd.faults;
            apply({ ...cd, faults: v === "none" ? rest : { ...rest, [node.id]: v } }, `${node.id}-fault`);
          }}
        />
      )}

      <button type="button" onClick={() => apply(removeNode(cd, node.id))} className="glass-pill glass-hover inline-flex min-h-9 items-center gap-2 px-4 text-sm text-foreground">
        <Trash2 className="h-4 w-4" /> Delete block
      </button>
    </div>
  );
}

function LinkSettings({ cd, link, apply }: { cd: CanvasDesign; link: Link; apply: Apply }) {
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
      {link.spec && source?.kind !== "cache" && <CallKnobs id={id} spec={link.spec} onChange={(p, key) => patch(p, key)} />}
      <button type="button" onClick={() => apply({ ...cd, design: disconnect(cd.design, link) })} className="glass-pill glass-hover inline-flex min-h-9 items-center gap-2 px-4 text-sm text-foreground">
        <Trash2 className="h-4 w-4" /> Remove connection
      </button>
    </div>
  );
}

export function SettingsPanel({ cd, selected, links, apply }: { cd: CanvasDesign; selected: { type: "node" | "link"; id: string } | null; links: Link[]; apply: Apply }) {
  const node = selected?.type === "node" ? cd.design.nodes.find((n) => n.id === selected.id) : undefined;
  const link = selected?.type === "link" ? links.find((l) => l.id === selected.id) : undefined;
  if (node) return <BlockSettings key={node.id} cd={cd} node={node} apply={apply} />;
  if (link) return <LinkSettings key={link.id} cd={cd} link={link} apply={apply} />;
  return (
    <div className="space-y-2 text-sm text-muted-foreground">
      <p>Select a block or a connection to change it.</p>
      <ul className="list-disc space-y-1 pl-5 text-xs">
        <li>Drag a block from the list onto the canvas, or click it to add it.</li>
        <li>Drag from a block's right dot to another block's left dot to connect them.</li>
        <li>Delete or Backspace removes what's selected. Ctrl+Z undoes.</li>
      </ul>
    </div>
  );
}
