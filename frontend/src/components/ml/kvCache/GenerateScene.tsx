// The sentence as columns of words, each with its key and value: made now,
// made again, or taken from the cache.

import * as React from "react";

import { type GenStep, PROMPT, WORDS } from "../../../lib/ml/kvCache";
import { C } from "../colors";

const COL = 44;
const X0 = 4;
const KEY_Y = 92;
const VALUE_Y = 128;
const mid = (i: number) => X0 + i * COL + COL / 2;

type State = "new" | "again" | "cached" | "empty";
const LOOK: Record<State, { color: string; fill: number; dash?: string }> = {
  new: { color: C.amber, fill: 0.3 },
  again: { color: C.red, fill: 0.25, dash: "4 3" },
  cached: { color: C.teal, fill: 0.28 },
  empty: { color: C.grid, fill: 0 },
};

export const GenerateScene: React.FC<{ step: GenStep | null }> = ({ step }) => {
  const seen = step ? step.seen + (step.phase === "write" ? 1 : 0) : PROMPT.length;
  const newest = step ? step.seen - 1 : -1;
  const state = (i: number): State => {
    if (!step || i >= step.seen) return "empty";
    if (step.cached.includes(i)) return "cached";
    return step.again.includes(i) ? "again" : "new";
  };
  const counts = step ? `${step.made.length - step.again.length} made for the first time, ${step.again.length} made again, ${step.cached.length} from the cache` : "nothing made yet";
  const looking = step && (step.phase === "attend" || step.phase === "write");
  return (
    <svg viewBox="0 8 404 142" className="mx-auto block max-w-2xl h-auto w-full" role="img" aria-label={`${WORDS.slice(0, seen).join(" ")}. Keys and values: ${counts}`}>
      {WORDS.map((w, i) => {
        const look = LOOK[state(i)];
        const shown = i < seen;
        return (
          <g key={i}>
            <text x={mid(i)} y={74} textAnchor="middle" fontSize={13.5} fontWeight={i === newest || (step?.phase === "write" && i === seen - 1) ? 700 : 500} fill={shown ? (i < PROMPT.length ? C.fg : C.violet) : "transparent"}>
              {w}
            </text>
            {[KEY_Y, VALUE_Y].map((y, r) => (
              <g key={y}>
                <rect x={mid(i) - 18} y={y - 10} width={36} height={28} rx={6} fill={look.color} fillOpacity={look.fill} stroke={look.color} strokeWidth={1.5} strokeDasharray={look.dash} opacity={shown ? 1 : 0.5} />
                {state(i) !== "empty" && (
                  <text x={mid(i)} y={y + 9} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
                    {r ? "V" : "K"}
                  </text>
                )}
              </g>
            ))}
          </g>
        );
      })}
      {looking &&
        step.weights.map((w, i) =>
          i === newest ? null : (
            <path key={i} d={`M${mid(newest)},58 C${mid(newest)},${30 - (newest - i) * 3} ${mid(i)},${30 - (newest - i) * 3} ${mid(i)},58`} fill="none" stroke={C.sky} strokeWidth={1 + w * 7} strokeOpacity={0.35 + w * 0.65} />
          ),
        )}
    </svg>
  );
};

export const SceneKey: React.FC = () => (
  <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-muted-foreground" aria-label="Colour key">
    {[
      ["Made for the first time", C.amber],
      ["Made again", C.red],
      ["From the cache", C.teal],
    ].map(([label, color]) => (
      <li key={label} className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-sm border-2" style={{ borderColor: color, background: `color-mix(in srgb, ${color} 30%, transparent)` }} aria-hidden="true" />
        {label}
      </li>
    ))}
  </ul>
);
