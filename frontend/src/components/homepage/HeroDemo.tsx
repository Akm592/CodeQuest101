import React, { useEffect, useState } from 'react';
import { ArrowRight, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';

import { trackPointer } from '../../lib/spotlight';

// A small working player, the product in miniature: bars sort while the line
// of code that is running lights up, and you can pause, step or scrub it. It
// is a teaser, so it links to the real sorting visualizer.

const START = [5, 2, 8, 1, 9, 3, 7, 4];
const HOLD = 6;

const CODE = [
  'for pass in range(n - 1):',
  '  for i in range(n - 1 - pass):',
  '    if a[i] > a[i + 1]:',
  '      swap(a[i], a[i + 1])',
];

interface Frame {
  values: number[];
  compare: [number, number] | null;
  swapped: boolean;
  settled: number;
  line: number | null;
}

function buildFrames(): Frame[] {
  const a = [...START];
  const frames: Frame[] = [{ values: [...a], compare: null, swapped: false, settled: 0, line: null }];
  for (let pass = 0; pass < a.length - 1; pass++) {
    for (let i = 0; i < a.length - 1 - pass; i++) {
      frames.push({ values: [...a], compare: [i, i + 1], swapped: false, settled: pass, line: 2 });
      if (a[i] > a[i + 1]) {
        [a[i], a[i + 1]] = [a[i + 1], a[i]];
        frames.push({ values: [...a], compare: [i, i + 1], swapped: true, settled: pass, line: 3 });
      }
    }
  }
  const done: Frame = { values: [...a], compare: null, swapped: false, settled: a.length, line: null };
  for (let k = 0; k < HOLD; k++) frames.push(done);
  return frames;
}

const FRAMES = buildFrames();
const LAST = FRAMES.length - 1;

const iconButton =
  'grid h-11 w-11 place-items-center rounded-full text-foreground transition-colors hover:bg-white/10 disabled:opacity-40';

export const HeroDemo: React.FC = () => {
  const reduced = useReducedMotion();
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (reduced || !playing) return;
    const timer = setInterval(() => setStep((s) => (s + 1) % FRAMES.length), 420);
    return () => clearInterval(timer);
  }, [reduced, playing]);

  const at = reduced && playing ? LAST : step;
  const frame = FRAMES[at];
  const n = frame.values.length;
  const go = (to: number) => {
    setPlaying(false);
    setStep(Math.min(LAST, Math.max(0, to)));
  };

  return (
    <div
      className="glass glass-edge spotlight rise rounded-3xl p-4 text-left sm:p-5"
      style={{ '--d': '0.35s' } as React.CSSProperties}
      onPointerMove={trackPointer}
    >
      <div className="mb-4 flex items-center justify-between gap-3 text-xs sm:text-sm">
        <span className="flex items-center gap-2 font-mono text-muted-foreground">
          <span className="live-dot h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
          bubble_sort.py
        </span>
        <Link
          to="/visualize/sortingAlgorithms"
          className="group inline-flex min-h-11 items-center gap-1.5 font-semibold text-primary"
        >
          Open the sorting visualizer
          <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="flex h-36 items-end gap-2 rounded-2xl bg-black/30 px-3 pt-3 sm:h-44" aria-hidden="true">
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

      <pre className="mt-3 overflow-hidden rounded-2xl bg-black/30 p-3 font-mono text-[11px] leading-6 sm:text-xs" aria-hidden="true">
        {CODE.map((text, i) => (
          <div
            key={text}
            className={`-mx-3 whitespace-pre px-3 transition-colors duration-200 ${
              frame.line === i ? 'bg-primary/15 text-foreground shadow-[inset_2px_0_0_hsl(var(--primary))]' : 'text-muted-foreground'
            }`}
          >
            {text}
          </div>
        ))}
      </pre>

      <div className="mt-3 flex items-center gap-1 sm:gap-2">
        <button type="button" aria-label="Previous step" className={iconButton} onClick={() => go(at - 1)} disabled={at === 0}>
          <SkipBack className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label={playing ? 'Pause demo' : 'Play demo'}
          className={`${iconButton} bg-primary text-primary-foreground hover:bg-primary/90`}
          onClick={() => setPlaying((p) => !p)}
        >
          {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
        </button>
        <button type="button" aria-label="Next step" className={iconButton} onClick={() => go(at + 1)} disabled={at === LAST}>
          <SkipForward className="h-4 w-4" />
        </button>
        <input
          type="range"
          min={0}
          max={LAST}
          value={at}
          onChange={(e) => go(Number(e.target.value))}
          aria-label="Scrub through the demo"
          className="mx-2 h-11 min-w-0 flex-1 accent-primary"
        />
        <span className="w-16 shrink-0 text-right font-mono text-xs text-muted-foreground">
          {at}/{LAST}
        </span>
      </div>
    </div>
  );
};
