// One block on the canvas: an icon, its name, a one-line summary of its
// settings, and after a run, how busy it was. Requests come in on the left and
// go out on the right (top and bottom on a phone).
//
// Connecting: drag from the + on a block's edge and let go anywhere on another
// block. While dragging, blocks that can take the connection glow and the
// others fade. Clicking the + offers a new block to add and connect.

import { Handle, Position, useConnection, useUpdateNodeInternals, type Node, type NodeProps } from "@xyflow/react";
import { AlertTriangle, BotMessageSquare, CloudLightning, Database, FileSearch, Filter, FolderOpen, Globe, Inbox, Layers, Lock, Network, Plus, Server, Users, Zap, type LucideIcon } from "lucide-react";
import * as React from "react";

import { POLICY_LABEL } from "../../../../lib/sysdesign/cache";
import type { Design, DesignNode } from "../../../../lib/sysdesign/engine/types";
import { asksLlm, connectionProblem, jumpPeak, keepLabel, type BlockFault } from "../../../../lib/sysdesign/canvas/model";
import { sizeOf } from "../../../../lib/sysdesign/cost";
import type { BlockStats } from "../../../../lib/sysdesign/canvas/run";
import { cn } from "../../../../lib/utils";
import { C } from "../../../ml/colors";
import { SceneContext } from "./editorState";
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
  /** What it costs a month, and whether it is the dearest block. Only where the page shows prices. */
  cost?: { text: string; top: boolean };
  /** In a challenge: part of the problem, so it can't be changed or deleted. */
  locked?: boolean;
};
export type BlockFlowNode = Node<BlockData, "block">;

/** Narrower on phones, so three side by side stay readable. */
export const blockWidth = (vertical: boolean) => (vertical ? 140 : 220);
export const BLOCK_H = 84;

const ICON: Record<DesignNode["kind"], LucideIcon> = { client: Users, loadBalancer: Network, service: Server, cache: Zap, queue: Inbox, rateLimiter: Filter, llm: BotMessageSquare, vectorDb: FileSearch, cdn: Globe, fileStore: FolderOpen };
const TONE: Record<DesignNode["kind"], string> = { client: C.sky, loadBalancer: C.teal, service: C.violet, cache: C.amber, queue: C.green, rateLimiter: C.amber, llm: C.teal, vectorDb: C.sky, cdn: C.teal, fileStore: C.sky };

/** Databases are services too; the icon follows the name so a learner's "Database" looks like one. */
const iconFor = (n: DesignNode): LucideIcon => (n.kind === "service" && n.scale ? Layers : n.kind === "service" && n.serverless ? CloudLightning : n.kind === "service" && /data|db|replica|primary/i.test(n.label ?? n.id) ? Database : ICON[n.kind]);

export function blockDetail(n: DesignNode, design: Design): string {
  switch (n.kind) {
    case "client":
      return `${n.rps.toLocaleString()}${jumpPeak(n.steps) ? `→${jumpPeak(n.steps)!.toLocaleString()}/s` : " req/s"} · ${n.files ? "files" : `${Math.round((n.writeShare ?? 0) * 100)}% writes`}`;
    case "loadBalancer":
      return LB_LABEL[n.policy];
    case "service":
      if (n.scale) return `${n.scale.min} to ${n.scale.max} ${sizeOf(n)?.size.name ?? ""} servers`;
      if (n.serverless) return `${n.workers.toLocaleString()} at once · ${n.service.meanMs} ms`;
      if (asksLlm(design, n)) return `${n.workers} workers · ${n.llmCalls ?? 1} LLM ${(n.llmCalls ?? 1) === 1 ? "call" : "calls"}`;
      return `${n.workers} workers · ${n.service.meanMs} ms`;
    case "cache":
      return `${n.capacity.toLocaleString()} keys · ${POLICY_LABEL[n.policy]}`;
    case "queue":
      return `${n.consumers} consumers · ${n.capacity.toLocaleString()} max`;
    case "rateLimiter":
      return `${n.rps.toLocaleString()}/s · burst ${n.burst.toLocaleString()}`;
    case "llm":
      return `${n.model === "large" ? "Large" : "Small"} · ${(n.outputPerMin / 1000).toLocaleString()}k tok/min`;
    case "cdn":
      return `Keeps copies ${keepLabel(n.keepMs)}`;
    case "fileStore":
      return `${n.gb.toLocaleString()} GB · ${n.fileKb.toLocaleString()} KB files`;
    case "vectorDb":
      return `${n.gb} GB · top ${n.passages} ${n.passages === 1 ? "passage" : "passages"}`;
  }
}

const utilColor = (u: number) => (u >= 0.9 ? C.red : u >= 0.7 ? C.amber : C.green);

export function BlockNode({ data, selected }: NodeProps<BlockFlowNode>) {
  const { node, stats, fault, issue, idle, bottleneck, cost, locked } = data;
  const { design, vertical, fixed } = React.useContext(SceneContext);
  const { from, over } = useConnection((c) => ({ from: c.inProgress ? c.fromNode.id : null, over: c.inProgress && c.toNode?.id === node.id }));
  const takes = from !== null && from !== node.id && !connectionProblem(design, from, node.id);
  const faded = from !== null && from !== node.id && !takes;
  const update = useUpdateNodeInternals();
  React.useEffect(() => update(node.id), [update, node.id, vertical]);
  const Icon = iconFor(node);
  const tone = TONE[node.kind];
  return (
    <div
      className={cn(
        "relative flex flex-col justify-center rounded-xl border-2 bg-card px-3 py-2 text-left shadow-sm transition-[box-shadow,opacity]",
        selected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
        takes && (over ? "ring-[6px] ring-primary/40" : "ring-4 ring-primary/20"),
        !vertical && "pr-5", // clear of the +
        faded ? "opacity-35" : idle && "opacity-70",
      )}
      style={{
        width: blockWidth(vertical),
        minHeight: BLOCK_H,
        borderColor: issue || bottleneck ? C.red : tone,
        borderStyle: idle ? "dashed" : "solid",
        boxShadow: bottleneck && from === null ? `0 0 0 5px color-mix(in srgb, ${C.red} 18%, transparent)` : undefined,
      }}
      title={issue}
    >
      {/* The whole block, and a little around it, takes a connection. It only gets in the way of the mouse while one is being dragged. */}
      <Handle
        type="target"
        position={vertical ? Position.Top : Position.Left}
        isConnectableStart={false}
        className={cn("!inset-0 !h-full !w-full !min-w-0 !transform-none !rounded-xl !border-0 !bg-transparent before:absolute before:-inset-5 before:content-['']", from !== null && from !== node.id ? "!pointer-events-auto z-10" : "!pointer-events-none")}
      />
      {bottleneck && (
        <span className="absolute -top-3 left-3 z-[1] rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase tracking-wide text-background" style={{ background: C.red }}>
          Bottleneck
        </span>
      )}
      <div className="flex items-center gap-2">
        <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-lg", vertical && "hidden")} style={{ background: `color-mix(in srgb, ${tone} 18%, transparent)`, color: tone }}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block text-[15px] font-semibold text-foreground", vertical ? "line-clamp-2 leading-tight" : "truncate")}>{node.label ?? node.id}</span>
          <span className={cn("block text-[13px] text-muted-foreground", vertical ? "leading-tight" : "truncate")}>{blockDetail(node, design)}</span>
          {cost && (
            <span className={cn("block text-[13px] font-semibold tabular-nums", vertical ? "leading-tight" : "truncate")} style={{ color: cost.top ? C.amber : undefined }}>
              {cost.text}
              {cost.top && <span className="font-medium"> · highest cost</span>}
            </span>
          )}
        </span>
        {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-label="Fixed by this challenge" />}
        {(issue || fault) && <AlertTriangle className="h-4 w-4 shrink-0" style={{ color: issue ? C.redText : C.amber }} aria-label={issue ?? (fault === "crash" ? "crashes during the run" : "slows down during the run")} />}
      </div>
      {stats?.util != null && (
        <div className="mt-1 space-y-0.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-ink/[0.08]" role="meter" aria-label={`${node.label ?? node.id} busy`} aria-valuenow={Math.round(stats.util * 100)} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full rounded-full" style={{ width: `${Math.min(100, stats.util * 100)}%`, background: utilColor(stats.util) }} />
          </div>
          <p className={cn("text-xs font-medium tabular-nums leading-tight", !vertical && "whitespace-nowrap")} style={{ color: utilColor(stats.util) }}>
            {Math.round(stats.util * 100)}% busy{stats.maxQueue >= 1 ? ` · up to ${Math.round(stats.maxQueue).toLocaleString()} waiting` : ""}
          </p>
        </div>
      )}
      {node.kind === "rateLimiter" && !!stats?.throttled && <p className="mt-1 text-xs font-medium tabular-nums text-muted-foreground">{stats.throttled.toLocaleString()} throttled</p>}
      {stats?.llm && (
        <p className="mt-1 text-xs font-medium tabular-nums text-muted-foreground">
          {stats.llm.served.toLocaleString()} calls answered
          {stats.llm.refused > 0 && <span style={node.kind === "llm" && !node.call.to ? { color: C.redText } : undefined}>{` · ${stats.llm.refused.toLocaleString()} ${node.kind === "llm" && node.call.to ? "to backup" : "refused"}`}</span>}
        </p>
      )}
      {stats?.hitRate != null && <p className="mt-1 font-mono text-xs tabular-nums text-muted-foreground">{node.kind === "cdn" ? `answered ${Math.round(stats.hitRate * 100)}% itself` : `${Math.round(stats.hitRate * 100)}% of lookups hit`}</p>}
      {!fixed?.has(node.id) && node.kind !== "vectorDb" && node.kind !== "fileStore" && (
        // The span keeps a click on the + from also selecting the block.
        <span onClick={(e) => e.stopPropagation()}>
          <Handle
            type="source"
            position={vertical ? Position.Bottom : Position.Right}
            title="Drag to a block to connect, or click to add the next block"
            className={cn(
              "group/plus !flex !h-11 !w-11 items-center justify-center !rounded-full !border-0 !bg-transparent",
              from !== null && from !== node.id && "!pointer-events-none",
            )}
          >
            <span
              className={cn(
                "pointer-events-none grid h-7 w-7 place-items-center rounded-full border-2 bg-card transition-transform group-hover/plus:scale-110 group-hover/plus:bg-primary group-hover/plus:text-primary-foreground",
                from === node.id && "bg-primary text-primary-foreground",
              )}
              style={{ borderColor: tone }}
            >
              <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden />
            </span>
          </Handle>
        </span>
      )}
    </div>
  );
}
