// The message stepper: twelve hops between Asha's phone, two chat servers and
// Ravi's phone and laptop, with Asha's ticks and the copies the server holds.

import * as React from "react";

import type { AlgorithmPlayer } from "../../../hooks/useAlgorithmPlayer";
import { type ChatStep, DEVICES, HOPS, LANES, TICK_TEXT } from "../../../lib/sysdesign/whatsapp";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { SectionTitle } from "../../ml/mathBlocks";
import { Surface } from "../../ui/surface";
import VisualizerControls from "../../Visualizer/VisualizerControls";
import { TickMark } from "./TickMark";

const LANE_COLOR = [C.sky, C.teal, C.teal, C.green, C.green];
const ROW = 40;
const DEVICE_NAMES = ["phone", "laptop"];
/** The centre of a lane, in percent of the width. */
const laneX = (i: number) => 10 + i * 20;

const Diagram: React.FC<{ sent: number; onSeek: (i: number) => void }> = ({ sent, onSeek }) => (
  <div>
    <div className="grid grid-cols-5 gap-1 text-center sm:gap-2" aria-hidden="true">
      {LANES.map((name, i) => (
        <span
          key={name}
          className={cn("grid place-items-center rounded-lg border-[1.5px] px-0.5 py-2 text-xs font-semibold leading-tight text-foreground sm:text-[13px]", (i === 1 || i === 2) && "bg-primary/15")}
          style={{ borderColor: LANE_COLOR[i] }}
        >
          {name}
        </span>
      ))}
    </div>
    <div className="relative mt-1" style={{ height: HOPS.length * ROW + 10 }}>
      {LANES.map((name, i) => (
        <span key={name} aria-hidden="true" className="absolute inset-y-0 border-l border-dashed border-ink/20" style={{ left: `${laneX(i)}%` }} />
      ))}
      <ol aria-label="Hops, in order">
        {HOPS.map((h, i) => {
          const done = i < sent;
          const now = i === sent - 1;
          const right = h.to > h.from;
          const color = now ? C.teal : C.muted;
          return (
            <li key={i} className="absolute" style={{ top: i * ROW, height: ROW, left: `${laneX(Math.min(h.from, h.to))}%`, width: `${Math.abs(h.to - h.from) * 20}%` }}>
              <button
                type="button"
                onClick={() => onSeek(i)}
                aria-current={now ? "step" : undefined}
                aria-label={`Hop ${i + 1}, ${LANES[h.from]} to ${LANES[h.to]}: ${h.label}${done ? "" : ", not made yet"}`}
                className="block h-full w-full rounded-md hover:bg-ink/[0.05]"
              >
                {done && (
                  <span className="absolute inset-x-0 bottom-[15px] px-0.5 text-center text-[11px] leading-[1.1] sm:text-xs" style={{ color }}>
                    <span className={cn("box-decoration-clone rounded bg-card px-1", now && "font-bold")}>
                      {i + 1}. {h.label}
                    </span>
                  </span>
                )}
                <span className={cn("absolute inset-x-[3px] bottom-[9px]", done ? "border-t-2" : "border-t border-dotted border-ink/25")} style={done ? { borderColor: color } : undefined} />
                {done && (
                  <svg width={9} height={12} viewBox="0 0 9 12" aria-hidden="true" className="absolute bottom-[4px]" style={right ? { right: 1 } : { left: 1 }}>
                    <path d={right ? "M0 0l9 6-9 6z" : "M9 0L0 6l9 6z"} fill={color} />
                  </svg>
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </div>
  </div>
);

const State: React.FC<{ step: ChatStep | null }> = ({ step }) => {
  const ticks = step?.ticks ?? "clock";
  const stored = step?.stored ?? 0;
  const delivered = step?.delivered ?? 0;
  // Copies go out phone first, then laptop, and arrive in the same order.
  const copies = DEVICE_NAMES.slice(0, stored + delivered).map((name, i): [string, string] =>
    i < delivered ? [`On Ravi's ${name}`, C.green] : [`For Ravi's ${name}, waiting on the server`, C.amber],
  );
  return (
    <Surface variant="card" radius="2xl" className="space-y-3 p-4">
      <h3 className="font-semibold text-foreground">What Asha sees</h3>
      <div className="flex items-center gap-3 rounded-xl border border-ink/[0.06] bg-well/20 px-3 py-2">
        <span className="rounded-lg bg-viz-found/15 px-3 py-1.5 text-sm text-foreground">Hi</span>
        <TickMark ticks={ticks} />
        <span className="text-sm text-muted-foreground">{TICK_TEXT[ticks]}</span>
      </div>
      <h3 className="pt-1 font-semibold text-foreground">Where the {DEVICES} copies are</h3>
      <ul className="space-y-1 text-sm">
        {copies.length ? (
          copies.map(([label, color], i) => (
            <li key={i} className="flex items-center gap-2">
              <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
              <span style={{ color }}>{label}</span>
            </li>
          ))
        ) : (
          <li className="text-muted-foreground">Not uploaded yet</li>
        )}
      </ul>
      <p className="border-t border-ink/15 pt-2 text-sm font-semibold text-foreground">Kept on the server after delivery: {stored === 0 && delivered === DEVICES ? "nothing" : "only what is waiting"}</p>
    </Surface>
  );
};

const MessageFlow: React.FC<{ player: AlgorithmPlayer<ChatStep> }> = ({ player }) => {
  const step = player.current;
  const hop = step ? HOPS[step.sent - 1] : null;
  return (
    <section aria-labelledby="wa-flow-title" className="space-y-4">
      <SectionTitle id="wa-flow-title" kicker="Step by step" title="One “Hi”, twelve hops">
        <p>Asha writes to Ravi for the first time. Ravi uses WhatsApp on his phone and on a laptop. Watch the ticks, and where the copies are.</p>
      </SectionTitle>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-3 sm:p-5">
          <Diagram sent={step?.sent ?? 0} onSeek={player.seek} />
          <VisualizerControls
            status={player.status}
            onPlay={player.play}
            onPause={player.pause}
            onReset={player.reset}
            onStepForward={player.stepForward}
            onStepBack={player.stepBack}
            delayMs={player.delayMs}
            onDelayChange={player.setDelayMs}
            minDelayMs={500}
            maxDelayMs={4000}
            stepMs={100}
            stepIndex={player.index}
            stepCount={player.stepCount}
          />
        </Surface>
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-20">
          <Surface variant="card" radius="2xl" className="min-h-[11rem] space-y-2 p-4">
            <div aria-live="polite" className="space-y-2">
              <p className="text-xs text-muted-foreground">{hop ? `Hop ${step!.sent} of ${HOPS.length}` : "Ready"}</p>
              <h3 className="font-semibold text-foreground">{hop ? hop.title : "Asha types “Hi”"}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {hop ? hop.why : "Both phones already have an open connection to a chat server. Press Start or Step to make the first hop."}
              </p>
            </div>
          </Surface>
          <State step={step} />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        WhatsApp hasn't published how one chat server finds the one Ravi is connected to (hop 6); that hop shows the usual design. Everything else follows WhatsApp's own encryption paper,
        privacy policy and help pages.
      </p>
    </section>
  );
};

export default MessageFlow;
