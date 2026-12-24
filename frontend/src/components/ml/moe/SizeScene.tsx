// The whole model as blocks. More experts means more blocks, while the lit
// part, the work for one word, stays the same size.

import { AnimatePresence, motion } from "framer-motion";
import * as React from "react";

import { modelSize } from "../../../lib/ml/moe";
import { cn } from "../../../lib/utils";
import { Button } from "../../ui/button";
import { useMove } from "./motion";

// Widths are to scale: everything outside the experts is about a quarter of one expert.
const REST = modelSize(0, 0).total;
const REST_WIDTH = REST / (modelSize(1, 1).total - REST);

/** Which experts a word lands on: made up, different for each word, never the same one twice. */
const litExperts = (word: number, experts: number, used: number): number[] =>
  Array.from({ length: experts }, (_, i) => i)
    .sort((a, b) => ((a * 7 + word * 5 + 3) % 17) - ((b * 7 + word * 5 + 3) % 17))
    .slice(0, used);

export const SizeScene: React.FC<{ experts: number; used: number }> = ({ experts, used }) => {
  const [word, setWord] = React.useState(0);
  const move = useMove();
  const lit = litExperts(word, experts, used);
  return (
    <div className="space-y-3">
      <div className="grid min-h-[7.5rem] items-start gap-1 sm:min-h-[8.5rem] sm:gap-1.5" style={{ gridTemplateColumns: `minmax(0, ${REST_WIDTH}fr) minmax(0, 8fr)` }} role="img" aria-label={`${experts} expert blocks, ${used} lit for this word, plus a small block for the rest of the model that is always used`}>
        <div className="h-14 min-w-0 rounded bg-viz-pointer sm:h-16" />
        <div className="grid min-w-0 grid-cols-8 gap-1 sm:gap-1.5">
          <AnimatePresence initial={false} mode="popLayout">
            {Array.from({ length: experts }, (_, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, scale: 0.4 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.4 }}
                transition={move(0.3)}
                className={cn(
                  "grid h-14 min-w-0 place-items-center rounded-md border-2 text-sm font-semibold transition-colors duration-500 motion-reduce:transition-none sm:h-16",
                  lit.includes(i) ? "border-viz-current bg-viz-current text-background" : "border-ink/15 bg-ink/[0.04] text-muted-foreground",
                )}
              >
                {i + 1}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="outline" className="min-h-11 rounded-full px-5" onClick={() => setWord(word + 1)}>
          Send another word
        </Button>
        <p className="min-w-0 flex-1 basis-60 text-sm text-muted-foreground">
          Lit blocks work on this word. The others wait, but they still have to be in memory. Another word may light different ones. The thin strip is
          everything else in the model, always used. Widths are to scale.
        </p>
      </div>
    </div>
  );
};
