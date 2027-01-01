// One frozen network, two adapters trained earlier: plug one in, swap, or unplug.

import * as React from "react";

import { accuracy, netSize, plugIn, samples, TASKS, type TaskId, trained } from "../../../lib/ml/lora";
import { BASE, NEW_ADAPTER, THIRD_ADAPTER } from "../../../lib/ml/loraWeights";
import { Surface } from "../../ui/surface";
import { C } from "../colors";
import { Segmented, Stat } from "../shared";
import { pct, ScoreBar, TaskMap } from "./parts";

const IDS: TaskId[] = ["old", "new", "third"];
const TESTS = IDS.map((id, i) => samples(id, 500, 21 + i));
const NETS: Record<TaskId, ReturnType<typeof plugIn>> = { old: BASE, new: plugIn(BASE, NEW_ADAPTER), third: plugIn(BASE, THIRD_ADAPTER) };
const ADAPTER_SIZE = trained({ kind: "lora", rank: 2 });
const SAY: Record<TaskId, string> = {
  old: "Nothing is plugged in, so this is the original network, exactly. Its numbers were never changed.",
  new: "The first adapter is in. The network now does the new task, and has lost the old one for as long as it stays plugged in.",
  third: "A different adapter, the same frozen network underneath. Swapping took no training at all.",
};

export const AdapterDemo: React.FC = () => {
  const [plugged, setPlugged] = React.useState<TaskId>("new");
  const net = NETS[plugged];
  const scores = TESTS.map((t) => accuracy(net, t));
  return (
    <Surface variant="card" radius="2xl" className="space-y-5 p-4 sm:p-5">
      <Segmented
        label="Adapter plugged in"
        value={plugged}
        onChange={setPlugged}
        options={[
          { value: "old", label: "None" },
          { value: "new", label: "New task" },
          { value: "third", label: "Another task" },
        ]}
      />
      <div className="grid items-center gap-6 sm:grid-cols-2">
        <div className="mx-auto w-full max-w-sm">
          <TaskMap net={net} task={plugged} label={`The network with ${plugged === "old" ? "no adapter" : `the “${TASKS[plugged].label}” adapter`}: ${IDS.map((id, i) => `${TASKS[id].label} ${pct(scores[i])}`).join(", ")}`} />
        </div>
        <div className="min-w-0 space-y-4">
          <div className="space-y-1.5">
            {IDS.map((id, i) => (
              <ScoreBar key={id} label={TASKS[id].label} value={scores[i]} strong={id === plugged} />
            ))}
          </div>
          <p className="min-h-[4rem] text-sm leading-relaxed text-foreground" aria-live="polite">
            {SAY[plugged]}
          </p>
        </div>
      </div>
      <dl className="grid gap-2 sm:grid-cols-3">
        <Stat label="The frozen network" value={netSize(BASE)} />
        <Stat label="Each adapter" value={ADAPTER_SIZE} tone={C.teal} />
        <Stat label="Three separate networks instead" value={(netSize(BASE) * 3).toLocaleString("en-US")} />
      </dl>
      <p className="text-sm leading-relaxed text-muted-foreground">
        The colours show the network's answer, and the dashed line is the right one. All three skills fit in {netSize(BASE) + 2 * ADAPTER_SIZE} numbers. Real services do the same: one large model in memory and a small adapter for each
        customer or job. Or you can add B × A into W for good, which the paper calls merging. Then the model runs exactly as fast as before, but it does only that one job.
      </p>
    </Surface>
  );
};
