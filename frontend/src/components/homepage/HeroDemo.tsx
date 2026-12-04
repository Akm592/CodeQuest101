import React, { useEffect, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';

import { trackPointer } from '../../lib/spotlight';

// A decorative loop that shows what a visualizer does: bars compare, swap and
// settle. It is a teaser for the real thing, so it links to it. Purely visual:
// hidden from assistive tech, and a still frame when motion is reduced.

const START = [5, 2, 8, 1, 9, 3, 7, 4];
const HOLD = 6;

interface Frame {
  values: number[];
  compare: [number, number] | null;
  swapped: boolean;
  settled: number;
}

function buildFrames(): Frame[] {
  const a = [...START];
  const frames: Frame[] = [{ values: [...a], compare: null, swapped: false, settled: 0 }];
  for (let pass = 0; pass < a.length - 1; pass++) {
    for (let i = 0; i < a.length - 1 - pass; i++) {
      frames.push({ values: [...a], compare: [i, i + 1], swapped: false, settled: pass });
      if (a[i] > a[i + 1]) {
        [a[i], a[i + 1]] = [a[i + 1], a[i]];
        frames.push({ values: [...a], compare: [i, i + 1], swapped: true, settled: pass });
      }
    }
  }
  const done: Frame = { values: [...a], compare: null, swapped: false, settled: a.length };
  for (let k = 0; k < HOLD; k++) frames.push(done);
  return frames;
}

const FRAMES = buildFrames();

export const HeroDemo: React.FC = () => {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => setStep((s) => (s + 1) % FRAMES.length), 420);
    return () => clearInterval(timer);
  }, [reduced]);

  const frame = FRAMES[reduced ? FRAMES.length - 1 : step];
  const n = frame.values.length;

  return (
    <div
      className="glass glass-edge spotlight rise mx-auto mt-14 max-w-2xl rounded-3xl p-5 text-left sm:p-6"
      style={{ '--d': '0.5s' } as React.CSSProperties}
      onPointerMove={trackPointer}
    >
      <div className="mb-5 flex items-center justify-between gap-4 text-sm">
        <span className="flex items-center gap-2 text-muted-foreground">
          <span className="live-dot h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
          Live preview
        </span>
        <Link
          to="/visualize/sortingAlgorithms"
          className="group inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary"
        >
          Try the sorting visualizer
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex h-32 items-end gap-2 sm:h-36" aria-hidden="true">
        {frame.values.map((value, index) => {
          const comparing = frame.compare?.includes(index) ?? false;
          const settled = index >= n - frame.settled;
          const tone = settled
            ? 'bg-viz-found'
            : comparing
              ? frame.swapped
                ? 'bg-viz-swap'
                : 'bg-viz-compare'
              : 'bg-primary/60';
          return (
            <motion.div
              key={value}
              layout={!reduced}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className={`flex-1 rounded-t-lg transition-colors duration-200 ${tone}`}
              style={{ height: `${value * 10}%` }}
            />
          );
        })}
      </div>
    </div>
  );
};
