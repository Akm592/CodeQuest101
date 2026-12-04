import React from 'react';

// Tiny looping illustrations for the landing tiles. Decorative only: every one
// is aria-hidden, uses the viz palette, and holds still when motion is reduced.

const style = (vars: Record<string, string>) => vars as React.CSSProperties;

const BARS: [string, string, string, string][] = [
  ['0.3', '0.9', '2.2s', '0s'], ['0.5', '1', '2.8s', '-0.6s'], ['0.25', '0.7', '2.4s', '-1.1s'],
  ['0.4', '0.95', '3s', '-0.3s'], ['0.35', '0.8', '2.6s', '-1.7s'], ['0.55', '1', '2.3s', '-0.9s'],
  ['0.3', '0.75', '2.9s', '-1.4s'], ['0.45', '0.9', '2.5s', '-0.2s'], ['0.3', '1', '3.1s', '-1.2s'],
];

export const BarsArt: React.FC = () => (
  <div className="flex h-28 w-full max-w-md items-end gap-1.5" aria-hidden="true">
    {BARS.map(([lo, hi, t, d], i) => (
      <div
        key={i}
        className={`art-bar h-full flex-1 rounded-t-md ${i % 4 === 2 ? 'bg-viz-compare' : 'bg-primary/60'}`}
        style={style({ '--lo': lo, '--hi': hi, '--t': t, '--d': d })}
      />
    ))}
  </div>
);

export const NodesArt: React.FC = () => (
  <div className="relative origin-left scale-[0.85] pt-5 sm:scale-100" aria-hidden="true">
    <span
      className="art-hop absolute left-[18px] top-0 h-2.5 w-2.5 rounded-full bg-viz-pointer"
      style={style({ '--h1': '72px', '--h2': '144px', '--h3': '216px' })}
    />
    <div className="flex items-center gap-4">
      {[0, 1, 2, 3].map((i) => (
        <React.Fragment key={i}>
          <div className="grid h-10 w-14 shrink-0 place-items-center rounded-lg border border-primary/40 bg-primary/10 font-mono text-xs text-primary">
            {[4, 8, 15, 16][i]}
          </div>
          {i < 3 && <div className="-mx-2 h-px w-4 shrink-0 bg-primary/50" />}
        </React.Fragment>
      ))}
    </div>
  </div>
);

export const WindowArt: React.FC = () => (
  <div className="relative w-full" aria-hidden="true">
    <div className="flex gap-1">
      {[3, 1, 4, 1, 5, 9, 2, 6, 5, 3].map((n, i) => (
        <div key={i} className="grid h-10 min-w-0 flex-1 place-items-center rounded-md bg-white/5 font-mono text-xs text-muted-foreground">
          {n}
        </div>
      ))}
    </div>
    <div
      className="art-window absolute -inset-y-1 left-0 w-[calc(40%-2px)] rounded-lg border-2 border-primary bg-primary/10"
      style={style({ '--span': '1.5' })}
    />
  </div>
);

const DOTS: [number, number, 'a' | 'b'][] = [
  [28, 70, 'a'], [44, 58, 'a'], [34, 40, 'a'], [56, 74, 'a'], [20, 52, 'a'], [50, 46, 'a'],
  [128, 28, 'b'], [146, 44, 'b'], [160, 24, 'b'], [138, 58, 'b'], [172, 48, 'b'], [118, 42, 'b'],
];

export const ScatterArt: React.FC = () => (
  <svg viewBox="0 0 200 96" className="h-28 w-full max-w-md" aria-hidden="true">
    {DOTS.map(([x, y, group], i) => (
      <circle
        key={i}
        cx={x}
        cy={y}
        r="4"
        className={`art-drift ${group === 'a' ? 'fill-primary' : 'fill-secondary-bright'}`}
        style={style({ '--dx': `${(i % 3) * 3 - 3}px`, '--dy': `${(i % 2) * 6 - 3}px`, '--t': `${4 + (i % 4)}s`, '--d': `${-i * 0.4}s` })}
      />
    ))}
    <circle cx="38" cy="56" r="9" className="fill-none stroke-primary" strokeWidth="1.5" strokeDasharray="3 3" />
    <circle cx="146" cy="40" r="9" className="fill-none stroke-secondary-bright" strokeWidth="1.5" strokeDasharray="3 3" />
  </svg>
);
