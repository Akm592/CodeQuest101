// Three ways to make the cache smaller, and what each one costs.

import * as React from "react";

import { cacheGB } from "../../../lib/ml/kvCache";
import { C } from "../colors";
import { Segmented, Stat } from "../shared";

const SHAPE = { layers: 32, kvHeads: 32, headDim: 128 };
const LENGTH = 8192;
const HEADS = [
  { value: 32, label: "One each", drawn: 8, say: "Every attention head has its own keys and values. This is the original design, and the largest." },
  { value: 8, label: "Groups of 4", drawn: 2, say: "Four heads share one set of keys and values. The authors got quality close to the original, at nearly the speed of full sharing. Llama 3.1 8B is built this way." },
  { value: 1, label: "All share one", drawn: 1, say: "All 32 heads share one set. This is the smallest and fastest, but the answers can get a little worse." },
];
const BITS = [
  { value: 16, label: "16 bits", say: "Each number is stored in full." },
  { value: 4, label: "4 bits", say: "Each number is rounded to one of 16 levels." },
  { value: 2, label: "2 bits", say: "Only 4 levels are left. The KIVI paper still kept almost the same quality, by rounding keys and values in different ways. It needs a little extra room for the scales, which isn't counted here." },
];
const KEEP = [
  { value: LENGTH, label: "Everything", say: "Every word stays in the cache." },
  { value: 2048, label: "Start + recent", say: "Only the first 4 words and the latest ones stay. Keeping only the latest breaks the model, because it leans on the first few words. Whatever was dropped is forgotten." },
];
const QUERY_X = (i: number) => 24 + i * 44;

export const ShrinkDemo: React.FC = () => {
  const [heads, setHeads] = React.useState(32);
  const [bits, setBits] = React.useState(16);
  const [keep, setKeep] = React.useState(LENGTH);
  const h = HEADS.find((o) => o.value === heads) ?? HEADS[0];
  const b = BITS.find((o) => o.value === bits) ?? BITS[0];
  const k = KEEP.find((o) => o.value === keep) ?? KEEP[0];
  const full = cacheGB(SHAPE, LENGTH);
  const size = cacheGB({ ...SHAPE, kvHeads: heads }, keep, bits);
  const shareX = (g: number) => {
    const per = 8 / h.drawn;
    return (QUERY_X(g * per) + QUERY_X(g * per + per - 1)) / 2;
  };
  const show = (v: number) => (v < 1 ? `${Math.round(v * 1000)} MB` : `${v.toFixed(1)} GB`);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-x-8 gap-y-4">
        <Segmented label="Keys and values for the heads" value={heads} onChange={setHeads} options={HEADS} />
        <Segmented label="Precision" value={bits} onChange={setBits} options={BITS} />
        <Segmented label="Words kept" value={keep} onChange={setKeep} options={KEEP} />
      </div>
      <svg viewBox="0 0 356 118" className="mx-auto block h-auto w-full max-w-lg" role="img" aria-label={`8 query heads ${h.drawn === 8 ? "with a set of keys and values each" : `sharing ${h.drawn} ${h.drawn === 1 ? "set" : "sets"} of keys and values`}`}>
        {Array.from({ length: 8 }, (_, i) => (
          <g key={i}>
            <path d={`M${QUERY_X(i)},36 L${shareX(Math.floor(i / (8 / h.drawn)))},84`} stroke={C.muted} strokeWidth={1.5} />
            <circle cx={QUERY_X(i)} cy={24} r={13} fill={C.sky} fillOpacity={0.3} stroke={C.sky} strokeWidth={1.5} />
            <text x={QUERY_X(i)} y={28.5} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
              Q
            </text>
          </g>
        ))}
        {Array.from({ length: h.drawn }, (_, g) => (
          <g key={g}>
            <rect x={shareX(g) - 19} y={84} width={38} height={28} rx={6} fill={C.teal} fillOpacity={0.3} stroke={C.teal} strokeWidth={1.5} />
            <text x={shareX(g)} y={103} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
              K V
            </text>
          </g>
        ))}
      </svg>
      <p className="text-xs text-muted-foreground">Drawn with 8 of the 32 heads.</p>
      <div className="space-y-2" aria-live="polite">
        <div className="h-4 overflow-hidden rounded-full bg-ink/[0.06]" aria-hidden="true">
          <div className="h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${Math.max(0.6, (size / full) * 100)}%`, background: C.teal }} />
        </div>
        <dl className="grid gap-2 sm:grid-cols-2">
          <Stat label="Cache for one person, after 8,192 words" value={show(size)} tone={C.teal} />
          <Stat label="Compared with the original" value={size === full ? "The same" : `${Math.round(full / size)}× smaller`} />
        </dl>
      </div>
      <ul className="max-w-3xl space-y-2 text-sm leading-relaxed text-muted-foreground">
        {[
          ["Heads", h.say],
          ["Precision", b.say],
          ["Words kept", k.say],
        ].map(([name, say]) => (
          <li key={name}>
            <strong className="text-foreground">{name}:</strong> {say}
          </li>
        ))}
      </ul>
    </div>
  );
};
