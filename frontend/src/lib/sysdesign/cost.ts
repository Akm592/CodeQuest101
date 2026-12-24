// What a design costs a month, in US dollars. The one place prices live.
//
// Example prices, not a quote. Hourly on-demand prices from AWS's public price
// lists (pricing.us-east-1.amazonaws.com), US East (N. Virginia), read
// 2026-12-24:
//
//   app server     EC2 m7g.large / xlarge / 2xlarge, Linux
//   database       RDS for PostgreSQL db.m7g.large / xlarge / 2xlarge, one zone
//   cache          ElastiCache for Valkey cache.m7g.large / xlarge / 2xlarge
//   load balancer  Application Load Balancer, plus capacity units (LCUs)
//   queue          SQS standard, first price tier, without the free million
//   function       Lambda, x86, first price tier, at 512 MB
//   LLM API        typical list prices of a large and a small model
//                  (platform.claude.com/docs/en/about-claude/pricing), tokens
//   vector db      a serverless one: per GB searched and stored
//                  (usagepricing.com/blueprint/pinecone)
//   CDN            CloudFront, first price step (up to 10 TB a month), HTTPS
//   file storage   S3 Standard
//   data sent out  to the internet from a server or from file storage, first
//                  price step. Sending to the CDN is free
//                  (aws.amazon.com/cloudfront/pricing/pay-as-you-go)
//
// An auto-scaling group pays for each server while it runs or starts. A rate
// limiter has no price of its own: it is counted as part of the load balancer.
//
// Disks and backups are left out. Data sent out to users is counted for files
// and for whatever a CDN sends, and left out for other answers, which are small.
// How many workers or keys a
// size holds is this playground's own rule, not AWS's: each size does twice
// the work of the one before, as its price does.
//
// A price comes only from settings a block already has, so old links and saved
// designs need nothing new.

import type { Design, DesignNode, LlmModel, LlmNode } from "./engine/types";

export const HOURS_A_MONTH = 730;
const SECONDS_A_MONTH = HOURS_A_MONTH * 3600;

export type Sized = "app" | "db" | "cache";
export interface Size {
  name: "Small" | "Medium" | "Large";
  /** Workers a server runs, or keys a cache holds. */
  holds: number;
  hourly: number;
}

export const SIZES: Record<Sized, Size[]> = {
  app: [
    { name: "Small", holds: 4, hourly: 0.0816 },
    { name: "Medium", holds: 8, hourly: 0.1632 },
    { name: "Large", holds: 16, hourly: 0.3264 },
  ],
  db: [
    { name: "Small", holds: 16, hourly: 0.168 },
    { name: "Medium", holds: 32, hourly: 0.337 },
    { name: "Large", holds: 64, hourly: 0.674 },
  ],
  cache: [
    { name: "Small", holds: 1000, hourly: 0.1264 },
    { name: "Medium", holds: 2000, hourly: 0.252 },
    { name: "Large", holds: 4000, hourly: 0.5032 },
  ],
};

const LB_HOURLY = 0.0225;
const LCU_HOURLY = 0.008;
/** One LCU covers 25 new connections a second. Every request counts as a new connection, the dearest case. */
const LCU_RPS = 25;
export const QUEUE_PER_MILLION = 0.4;
/** Each message is sent, received and deleted: three requests to the queue. */
const QUEUE_CALLS = 3;
export const FUNCTION_PER_MILLION = 0.2;
export const FUNCTION_GB_SECOND = 0.0000166667;
export const FUNCTION_GB = 0.5;

/** Dollars for a million tokens in, and out. */
export const LLM_PRICES: Record<LlmModel, { input: number; output: number }> = { large: { input: 2, output: 10 }, small: { input: 0.1, output: 0.5 } };
export const VECTOR_PER_MILLION_GB = 16;
/** A search is billed for at least this many GB. */
const VECTOR_LEAST_GB = 0.25;
export const VECTOR_GB_MONTH = 0.33;

export const CDN_PER_GB = 0.085;
export const CDN_PER_MILLION = 1;
export const FILE_GB_MONTH = 0.023;
export const FILE_READS_PER_MILLION = 0.4;
export const FILE_WRITES_PER_MILLION = 5;
/** Sending to users straight from a server or from file storage. */
export const SEND_PER_GB = 0.09;
const KB_PER_GB = 1e6;

/** What one call to this LLM costs, with this many tokens in its prompt. */
export const llmCallCost = (n: LlmNode, promptTokens: number) => (promptTokens * LLM_PRICES[n.model].input + n.answerTokens * LLM_PRICES[n.model].output) / 1e6;

type Roles = Record<string, "app" | "db"> | undefined;

/** Which price list a block is on, or null for blocks without sizes. Goes by id, which a rename can't change. */
export function sizedAs(n: DesignNode, roles?: Roles): Sized | null {
  if (n.kind === "cache") return "cache";
  if (n.kind !== "service" || n.serverless) return null;
  return roles?.[n.id] ?? (/^(database|primary|replica)/.test(n.id) ? "db" : "app");
}

const holds = (n: DesignNode) => (n.kind === "service" ? n.workers : n.kind === "cache" ? n.capacity : 0);

/** The smallest size that holds this block's setting. Past Large it is priced as `count` Large ones. */
export function sizeOf(n: DesignNode, roles?: Roles): { size: Size; count: number } | null {
  const as = sizedAs(n, roles);
  if (!as) return null;
  const list = SIZES[as];
  const large = list[list.length - 1];
  const fits = list.find((s) => s.holds >= holds(n));
  return fits ? { size: fits, count: 1 } : { size: large, count: Math.ceil(holds(n) / large.holds) };
}

export const monthly = (hourly: number) => hourly * HOURS_A_MONTH;

/** What the block costs a month however little it is used. */
export function fixedCost(n: DesignNode, roles?: Roles): number {
  if (n.kind === "loadBalancer") return monthly(LB_HOURLY);
  if (n.kind === "fileStore") return n.gb * FILE_GB_MONTH;
  const s = sizeOf(n, roles);
  return s ? monthly(s.size.hourly) * s.count * ((n.kind === "service" && n.scale?.min) || 1) : 0;
}

/** What a run measured at a block, as far as its price goes. */
export interface Usage {
  /** Requests a second that arrived. */
  rps: number;
  /** Work in progress on average. */
  busy?: number;
  servers?: { paid: number };
  /** LLMs: calls it answered, and prompt tokens, a second. */
  llm?: { callsPerSec: number; inputPerSec: number };
  /** Files sent out to users from here, in KB a second. */
  sentKb?: number;
  /** File storage: files read, and files stored, a second. */
  files?: { read: number; written: number };
}

/** What this use, kept up all month, adds to the block's fixed price. */
export function usageCost(n: DesignNode, use: Usage): number {
  const sent = (((use.sentKb ?? 0) * SECONDS_A_MONTH) / KB_PER_GB) * (n.kind === "cdn" ? CDN_PER_GB : SEND_PER_GB);
  return sent + ownUsage(n, use);
}

function ownUsage(n: DesignNode, { rps, busy = 0, servers, llm, files }: Usage): number {
  if (n.kind === "cdn") return ((rps * SECONDS_A_MONTH) / 1e6) * CDN_PER_MILLION;
  if (n.kind === "fileStore") return files ? ((files.read * FILE_READS_PER_MILLION + files.written * FILE_WRITES_PER_MILLION) * SECONDS_A_MONTH) / 1e6 : 0;
  if (n.kind === "llm") return llm ? ((llm.inputPerSec * LLM_PRICES[n.model].input + llm.callsPerSec * n.answerTokens * LLM_PRICES[n.model].output) * SECONDS_A_MONTH) / 1e6 : 0;
  if (n.kind === "vectorDb") return ((rps * SECONDS_A_MONTH) / 1e6) * VECTOR_PER_MILLION_GB * Math.max(VECTOR_LEAST_GB, n.gb) + n.gb * VECTOR_GB_MONTH;
  if (n.kind === "loadBalancer") return monthly((rps / LCU_RPS) * LCU_HOURLY);
  if (n.kind === "queue") return ((rps * SECONDS_A_MONTH) / 1e6) * QUEUE_CALLS * QUEUE_PER_MILLION;
  // Every second a copy is busy is paid for, waiting on other blocks included.
  if (n.kind === "service" && n.serverless) return ((rps * SECONDS_A_MONTH) / 1e6) * FUNCTION_PER_MILLION + busy * SECONDS_A_MONTH * FUNCTION_GB * FUNCTION_GB_SECOND;
  if (n.kind === "service" && n.scale && servers) return (fixedCost(n) / n.scale.min) * Math.max(0, servers.paid - n.scale.min);
  return 0;
}

/** What to call the price of a block that only costs something once it is used, or null for the others. */
function perUse(n: DesignNode): string | null {
  if (n.kind === "queue") return "Pay per message";
  if (n.kind === "llm") return "Pay per token";
  if (n.kind === "cdn") return "Pay per use";
  if (n.kind === "vectorDb") return "Pay per search";
  return n.kind === "service" && n.serverless ? "Pay per use" : null;
}

export interface CostItem {
  id: string;
  label: string;
  /** Null for a block that only costs something once it is used, before a run. */
  monthly: number | null;
  /** What to say instead of a price while `monthly` is null. */
  perUse?: string;
  /** An auto-scaling group before a run: the least it can cost. */
  from?: boolean;
}

export interface DesignCost {
  /** Before usage. Challenge budgets go by this, so it can be known before a run. */
  fixed: number;
  /** With usage, when there is a run to measure it. */
  total: number;
  measured: boolean;
  /** Every block that costs something, dearest first. */
  items: CostItem[];
  /** The one block that costs the most, if a single block does. */
  top: string | null;
  /** Dollars for a million of the users' requests, after a run. */
  perMillion: number | null;
}

/** `blocks`: requests a second that reached each block in a run. Without it, only fixed prices count. */
export function designCost(design: Design, roles?: Roles, blocks?: Record<string, Usage>): DesignCost {
  const paid = design.nodes.filter((n) => n.kind !== "client" && n.kind !== "rateLimiter");
  const fixed = paid.reduce((a, n) => a + fixedCost(n, roles), 0);
  const items = paid
    .map((n): CostItem => ({ id: n.id, label: n.label || n.id, monthly: perUse(n) && !blocks ? null : fixedCost(n, roles) + usageCost(n, blocks?.[n.id] ?? { rps: 0 }), ...(perUse(n) ? { perUse: perUse(n)! } : {}), ...(n.kind === "service" && n.scale && !blocks ? { from: true } : {}) }))
    .sort((a, b) => (b.monthly ?? 0) - (a.monthly ?? 0));
  const total = items.reduce((a, i) => a + (i.monthly ?? 0), 0);
  const [first, second] = items;
  const top = second && (first.monthly ?? 0) > (second.monthly ?? 0) ? first.id : null;
  const rps = blocks ? design.nodes.filter((n) => n.kind === "client").reduce((a, n) => a + (blocks[n.id]?.rps ?? 0), 0) : 0;
  return { fixed, total, measured: !!blocks, items, top, perMillion: rps > 0 ? total / ((rps * SECONDS_A_MONTH) / 1e6) : null };
}

/** The price line on each block. */
export function costLabels(cost: DesignCost, design: Design): Record<string, { text: string; top: boolean }> {
  const text = (i: CostItem) => (i.monthly === null ? i.perUse! : `${i.from ? "From " : ""}${usd(i.monthly)}${cost.top === i.id ? "" : " a month"}`);
  const limiters = design.nodes.filter((n) => n.kind === "rateLimiter").map((n) => [n.id, { text: "No extra price", top: false }]);
  return Object.fromEntries([...cost.items.map((i) => [i.id, { text: text(i), top: cost.top === i.id }]), ...limiters]);
}

/** Whole dollars, except under $10, where cents matter. */
export const usd = (v: number) => "$" + (v > 0 && v < 9.995 ? v.toFixed(2) : Math.round(v).toLocaleString("en-US"));

export const PRICE_NOTE = "Example prices based on AWS US East, December 2026. Not a quote.";
export const LLM_PRICE_NOTE = "LLM prices are typical list prices for a large and a small model.";
