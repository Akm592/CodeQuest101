import React from 'react';
import { ArrowRight, Route } from 'lucide-react';
import { Link } from 'react-router-dom';

import { NEETCODE_PATH } from '../../lib/learningPath';
import { catalogStats } from './catalog';
import { HeroDemo } from './HeroDemo';

// Left: the promise. Right: the product, running. The stats are counted from
// the catalogue (see ./catalog.tsx) and set as a quiet ledger, not boxed.

const delay = (d: string) => ({ '--d': d }) as React.CSSProperties;

export const HeroSection: React.FC = () => {
  return (
    <section className="graph-paper relative isolate pb-16 pt-28 sm:pt-32 lg:pb-24 lg:pt-40">
      <div className="container mx-auto grid items-center gap-12 px-4 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
        <div>
          <p
            className="rise mb-6 inline-flex items-center gap-3 font-mono text-xs uppercase tracking-[0.2em] text-primary"
            style={delay('0s')}
          >
            <span className="h-px w-10 bg-primary/70" aria-hidden="true" />
            Free · No account needed to start
          </p>

          <h1
            className="rise mb-6 text-4xl font-extrabold leading-[1.02] tracking-[-0.035em] text-foreground sm:text-5xl xl:text-6xl"
            style={delay('0.08s')}
          >
            Algorithm and data structure visualizer
            <span className="block text-balance text-primary">that shows every step.</span>
          </h1>

          <p
            className="rise mb-9 max-w-xl text-lg leading-relaxed text-muted-foreground sm:text-xl"
            style={delay('0.18s')}
          >
            Watch sorting, searching, data structures, coding interview patterns and machine learning run step by step,
            then ask the AI tutor when a step doesn't click.
          </p>

          <div className="rise flex flex-col gap-3 sm:flex-row" style={delay('0.28s')}>
            <Link
              to="/visualizations"
              className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.35),0_8px_24px_-8px_hsl(var(--primary)/0.6)] transition-colors hover:bg-primary/90"
            >
              Browse all visualizers
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
            <Link
              to={NEETCODE_PATH}
              className="glass-pill glass-hover inline-flex h-12 items-center justify-center gap-2 px-7 text-sm font-semibold text-foreground"
            >
              <Route className="h-4 w-4 text-primary" aria-hidden="true" />
              Follow the interview patterns path
            </Link>
          </div>

          <dl
            className="rise mt-12 grid max-w-xl grid-cols-2 gap-y-6 border-t border-ink/10 pt-6 sm:grid-cols-4"
            style={delay('0.45s')}
          >
            {catalogStats
              .filter((stat) => stat.label !== 'Visualizations')
              .map((stat) => (
                <div key={stat.label}>
                  <dd className="font-mono text-3xl font-semibold tracking-tight text-foreground">{stat.value}</dd>
                  <dt className="text-xs text-muted-foreground">{stat.label}</dt>
                </div>
              ))}
          </dl>
        </div>

        <HeroDemo />
      </div>
    </section>
  );
};
