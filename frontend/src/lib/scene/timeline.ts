// Where to draw a timeline: lanes as rows over a time axis, spans as bars.
//
// For scheduling (which process has the CPU when), caches (what is stored
// until when), and anything else that is about intervals of time. The axis is
// fixed over the whole scene, so the picture fills in left to right.

import type { Span, StructureState } from "./types";

const LANE_H = 38;
const TOP = 26; // room for the "now" marker's name
const AXIS = 30;
const PLOT_W = 520;
const MARGIN = 12;

export interface TimelineFrame {
  lanes: string[];
  min: number;
  max: number;
  ticks: number[];
  /** Span labels in first-seen order: the same label keeps one colour. */
  labels: string[];
  labelW: number;
  width: number;
  height: number;
  x: (t: number) => number;
  laneY: (lane: string) => number;
  laneH: number;
}

function step(span: number): number {
  const raw = span / 8;
  const power = 10 ** Math.floor(Math.log10(raw || 1));
  const unit = raw / power;
  return (unit <= 1 ? 1 : unit <= 2 ? 2 : unit <= 5 ? 5 : 10) * power;
}

export function timelineFrame(states: (StructureState | undefined)[]): TimelineFrame {
  const lanes: string[] = [];
  const labels: string[] = [];
  const spans: Span[] = [];
  for (const s of states) {
    for (const lane of s?.items ?? []) if (!lanes.includes(lane)) lanes.push(lane);
    for (const span of s?.spans ?? []) {
      spans.push(span);
      if (span.label && !labels.includes(span.label)) labels.push(span.label);
    }
  }
  const times = [0, ...spans.flatMap((s) => [s.start, s.end])].filter(Number.isFinite);
  const min = Math.min(...times);
  const rawMax = Math.max(...times);
  const tick = step(rawMax - min || 1);
  const max = Math.max(min + tick, Math.ceil(rawMax / tick) * tick);
  const ticks: number[] = [];
  for (let t = Math.ceil(min / tick) * tick; t <= max + tick / 1e6; t += tick) ticks.push(Number(t.toPrecision(10)));
  const labelW = Math.max(40, ...lanes.map((l) => l.length * 7.5 + 14));
  const x = (t: number) => MARGIN + labelW + ((t - min) / (max - min || 1)) * PLOT_W;
  const laneY = (lane: string) => TOP + Math.max(0, lanes.indexOf(lane)) * LANE_H;
  return {
    lanes,
    min,
    max,
    ticks,
    labels,
    labelW,
    width: MARGIN + labelW + PLOT_W + MARGIN + 8,
    height: TOP + lanes.length * LANE_H + AXIS,
    x,
    laneY,
    laneH: LANE_H,
  };
}
