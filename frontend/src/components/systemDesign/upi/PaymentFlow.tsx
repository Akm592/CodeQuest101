// The payment stepper: ten messages between five boxes, with the switch in the
// middle, and a running account of where the ₹2,300 is.

import * as React from "react";

import type { AlgorithmPlayer } from "../../../hooks/useAlgorithmPlayer";
import { inr, LANES, MESSAGES, START, TOTAL, type UpiStep } from "../../../lib/sysdesign/upi";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { SectionTitle } from "../../ml/mathBlocks";
import { Surface } from "../../ui/surface";
import VisualizerControls from "../../Visualizer/VisualizerControls";

const LANE_COLOR = [C.sky, C.teal, C.teal, C.teal, C.green];
const ROW = 44;
/** The centre of a lane, in percent of the width. */
const laneX = (i: number) => 10 + i * 20;

const Diagram: React.FC<{ sent: number; onSeek: (i: number) => void }> = ({ sent, onSeek }) => (
  <div>
    <div className="grid grid-cols-5 gap-1 text-center sm:gap-2" aria-hidden="true">
      {LANES.map((name, i) => (
        <span
          key={name}
          className={cn("grid place-items-center rounded-lg border-[1.5px] px-0.5 py-2 text-xs font-semibold leading-tight text-foreground sm:text-[13px]", i === 2 && "bg-primary/15")}
          style={{ borderColor: LANE_COLOR[i] }}
        >
          {name}
        </span>
      ))}
    </div>
    <div className="relative mt-1" style={{ height: MESSAGES.length * ROW + 10 }}>
      {LANES.map((name, i) => (
        <span key={name} aria-hidden="true" className="absolute inset-y-0 border-l border-dashed border-ink/20" style={{ left: `${laneX(i)}%` }} />
      ))}
      <ol aria-label="Messages, in order">
        {MESSAGES.map((m, i) => {
          const done = i < sent;
          const now = i === sent - 1;
          const right = m.to > m.from;
          const color = now ? C.teal : C.muted;
          return (
            <li key={i} className="absolute" style={{ top: i * ROW, height: ROW, left: `${laneX(Math.min(m.from, m.to))}%`, width: `${Math.abs(m.to - m.from) * 20}%` }}>
              <button
                type="button"
                onClick={() => onSeek(i)}
                aria-current={now ? "step" : undefined}
                aria-label={`Message ${i + 1}, ${LANES[m.from]} to ${LANES[m.to]}: ${m.label}${done ? "" : ", not sent yet"}`}
                className="block h-full w-full rounded-md hover:bg-ink/[0.05]"
              >
                {done && (
                  <span className="absolute inset-x-0 bottom-[15px] px-0.5 text-center text-[11px] leading-[1.1] sm:text-xs" style={{ color }}>
                    <span className={cn("box-decoration-clone rounded bg-card px-1", now && "font-bold")}>
                      {i + 1}. {m.label}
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

const Money: React.FC<{ asha: number; ravi: number; between: number }> = ({ asha, ravi, between }) => {
  const rows: [string, number, string][] = [
    ["Asha's account", asha, C.sky],
    ["Taken, not yet given", between, C.amber],
    ["Ravi's account", ravi, C.green],
  ];
  return (
    <Surface variant="card" radius="2xl" className="space-y-3 p-4">
      <h3 className="font-semibold text-foreground">Where the {inr(TOTAL)} is</h3>
      <div className="flex h-3.5 overflow-hidden rounded-full bg-ink/[0.07]" aria-hidden="true">
        {rows.map(([label, n, color]) => (
          <span key={label} className="h-full transition-[width] duration-300 motion-reduce:transition-none" style={{ width: `${(n / TOTAL) * 100}%`, background: color }} />
        ))}
      </div>
      <dl className="text-sm">
        {rows.map(([label, n, color]) => (
          <div key={label} className="flex justify-between gap-3 py-0.5">
            <dt style={{ color }}>{label}</dt>
            <dd className="font-mono font-semibold tabular-nums text-foreground">{inr(n)}</dd>
          </div>
        ))}
        <div className="mt-1.5 flex justify-between gap-3 border-t border-ink/15 pt-1.5 font-semibold text-foreground">
          <dt>Total, always</dt>
          <dd className="font-mono tabular-nums">{inr(asha + ravi + between)}</dd>
        </div>
      </dl>
    </Surface>
  );
};

const PaymentFlow: React.FC<{ player: AlgorithmPlayer<UpiStep> }> = ({ player }) => {
  const step = player.current;
  const msg = step ? MESSAGES[step.sent - 1] : null;
  return (
    <section aria-labelledby="upi-flow-title" className="space-y-4">
      <SectionTitle id="upi-flow-title" kicker="Step by step" title="One payment, ten messages">
        <p>
          Asha has {inr(START.asha)} and scans Ravi's QR code to pay ₹500. Every message passes through the switch in the middle. Watch where the money is.
        </p>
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
              <p className="text-xs text-muted-foreground">{msg ? <>Message {step!.sent} of 10 · <span className="font-mono">{msg.name}</span></> : "Ready"}</p>
              <h3 className="font-semibold text-foreground">{msg ? msg.title : "Asha scans Ravi's code"}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {msg ? msg.why : "The code is only a link with Ravi's UPI ID and the amount in it. Press Start or Step to send the first message."}
              </p>
            </div>
          </Surface>
          <Money asha={step?.asha ?? START.asha} ravi={step?.ravi ?? START.ravi} between={step?.between ?? 0} />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Each message also gets a quick “got it” straight away. The real answer comes later as its own message, which is why a missing answer is possible at all. “App” here means the app
        together with its partner bank.
      </p>
    </section>
  );
};

export default PaymentFlow;
