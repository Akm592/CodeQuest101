// The same small network fine-tuned two ways, live: every number, or LoRA.

import * as React from "react";

import { accuracy, advance, type Method, type Run, RUN_STEPS, type Sample, samples, startRun, STARTS, TRAIN_POINTS, trained } from "../../../lib/ml/lora";
import { BASE } from "../../../lib/ml/loraWeights";
import { Button } from "../../ui/button";
import { Surface } from "../../ui/surface";
import { C } from "../colors";
import { Segmented, Stat } from "../shared";
import { pct, ScoreBar, TaskMap } from "./parts";

const TEST_OLD = samples("old", 500, 21);
const TEST_NEW = samples("new", 500, 22);
/** Steps in each tick: at most this many, fewer if the device is slow, so buttons still answer. */
const MOST_STEPS = 10;
const TICK_MS = 20;

function tick(runs: Run[], data: Sample[]): Run[] {
  const start = performance.now();
  let next = runs;
  for (let s = 0; s < MOST_STEPS && next[0].step < RUN_STEPS; s += 2) {
    next = next.map((r) => advance(r, data, 2));
    if (performance.now() - start > TICK_MS) break;
  }
  return next;
}

const methods = (rank: number): Method[] => [{ kind: "full" }, { kind: "lora", rank }];
const begin = (rank: number, seed: number) => methods(rank).map((m) => startRun(BASE, m, seed));

export const TrainDemo: React.FC = () => {
  const [rank, setRank] = React.useState(2);
  const [seed, setSeed] = React.useState(1);
  const [runs, setRuns] = React.useState(() => begin(2, 1));
  const [playing, setPlaying] = React.useState(false);
  const data = React.useMemo(() => samples("new", TRAIN_POINTS, 100 + seed), [seed]);
  const done = runs[0].step;
  const finished = done >= RUN_STEPS;
  const active = playing && !finished;

  React.useEffect(() => {
    if (!active) return;
    const id = window.setInterval(() => setRuns((rs) => tick(rs, data)), 60);
    return () => window.clearInterval(id);
  }, [active, data]);

  const restart = (nextRank: number, nextSeed: number, play: boolean) => {
    setRank(nextRank);
    setSeed(nextSeed);
    setRuns(begin(nextRank, nextSeed));
    setPlaying(play);
  };

  const results = React.useMemo(() => runs.map((r) => ({ now: accuracy(r.net, TEST_NEW), old: accuracy(r.net, TEST_OLD) })), [runs]);
  const [full, lora] = results;
  const verdict = finished
    ? `Full fine-tuning changed ${trained({ kind: "full" })} numbers and scores ${pct(full.now)}. LoRA trained ${trained({ kind: "lora", rank })} and scores ${pct(lora.now)}. Both have forgotten much of the old task.`
    : done
      ? "Watch the shading swing round to the dashed line, and the old task's score fall."
      : "The network is good at the old task. The dashed line is a new one, and it gets many points wrong. Press “Fine-tune both”.";

  return (
    <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
      <Segmented label="LoRA rank" value={rank} onChange={(v) => restart(v, seed, false)} options={[1, 2, 4].map((v) => ({ value: v, label: String(v) }))} />
      <div className="flex flex-wrap items-center gap-2">
        <Button className="min-h-11 rounded-full px-5" onClick={() => (finished ? restart(rank, seed, true) : setPlaying(!playing))}>
          {finished ? "Train again" : active ? "Pause" : done ? "Carry on" : "Fine-tune both"}
        </Button>
        <Button variant="outline" className="min-h-11 rounded-full px-5" onClick={() => restart(rank, (seed % STARTS) + 1, false)}>
          New random start
        </Button>
        <p className="text-sm tabular-nums text-muted-foreground">
          Start {seed} · {done} of {RUN_STEPS} training steps
        </p>
      </div>
      <div className="grid gap-6 sm:grid-cols-2">
        {["Full fine-tuning", `LoRA, rank ${rank}`].map((title, i) => (
          <div key={i} className="mx-auto w-full min-w-0 max-w-sm space-y-3">
            <h3 className="font-semibold text-foreground">{title}</h3>
            <TaskMap net={runs[i].net} task="new" label={`${title}: right on ${pct(results[i].now)} of the new task and ${pct(results[i].old)} of the old one`} />
            <div className="space-y-1.5">
              <ScoreBar label="New task" value={results[i].now} strong />
              <ScoreBar label="Old task" value={results[i].old} />
            </div>
            <dl>
              <Stat label="Numbers being trained" value={trained(runs[i].method)} tone={i ? C.teal : undefined} />
            </dl>
          </div>
        ))}
      </div>
      <p className="min-h-[3rem] text-sm text-foreground" role="status">
        {verdict}
      </p>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        The two colours show which side the network puts each point on. The dashed line is the right answer. We ran all {STARTS} random starts. Before any training, the
        network scores 68% on the new task. On average, full fine-tuning took it to about 97%. LoRA reached about 90% at rank 1, 94% at rank 2 and 96% at rank 4.
        LoRA adapts only the middle matrix here. In a real model it is added to many matrices.
      </p>
    </Surface>
  );
};
