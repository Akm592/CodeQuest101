// Interactive parts of the Embeddings page: the lookup table, the similarity
// grid, the cosine explorer, the analogy bars and the map of real vectors.

import * as React from "react";

import { cosineSimilarity, DIMS, type Neighbour, type RealPoint, TOY } from "../../../lib/ml/embeddings";
import { cn } from "../../../lib/utils";
import { C } from "../colors";
import { Plot } from "../shared";
import { GROUP_COLOR, TOPIC_COLOR } from "./embeddingColors";


/** Text on a filled cell: white on strong fills in light mode, where the fill is dark. */
const cellText = (v: number) => (Math.abs(v) > 0.5 ? "text-white dark:text-foreground" : "text-foreground");
const cellBg = (v: number, tone = C.teal) => (v === 0 ? "transparent" : `color-mix(in srgb, ${v > 0 ? tone : C.red} ${Math.round(Math.min(1, Math.abs(v)) * 75)}%, transparent)`);

// ---------------------------------------------------------------------------

/** The embedding table: one row per word, one column per (named) dimension. */
export const LookupTable: React.FC<{ selected: string; onSelect: (w: string) => void }> = ({ selected, onSelect }) => (
  <div className="overflow-x-auto">
    <table className="border-separate border-spacing-[3px] text-xs">
      <thead>
        <tr>
          <th className="px-1 text-left font-normal text-muted-foreground">id</th>
          <th className="px-1 text-left font-normal text-muted-foreground">word</th>
          {DIMS.map((d) => (
            <th key={d} className="px-1 text-center font-normal text-muted-foreground">
              {d}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {TOY.map((t, i) => {
          const on = t.word === selected;
          return (
            <tr key={t.word} onClick={() => onSelect(t.word)} className={cn("cursor-pointer transition-opacity", !on && "opacity-60 hover:opacity-100")}>
              <td className="px-1 font-mono text-muted-foreground">{i}</td>
              <td className="px-1">
                <button type="button" onClick={() => onSelect(t.word)} aria-pressed={on} className={cn("rounded px-1.5 py-0.5 text-left", on ? "bg-ink/[0.12] font-semibold text-foreground" : "text-foreground")} style={{ color: on ? undefined : GROUP_COLOR[t.group] }}>
                  {t.word}
                </button>
              </td>
              {t.v.map((v, j) => (
                <td key={j} className={cn("min-w-[3.4rem] rounded px-1.5 py-1 text-center font-mono tabular-nums", cellText(v), on && "ring-1 ring-foreground/50")} style={{ background: cellBg(v) }}>
                  {v.toFixed(1)}
                </td>
              ))}
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

// ---------------------------------------------------------------------------

/** Cosine similarity between every pair of toy words. Groups show up as bright blocks. */
export const SimilarityGrid: React.FC<{ highlight?: string }> = ({ highlight }) => {
  const cell = 22;
  return (
    <div className="overflow-x-auto">
      <div className="inline-grid" style={{ gridTemplateColumns: `4.5rem repeat(${TOY.length}, ${cell}px)`, gap: 2 }} role="img" aria-label="Cosine similarity between every pair of words; words in the same group form bright blocks">
        <span />
        {TOY.map((t) => (
          <span key={t.word} className="flex h-14 items-end justify-center text-[10px] text-muted-foreground" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>
            {t.word}
          </span>
        ))}
        {TOY.map((a) => (
          <React.Fragment key={a.word}>
            <span className={cn("flex items-center justify-end pr-1.5 text-[11px]", a.word === highlight ? "font-semibold text-foreground" : "text-muted-foreground")}>{a.word}</span>
            {TOY.map((b) => {
              const s = cosineSimilarity(a.v, b.v);
              return (
                <span
                  key={b.word}
                  title={`${a.word} · ${b.word}: ${s.toFixed(3)}`}
                  className={cn("rounded-[3px]", highlight && a.word !== highlight && "opacity-40")}
                  style={{ height: cell, background: `color-mix(in srgb, ${C.violet} ${Math.round(Math.max(0, s) * 85)}%, transparent)`, outline: "1px solid hsl(var(--border) / 0.4)" }}
                />
              );
            })}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------

/** Ranked neighbours as bars; a null score is one not compared yet. */
export const NeighbourBars: React.FC<{ items: (Omit<Neighbour, "score"> & { score: number | null })[]; current?: string }> = ({ items, current }) => (
  <ul className="space-y-1">
    {items.map((n) => {
      const g = TOY.find((t) => t.word === n.word)!.group;
      return (
        <li key={n.word} className={cn("grid grid-cols-[4.5rem_minmax(0,1fr)_3rem] items-center gap-2 text-xs transition-opacity", current && current !== n.word && "opacity-70")}>
          <span className={cn("truncate", n.word === current ? "font-semibold text-foreground" : "")} style={{ color: n.word === current ? undefined : GROUP_COLOR[g] }}>
            {n.word}
          </span>
          <span className="h-2.5 overflow-hidden rounded-full bg-ink/[0.06]">
            <span className="block h-full rounded-full transition-all duration-300" style={{ width: `${Math.max(0, n.score ?? 0) * 100}%`, background: GROUP_COLOR[g] }} />
          </span>
          <span className="text-right font-mono tabular-nums text-foreground">{n.score === null ? "?" : n.score.toFixed(2)}</span>
        </li>
      );
    })}
  </ul>
);

// ---------------------------------------------------------------------------

/** Two arrows you can turn and stretch: cosine follows the angle only. */
export const CosineExplorer: React.FC<{ angleA: number; angleB: number; lenA: number; lenB: number }> = ({ angleA, angleB, lenA, lenB }) => {
  const rad = (d: number) => (d * Math.PI) / 180;
  const a = [lenA * Math.cos(rad(angleA)), lenA * Math.sin(rad(angleA))];
  const b = [lenB * Math.cos(rad(angleB)), lenB * Math.sin(rad(angleB))];
  return (
    <Plot xDomain={[-2.2, 2.2]} yDomain={[-2.2, 2.2]} width={300} height={300} ticks={[-2, -1, 0, 1, 2]} label={`Two vectors at ${Math.abs(angleA - angleB)} degrees apart`}>
      {(s) => (
        <>
          <defs>
            {[C.teal, C.amber].map((c, i) => (
              <marker key={i} id={`cos-${i}`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
                <path d="M0,0 L10,5 L0,10 z" fill={c} />
              </marker>
            ))}
          </defs>
          <circle cx={s.x(0)} cy={s.y(0)} r={s.x(1) - s.x(0)} fill="none" stroke={C.grid} strokeDasharray="3 4" />
          <line x1={s.x(0)} y1={s.y(0)} x2={s.x(a[0])} y2={s.y(a[1])} stroke={C.teal} strokeWidth={3} markerEnd="url(#cos-0)" />
          <line x1={s.x(0)} y1={s.y(0)} x2={s.x(b[0])} y2={s.y(b[1])} stroke={C.amber} strokeWidth={3} markerEnd="url(#cos-1)" />
          <text x={s.x(a[0] * 1.08)} y={s.y(a[1] * 1.08)} fontSize={13} fontWeight={600} fill={C.teal} textAnchor="middle">a</text>
          <text x={s.x(b[0] * 1.08)} y={s.y(b[1] * 1.08)} fontSize={13} fontWeight={600} fill={C.amber} textAnchor="middle">b</text>
        </>
      )}
    </Plot>
  );
};

// ---------------------------------------------------------------------------

/** A vector as a row of bars over the named dimensions. */
export const VectorBars: React.FC<{ label: React.ReactNode; v: number[]; tone?: string }> = ({ label, v, tone = C.teal }) => (
  <div className="grid grid-cols-[6.5rem_minmax(0,1fr)] items-center gap-2">
    <span className="text-right text-sm text-foreground">{label}</span>
    <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${v.length}, minmax(0, 1fr))` }}>
      {v.map((x, i) => (
        <span key={i} title={`${DIMS[i]}: ${x.toFixed(2)}`} className={cn("flex h-7 items-center justify-center rounded font-mono text-[11px] tabular-nums", cellText(x))} style={{ background: cellBg(x, tone), outline: "1px solid hsl(var(--border) / 0.5)" }}>
          {Math.abs(x) < 0.005 ? "0" : x.toFixed(1)}
        </span>
      ))}
    </div>
  </div>
);

// ---------------------------------------------------------------------------


/** Real 384-number vectors, flattened to 2-D. Lines join the chosen question to its closest passages. */
export const RealMap: React.FC<{ points: (RealPoint & { xy: [number, number] })[]; question: string; top: string[] }> = ({ points, question, top }) => {
  const xs = points.map((p) => p.xy[0]);
  const ys = points.map((p) => p.xy[1]);
  const pad = 0.12;
  const xd: [number, number] = [Math.min(...xs) - pad, Math.max(...xs) + pad];
  const yd: [number, number] = [Math.min(...ys) - pad, Math.max(...ys) + pad];
  const q = points.find((p) => p.id === question);
  return (
    <Plot xDomain={xd} yDomain={yd} width={520} height={400} label="Handbook passages and questions as points: the first two principal components of their 384-number MiniLM vectors">
      {(s) => (
        <>
          {q &&
            points
              .filter((p) => top.includes(p.id))
              .map((p) => <line key={p.id} x1={s.x(q.xy[0])} y1={s.y(q.xy[1])} x2={s.x(p.xy[0])} y2={s.y(p.xy[1])} stroke={C.fg} strokeOpacity={0.5} strokeDasharray="4 3" />)}
          {points
            .filter((p) => p.kind === "passage")
            .map((p) => (
              <circle key={p.id} cx={s.x(p.xy[0])} cy={s.y(p.xy[1])} r={top.includes(p.id) ? 9 : 7} fill={TOPIC_COLOR[p.topic]} fillOpacity={0.85} stroke={top.includes(p.id) ? C.fg : "hsl(var(--background))"} strokeWidth={top.includes(p.id) ? 2 : 1}>
                <title>{p.text}</title>
              </circle>
            ))}
          {points
            .filter((p) => p.kind === "question")
            .map((p) => {
              const on = p.id === question;
              const [x, y] = [s.x(p.xy[0]), s.y(p.xy[1])];
              const r = on ? 10 : 7;
              const star = Array.from({ length: 10 }, (_, i) => {
                const a = (Math.PI / 5) * i - Math.PI / 2;
                const rr = i % 2 ? r * 0.45 : r;
                return `${x + rr * Math.cos(a)},${y + rr * Math.sin(a)}`;
              }).join(" ");
              return (
                <polygon key={p.id} points={star} fill={on ? C.fg : "transparent"} stroke={C.fg} strokeOpacity={on ? 1 : 0.5} strokeWidth={1.3}>
                  <title>{p.text}</title>
                </polygon>
              );
            })}
        </>
      )}
    </Plot>
  );
};
