// One block on the canvas: an icon, its name, a one-line summary of its
// settings, and after a run, how busy it was. Handles: requests come in on
// the left and go out on the right, so designs read left to right.

import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { AlertTriangle, Database, Inbox, Lock, Network, Server, Users, Zap, type LucideIcon } from "lucide-react";

import { POLICY_LABEL } from "../../../../lib/sysdesign/cache";
import type { DesignNode } from "../../../../lib/sysdesign/engine/types";
import type { BlockFault } from "../../../../lib/sysdesign/canvas/model";
import type { BlockStats } from "../../../../lib/sysdesign/canvas/run";
import { cn } from "../../../../lib/utils";
import { C } from "../../../ml/colors";
import { LB_LABEL } from "./labels";

export type BlockData = {
  node: DesignNode;
  stats?: BlockStats;
  fault?: BlockFault;
  /** A problem that stops the run, shown on the block it's about. */
  issue?: string;
  idle?: boolean;
  /** After a run: the block that limited the design most. */
  bottleneck?: boolean;
  /** In a challenge: part of the problem, so it can't be changed or deleted. */
  locked?: boolean;
};
export type BlockFlowNode = Node<BlockData, "block">;

export const BLOCK_W = 208;
export const BLOCK_H = 84;

const ICON: Record<DesignNode["kind"], LucideIcon> = { client: Users, loadBalancer: Network, service: Server, cache: Zap, queue: Inbox };
const TONE: Record<DesignNode["kind"], string> = { client: C.sky, loadBalancer: C.teal, service: C.violet, cache: C.amber, queue: C.green };

/** Databases are services too; the icon follows the name so a learner's "Database" looks like one. */
const iconFor = (n: DesignNode): LucideIcon => (n.kind === "service" && /data|db|replica|primary/i.test(n.label ?? n.id) ? Database : ICON[n.kind]);

export function blockDetail(n: DesignNode): string {
  switch (n.kind) {
    case "client":
      return `${n.rps.toLocaleString()} req/s · ${Math.round((n.writeShare ?? 0) * 100)}% writes`;
    case "loadBalancer":
      return LB_LABEL[n.policy];
    case "service":
      return `${n.workers} workers · ${n.service.meanMs} ms`;
    case "cache":
      return `${n.capacity.toLocaleString()} keys · ${POLICY_LABEL[n.policy]}`;
    case "queue":
      return `${n.consumers} consumers · ${n.capacity.toLocaleString()} max`;
  }
}

const utilColor = (u: number) => (u >= 0.9 ? C.red : u >= 0.7 ? C.amber : C.green);

export function BlockNode({ data, selected }: NodeProps<BlockFlowNode>) {
  const { node, stats, fault, issue, idle, bottleneck, locked } = data;
  const Icon = iconFor(node);
  const tone = TONE[node.kind];
  return (
    <div
      className={cn("rounded-xl border-2 bg-card px-3 py-2.5 text-left shadow-sm transition-shadow", selected && "ring-2 ring-primary ring-offset-2 ring-offset-background", idle && "opacity-60")}
      style={{
        width: BLOCK_W,
        minHeight: BLOCK_H,
        borderColor: issue || bottleneck ? C.red : tone,
        borderStyle: idle ? "dashed" : "solid",
        boxShadow: bottleneck ? `0 0 0 5px color-mix(in srgb, ${C.red} 18%, transparent)` : undefined,
      }}
      title={issue}
    >
      {node.kind !== "client" && <Handle type="target" position={Position.Left} className="!h-3 !w-3 !border-2 !border-background" style={{ background: tone }} />}
      {bottleneck && (
        <span className="mb-1.5 inline-block rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-background" style={{ background: C.red }}>
          Bottleneck
        </span>
      )}
      <div className="flex items-center gap-2">
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ background: `color-mix(in srgb, ${tone} 18%, transparent)`, color: tone }}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-foreground">{node.label ?? node.id}</span>
          <span className="block truncate text-[13px] text-muted-foreground">{blockDetail(node)}</span>
        </span>
        {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Fixed by this challenge" />}
        {(issue || fault) && <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: issue ? C.redText : C.amber }} aria-label={issue ?? (fault === "crash" ? "crashes during the run" : "slows down during the run")} />}
      </div>
      {stats?.util != null && (
        <div className="mt-1.5 space-y-0.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.08]" role="meter" aria-label={`${node.label ?? node.id} busy`} aria-valuenow={Math.round(stats.util * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, stats.util * 100)}%`, background: utilColor(stats.util) }} />
          </div>
          <p className="font-mono text-xs tabular-nums" style={{ color: utilColor(stats.util) }}>
            {Math.round(stats.util * 100)}% busy{stats.maxQueue >= 1 ? ` · up to ${Math.round(stats.maxQueue).toLocaleString()} waiting` : ""}
          </p>
        </div>
      )}
      {stats?.hitRate != null && <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">{Math.round(stats.hitRate * 100)}% of lookups hit</p>}
      <Handle type="source" position={Position.Right} className="!h-3 !w-3 !border-2 !border-background" style={{ background: tone }} />
    </div>
  );
}
