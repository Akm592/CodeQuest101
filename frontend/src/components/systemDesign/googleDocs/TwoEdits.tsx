// The guided example: Google's own "Hello world!", step by step, with changes
// moved to fit each other or used exactly as they were sent.

import * as React from "react";

import type { AlgorithmPlayer } from "../../../hooks/useAlgorithmPlayer";
import { type DocsStep, match, MOVE_OPTIONS, newSession } from "../../../lib/sysdesign/googleDocs";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented } from "../../ml/shared";
import { Surface } from "../../ui/surface";
import VisualizerControls from "../../Visualizer/VisualizerControls";
import { MatchLine, Page, Screen, ServerCard } from "./parts";

const EMPTY = newSession();

const TwoEdits: React.FC<{ player: AlgorithmPlayer<DocsStep>; move: boolean; onMove: (v: boolean) => void }> = ({ player, move, onMove }) => {
  const step = player.current;
  const session = step?.session ?? EMPTY;
  return (
    <section aria-labelledby="gd-two-title" className="space-y-4">
      <SectionTitle id="gd-two-title" kicker="Step by step" title="Watch two edits meet">
        <p>
          Google Docs saves a document as a list of changes, not as finished text. Each change says what happened and where. The trouble is “where”: it moves when someone else types first.
        </p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
        <Segmented label="When a change arrives late" value={move ? "yes" : "no"} options={MOVE_OPTIONS} onChange={(v) => onMove(v === "yes")} />
        <div aria-live="polite" className="min-h-[6.5rem] space-y-1 sm:min-h-[5rem]">
          <p className="text-xs text-muted-foreground">{step ? `Step ${player.index + 1} of ${player.stepCount}` : "Ready"}</p>
          <h3 className="font-semibold text-foreground">{step ? step.title : "Meera and Arjun open an empty document"}</h3>
          <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{step ? step.explanation : "Positions count from 1. Press Start or Step to make the first change."}</p>
        </div>
        <VisualizerControls
          status={player.status}
          onPlay={player.play}
          onPause={player.pause}
          onReset={player.reset}
          onStepForward={player.stepForward}
          onStepBack={player.stepBack}
          delayMs={player.delayMs}
          onDelayChange={player.setDelayMs}
          minDelayMs={1000}
          maxDelayMs={8000}
          stepMs={500}
          stepIndex={player.index}
          stepCount={player.stepCount}
        />
      </Surface>
      <div className="grid gap-4 lg:grid-cols-3">
        <Screen who="meera" browser={session.browsers.meera}>
          <Page text={session.browsers.meera.text} />
        </Screen>
        <ServerCard session={session} className="max-lg:order-3" />
        <Screen who="arjun" browser={session.browsers.arjun}>
          <Page text={session.browsers.arjun.text} />
        </Screen>
      </div>
      <MatchLine match={match(session)} />
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        This is the example Google's engineers used in September 2010, with our names. Moving a change to fit the ones before it is called operational transformation, or OT.
      </p>
    </section>
  );
};

export default TwoEdits;
