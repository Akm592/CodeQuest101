import React from 'react';

// The System Design tile's little picture: requests flow from users through a
// cache to a database. Decorative only, like the other tile art in MiniArt.tsx
// (kept in its own file); the dots only pulse when motion is allowed.

const BOXES: { label: string; tone: string }[] = [
  { label: 'users', tone: 'border-viz-pointer/50 bg-viz-pointer/10 text-viz-pointer' },
  { label: 'cache', tone: 'border-primary/50 bg-primary/10 text-primary' },
  { label: 'db', tone: 'border-viz-visited/50 bg-viz-visited/10 text-viz-visited' },
];

export const SystemArt: React.FC = () => (
  <div className="flex origin-left scale-[0.85] items-center gap-2 sm:scale-100" aria-hidden="true">
    {BOXES.map((box, i) => (
      <React.Fragment key={box.label}>
        <div className={`grid h-10 w-16 shrink-0 place-items-center rounded-lg border font-mono text-xs ${box.tone}`}>{box.label}</div>
        {i < BOXES.length - 1 && (
          <div className="flex shrink-0 items-center gap-1">
            {[0, 1, 2].map((d) => (
              <span
                key={d}
                className="h-1.5 w-1.5 rounded-full bg-primary/70 motion-safe:animate-pulse"
                style={{ animationDelay: `${(i * 3 + d) * 0.2}s` }}
              />
            ))}
          </div>
        )}
      </React.Fragment>
    ))}
  </div>
);
