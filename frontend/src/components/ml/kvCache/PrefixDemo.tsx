// Two requests that start the same: which words can come from the cache.

import * as React from "react";

import { BLOCK, PAIRS, reusedTokens } from "../../../lib/ml/kvCache";
import { cn } from "../../../lib/utils";
import { Segmented, Stat } from "../shared";

const Blocks: React.FC<{ words: string[]; reused: number; first?: boolean }> = ({ words, reused, first }) => (
  <ol className="flex flex-wrap gap-2">
    {Array.from({ length: Math.ceil(words.length / BLOCK) }, (_, b) => {
      const hit = (b + 1) * BLOCK <= reused;
      return (
        <li
          key={b}
          className={cn(
            "rounded-lg border-2 px-2.5 py-1.5 text-sm text-foreground",
            first ? "border-ink/15 bg-ink/[0.03]" : hit ? "border-viz-current bg-viz-current/20" : "border-viz-compare bg-viz-compare/20",
          )}
        >
          {words.slice(b * BLOCK, (b + 1) * BLOCK).join(" ")}
          {!first && <span className="sr-only">{hit ? " (from the cache)" : " (has to be read)"}</span>}
        </li>
      );
    })}
  </ol>
);

export const PrefixDemo: React.FC = () => {
  const [id, setId] = React.useState("question");
  const pair = PAIRS.find((p) => p.id === id) ?? PAIRS[0];
  const reused = reusedTokens(pair.first, pair.next);
  return (
    <div className="space-y-5">
      <Segmented label="What changes in the second request" value={id} onChange={setId} options={PAIRS.map((r) => ({ value: r.id, label: r.label }))} />
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-muted-foreground">First request, now in the cache</h3>
        <Blocks words={pair.first} reused={0} first />
      </div>
      <div className="space-y-2">
        <h3 className="text-sm font-medium text-muted-foreground">Second request</h3>
        <Blocks words={pair.next} reused={reused} />
      </div>
      <dl className="grid gap-2 sm:grid-cols-2" aria-live="polite">
        <Stat label="Words from the cache" value={reused} tone={reused ? "hsl(var(--viz-current))" : undefined} />
        <Stat label="Words to read" value={pair.next.length - reused} />
      </dl>
      <p className="min-h-[3rem] max-w-3xl text-sm leading-relaxed text-foreground" role="status">
        {pair.say}
      </p>
      <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
        Words are matched in whole blocks, {BLOCK} here. So put what never changes first, and what changes last. Many AI services offer this, and charge less for the reused part.
      </p>
    </div>
  );
};
