// One input through a frozen 3 × 3 matrix and a rank-1 adapter, with the numbers.

import * as React from "react";

import { EXAMPLE, type LayerStep } from "../../../lib/ml/lora";
import { C } from "../colors";

const W = 32;
const ROW = 26;
const show = (v: number) => String(Number(v.toFixed(2))).replace("-", "−");

const Block: React.FC<{ x: number; y: number; rows: (number | null)[][]; name: string; color: string; on: boolean; w?: number; below?: boolean }> = ({ x, y, rows, name, color, on, w = W, below }) => (
  <g opacity={on ? 1 : 0.35} className="transition-opacity duration-500 motion-reduce:transition-none">
    <text x={x + (rows[0].length * w) / 2} y={below ? y + rows.length * ROW + 16 : y - 7} textAnchor="middle" fontSize={13} fontWeight={600} fill={C.fg}>
      {name}
    </text>
    {rows.map((row, i) =>
      row.map((v, j) => (
        <g key={`${i}-${j}`}>
          <rect x={x + j * w} y={y + i * ROW} width={w} height={ROW} fill={color} fillOpacity={on ? 0.22 : 0.08} stroke={color} />
          <text x={x + j * w + w / 2} y={y + i * ROW + 17.5} textAnchor="middle" fontSize={13} fill={C.fg}>
            {v === null ? "?" : show(v)}
          </text>
        </g>
      )),
    )}
  </g>
);

const col = (v: number[] | null) => (v ?? [null, null, null]).map((n) => [n]);

export const LayerScene: React.FC<{ step: LayerStep | null }> = ({ step }) => {
  const phase = step?.phase ?? null;
  const at = (...phases: LayerStep["phase"][]) => phase !== null && phases.includes(phase);
  const line = (d: string, on: boolean) => <path d={d} fill="none" stroke={on ? C.fg : C.grid} strokeWidth={on ? 2 : 1.2} markerEnd={on ? "url(#lora-layer-arrow)" : undefined} />;
  return (
    <svg
      viewBox="0 0 420 262"
      className="mx-auto block h-auto w-full max-w-xl"
      role="img"
      aria-label={
        step
          ? `W gives ${step.base.map(show).join(", ")}.${step.squeezed === null ? "" : ` A gives ${show(step.squeezed)}.`}${step.change ? ` B turns that into ${step.change.map(show).join(", ")}.` : ""}${step.out ? ` Together: ${step.out.map(show).join(", ")}.` : ""}`
          : "An input with two paths: the frozen matrix W, and the thin matrices A then B. The results are added"
      }
    >
      <defs>
        <marker id="lora-layer-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto">
          <path d="M0,0 L10,5 L0,10 z" fill={C.fg} />
        </marker>
      </defs>
      {line("M38,120 L70,68", at("frozen"))}
      {line("M38,140 L66,204", at("down"))}
      {line("M170,63 H284", at("frozen"))}
      {line("M164,212 H176", at("down"))}
      {line("M212,212 H230", at("up"))}
      {line("M264,212 H284", at("up"))}
      {line("M329,68 L372,110", at("add"))}
      {line("M329,204 L372,148", at("add"))}
      <Block x={4} y={92} rows={col(EXAMPLE.x)} name="input" color={C.sky} on />
      <Block x={72} y={24} rows={EXAMPLE.w} name="W (frozen)" color={C.idle} on={phase !== "down" && phase !== "up"} />
      <Block x={288} y={24} rows={col(step?.base ?? null)} name="W's answer" color={C.idle} on={at("frozen", "add")} w={40} />
      <Block x={66} y={199} rows={[EXAMPLE.a]} name="A" color={C.violet} on={at("down")} />
      <Block x={179} y={199} rows={[[step?.squeezed ?? null]]} name="1 number" below color={C.violet} on={at("down", "up")} />
      <Block x={233} y={173} rows={col(EXAMPLE.b)} name="B" color={C.teal} on={at("up")} w={30} />
      <Block x={288} y={173} rows={col(step?.change ?? null)} name="change" color={C.teal} on={at("up", "add")} w={40} />
      <Block x={375} y={92} rows={col(step?.out ?? null)} name="output" color={C.green} on={at("add")} w={42} />
      <text x={350} y={138} textAnchor="middle" fontSize={22} fontWeight={700} fill={C.fg} opacity={at("add") ? 1 : 0.35}>
        +
      </text>
    </svg>
  );
};
