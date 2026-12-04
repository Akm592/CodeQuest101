import React from 'react';
import { Link } from 'react-router-dom';

import { allVisualizations } from './catalog';

// Every visualizer, drifting past in two rows. It is a way to feel the breadth
// of the library at a glance; each name is a real link. The second copy of
// each row exists only to make the loop seamless, so it is hidden from
// assistive tech and the tab order.

const ROWS = [allVisualizations.filter((_, i) => i % 2 === 0), allVisualizations.filter((_, i) => i % 2 === 1)];

const Row: React.FC<{ items: typeof allVisualizations; reverse?: boolean; seconds: number }> = ({ items, reverse, seconds }) => (
  <div className="marquee overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
    <div
      className={`marquee-track flex w-max gap-3 ${reverse ? 'reverse' : ''}`}
      style={{ '--t': `${seconds}s` } as React.CSSProperties}
    >
      {[0, 1].map((copy) => (
        <ul key={copy} className="flex shrink-0 gap-3" aria-hidden={copy === 1 || undefined}>
          {items.map((viz) => (
            <li key={viz.key}>
              <Link
                to={`/visualize/${viz.key}`}
                tabIndex={copy === 1 ? -1 : undefined}
                className="glass-pill glass-hover inline-flex h-11 items-center whitespace-nowrap px-5 text-sm font-medium text-foreground"
              >
                {viz.title}
              </Link>
            </li>
          ))}
        </ul>
      ))}
    </div>
  </div>
);

export const Marquee: React.FC = () => (
  <section aria-label="Every visualizer" className="space-y-3 py-6">
    <Row items={ROWS[0]} seconds={80} />
    <Row items={ROWS[1]} seconds={95} reverse />
  </section>
);
