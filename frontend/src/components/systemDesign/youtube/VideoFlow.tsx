// The video stepper: fourteen hops from Priya's phone, through upload,
// storage, processing and an edge cache, to Kabir's phone, with what each of
// them sees and where the video's files are.

import * as React from "react";

import type { AlgorithmPlayer } from "../../../hooks/useAlgorithmPlayer";
import { HOPS, LANES, STATUS_TEXT, type VideoStep, WALK_VERSIONS } from "../../../lib/sysdesign/youtube";
import { cn } from "../../../lib/utils";
import { C } from "../../ml/colors";
import { SectionTitle } from "../../ml/mathBlocks";
import { Surface } from "../../ui/surface";
import VisualizerControls from "../../Visualizer/VisualizerControls";

const LANE_COLOR = [C.sky, C.teal, C.amber, C.teal, C.teal, C.green];
const ROW = 40;
const SPAN = 100 / LANES.length;
/** The centre of a lane, in percent of the width. */
const laneX = (i: number) => SPAN / 2 + i * SPAN;

const Diagram: React.FC<{ sent: number; onSeek: (i: number) => void }> = ({ sent, onSeek }) => (
  <div>
    <div className="grid grid-cols-6 gap-1 text-center sm:gap-2" aria-hidden="true">
      {LANES.map((name, i) => (
        <span
          key={name}
          className={cn(
            "grid place-items-center rounded-lg border-[1.5px] px-0.5 py-2 text-[11px] font-semibold leading-tight text-foreground sm:text-[13px]",
            i > 0 && i < 5 && "bg-primary/15",
          )}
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
            <li key={i} className="absolute" style={{ top: i * ROW, height: ROW, left: `${laneX(Math.min(h.from, h.to))}%`, width: `${Math.abs(h.to - h.from) * SPAN}%` }}>
              <button
                type="button"
                onClick={() => onSeek(i)}
                aria-current={now ? "step" : undefined}
                aria-label={`Hop ${i + 1}, ${LANES[h.from]} to ${LANES[h.to]}: ${h.label}${done ? "" : ", not made yet"}`}
                className="block h-full w-full rounded-md hover:bg-ink/[0.05]"
              >
                {done && (
                  <span className="absolute bottom-[15px] left-1/2 -translate-x-1/2 whitespace-nowrap text-center text-[10.5px] leading-[1.1] sm:text-xs" style={{ color }}>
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

const Row: React.FC<{ label: string; value: string; color: string }> = ({ label, value, color }) => (
  <li className="flex items-center justify-between gap-3">
    <span className="text-muted-foreground">{label}</span>
    <span className="flex items-center gap-2 font-semibold" style={{ color }}>
      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ background: color }} />
      {value}
    </span>
  </li>
);

const State: React.FC<{ step: VideoStep | null }> = ({ step }) => {
  const status = step?.status ?? "draft";
  const files = step?.files ?? 0;
  return (
    <Surface variant="card" radius="2xl" className="space-y-3 p-4">
      <h3 className="font-semibold text-foreground">What they see</h3>
      <ul className="space-y-1.5 text-sm">
        <Row label="Priya" value={STATUS_TEXT[status]} color={status === "live" ? C.green : status === "draft" ? C.muted : C.amber} />
        <Row label="Kabir" value={step?.playing ? `Playing, ${step.playing}` : status === "live" ? "Can press play" : "Nothing yet"} color={step?.playing ? C.green : C.muted} />
      </ul>
      <h3 className="pt-1 font-semibold text-foreground">Where the video is</h3>
      <ul className="space-y-1.5 text-sm">
        <Row label="In storage" value={files === 0 ? "nothing yet" : files === 1 ? "the original" : `original + ${WALK_VERSIONS} versions`} color={files ? C.green : C.muted} />
        <Row label="In the cache near Kabir" value={step?.cached ? "yes" : "no"} color={step?.cached ? C.green : C.muted} />
      </ul>
    </Surface>
  );
};

const VideoFlow: React.FC<{ player: AlgorithmPlayer<VideoStep> }> = ({ player }) => {
  const step = player.current;
  const hop = step ? HOPS[step.sent - 1] : null;
  return (
    <section aria-labelledby="yt-flow-title" className="space-y-4">
      <SectionTitle id="yt-flow-title" kicker="Step by step" title="One video, from upload to play">
        <p>Priya uploads a 2 GB video from her phone. Kabir, in another city, watches it. Follow it through the system, and watch what each of them sees.</p>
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
              <h3 className="font-semibold text-foreground">{hop ? hop.title : "Priya taps Upload"}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{hop ? hop.why : "A 2 GB video, on a phone connection. Press Start or Step to make the first hop."}</p>
            </div>
          </Surface>
          <State step={step} />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        The resumable upload, the copyright check, the encoding chips, the caches inside internet providers and the chunked streaming are all published by YouTube or Google. How the jobs are
        split and where files are stored (hops 4, 7 and 8) show the usual design; YouTube hasn't published those details.
      </p>
    </section>
  );
};

export default VideoFlow;
