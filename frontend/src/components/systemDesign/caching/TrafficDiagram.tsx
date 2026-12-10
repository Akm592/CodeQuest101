// Users → cache → database, drawn for one half-second frame of the traffic
// simulation: how many requests go each way, how full the cache is, how busy
// the database's workers are and how long its queue is. Wide screens get a
// left-to-right layout; phones get the same boxes stacked top to bottom, so
// the text stays readable.

import * as React from "react";

import { DB_WORKERS, FRAME_MS, type TrafficFrame } from "../../../lib/sysdesign/caching";
import { C } from "../../ml/colors";
import { Arrowhead } from "../../ml/shared";

const perSec = (n: number) => Math.round((n * 1000) / FRAME_MS);

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Layout {
  view: [number, number];
  users: Rect;
  cache: Rect;
  db: Rect;
  /** Arrow users → cache, cache → db, and the curve back from cache to users. */
  toCache: string;
  toDb: string;
  back: string;
  missLabel: [number, number];
  hitLabel: [number, number];
}

const WIDE: Layout = {
  view: [640, 200],
  users: { x: 8, y: 60, w: 110, h: 70 },
  cache: { x: 200, y: 50, w: 150, h: 90 },
  db: { x: 430, y: 30, w: 200, h: 130 },
  toCache: "M120,84 L196,84",
  toDb: "M352,84 L426,84",
  back: "M215,140 C200,178 110,178 80,134",
  missLabel: [389, 74],
  hitLabel: [150, 190],
};

const TALL: Layout = {
  view: [320, 400],
  users: { x: 90, y: 6, w: 140, h: 56 },
  cache: { x: 70, y: 106, w: 180, h: 90 },
  db: { x: 50, y: 250, w: 220, h: 140 },
  toCache: "M160,64 L160,102",
  toDb: "M160,198 L160,246",
  back: "M70,150 C20,140 20,40 86,34",
  missLabel: [176, 228],
  hitLabel: [8, 92],
};

export const TrafficDiagram: React.FC<{ frame: TrafficFrame | null; rate: number; cacheSize: number }> = ({ frame, rate, cacheSize }) => (
  <>
    <div className="hidden sm:block">
      <Diagram layout={WIDE} frame={frame} rate={rate} cacheSize={cacheSize} />
    </div>
    <div className="mx-auto max-w-[22rem] sm:hidden">
      <Diagram layout={TALL} frame={frame} rate={rate} cacheSize={cacheSize} />
    </div>
  </>
);

const Diagram: React.FC<{ layout: Layout; frame: TrafficFrame | null; rate: number; cacheSize: number }> = ({ layout: L, frame, rate, cacheSize }) => {
  const id = L === WIDE ? "w" : "t";
  const hits = frame ? perSec(frame.hits) : null;
  const misses = frame ? perSec(frame.requests - frame.hits) : null;
  const used = frame?.cacheUsed ?? 0;
  const busyWorkers = frame ? Math.round(frame.dbBusy * DB_WORKERS) : 0;
  const queue = frame?.dbQueue ?? 0;
  const dots = Math.min(queue, 30);
  const overloaded = queue > 50;
  const { users: U, cache: K, db: D } = L;
  const cx = (r: Rect) => r.x + r.w / 2;
  const workersX = cx(D) - (DB_WORKERS * 30 - 8) / 2 + 22;
  return (
    <svg
      viewBox={`0 0 ${L.view[0]} ${L.view[1]}`}
      className="block h-auto w-full"
      role="img"
      aria-label="Users send requests to the cache; misses continue to the database, which has four workers and a queue"
    >
      <Arrowhead id={`td-fg-${id}`} color={C.fg} />
      <Arrowhead id={`td-green-${id}`} color={C.green} />
      <Arrowhead id={`td-amber-${id}`} color={C.amber} />

      {/* Users */}
      <rect x={U.x} y={U.y} width={U.w} height={U.h} rx={12} fill={C.sky} fillOpacity={0.12} stroke={C.sky} strokeWidth={1.5} />
      <text x={cx(U)} y={U.y + U.h / 2 - 2} textAnchor="middle" fontSize={14} fontWeight={600} fill={C.fg}>
        Users
      </text>
      <text x={cx(U)} y={U.y + U.h / 2 + 16} textAnchor="middle" fontSize={12} fill={C.muted}>
        {rate} req/s
      </text>

      {/* Cache */}
      <path d={L.toCache} stroke={C.fg} strokeWidth={1.4} markerEnd={`url(#td-fg-${id})`} />
      <rect x={K.x} y={K.y} width={K.w} height={K.h} rx={12} fill={C.teal} fillOpacity={cacheSize ? 0.12 : 0.03} stroke={C.teal} strokeWidth={1.5} strokeDasharray={cacheSize ? undefined : "5 4"} />
      <text x={cx(K)} y={K.y + (cacheSize ? 24 : K.h / 2 + 5)} textAnchor="middle" fontSize={14} fontWeight={600} fill={C.fg}>
        {cacheSize ? "Cache" : "No cache"}
      </text>
      {cacheSize > 0 && (
        <>
          <rect x={K.x + 18} y={K.y + 38} width={K.w - 36} height={10} rx={5} fill={C.grid} fillOpacity={0.5} />
          <rect x={K.x + 18} y={K.y + 38} width={((K.w - 36) * used) / cacheSize} height={10} rx={5} fill={C.teal} />
          <text x={cx(K)} y={K.y + 66} textAnchor="middle" fontSize={12} fill={C.muted}>
            {used} / {cacheSize} keys
          </text>
          <text x={cx(K)} y={K.y + 82} textAnchor="middle" fontSize={12} fill={C.green}>
            {frame ? `${Math.round(frame.hitRate * 100)}% hits` : "starts empty"}
          </text>
          {/* Hits go straight back to the users. */}
          <path d={L.back} fill="none" stroke={C.green} strokeWidth={1.6} markerEnd={`url(#td-green-${id})`} />
          <text x={L.hitLabel[0]} y={L.hitLabel[1]} textAnchor={L === WIDE ? "middle" : "start"} fontSize={12} fill={C.green}>
            {hits === null ? "hits: ~1 ms" : `${hits} hits/s`}
          </text>
        </>
      )}

      {/* Misses to the database */}
      <path d={L.toDb} stroke={C.amber} strokeWidth={1.6} markerEnd={`url(#td-amber-${id})`} />
      <text x={L.missLabel[0]} y={L.missLabel[1]} textAnchor={L === WIDE ? "middle" : "start"} fontSize={12} fill={C.amber}>
        {misses === null ? "misses" : L === WIDE ? `${misses}/s` : `${misses} misses/s`}
      </text>
      {L === WIDE && misses !== null && (
        <text x={L.missLabel[0]} y={L.missLabel[1] + 28} textAnchor="middle" fontSize={11} fill={C.amber}>
          misses
        </text>
      )}

      {/* Database */}
      <rect x={D.x} y={D.y} width={D.w} height={D.h} rx={12} fill={overloaded ? C.red : C.violet} fillOpacity={0.1} stroke={overloaded ? C.red : C.violet} strokeWidth={1.5} />
      <text x={cx(D)} y={D.y + 22} textAnchor="middle" fontSize={14} fontWeight={600} fill={C.fg}>
        Database
      </text>
      <text x={D.x + 14} y={D.y + 46} fontSize={11} fill={C.muted}>
        workers
      </text>
      {Array.from({ length: DB_WORKERS }, (_, i) => (
        <rect key={i} x={workersX + i * 30} y={D.y + 34} width={22} height={18} rx={4} fill={i < busyWorkers ? C.violet : "none"} fillOpacity={0.7} stroke={C.violet} />
      ))}
      <text x={D.x + 14} y={D.y + 76} fontSize={11} fill={C.muted}>
        queue
      </text>
      {Array.from({ length: dots }, (_, i) => (
        <circle key={i} cx={workersX + 2 + (i % 15) * 8} cy={D.y + 72 + Math.floor(i / 15) * 9} r={3} fill={overloaded ? C.red : C.amber} />
      ))}
      <text x={cx(D)} y={D.y + D.h - 14} textAnchor="middle" fontSize={12} fill={overloaded ? C.redText : C.muted}>
        {frame ? `${queue.toLocaleString()} waiting${queue > dots ? ` (${dots} shown)` : ""}` : "~20 ms a query, 4 at a time"}
      </text>
    </svg>
  );
};
