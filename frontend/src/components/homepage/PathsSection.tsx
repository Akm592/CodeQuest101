import React from 'react';
import { ArrowRight, Route } from 'lucide-react';
import { Link } from 'react-router-dom';

import { NEETCODE_PATH } from '../../lib/learningPath';
import { trackPointer } from '../../lib/spotlight';
import { allVisualizations, categories, visualizations } from './catalog';

// Where to start. Titles and category blurbs come from the catalogue; the
// counts are measured from it. The featured cards show each visualizer's own
// catalogue description, unedited.

const FEATURED_PER_CATEGORY = 2;

export const PathsSection: React.FC = () => {
  const featured = categories.flatMap((category) => visualizations[category.key].slice(0, FEATURED_PER_CATEGORY));

  return (
    <section aria-labelledby="start-here" className="relative py-20">
      <div className="container mx-auto px-4">
        <h2 id="start-here" className="scroll-reveal mb-3 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Pick where to start
        </h2>
        <p className="mb-10 max-w-2xl text-lg text-muted-foreground">
          {allVisualizations.length} free visualizers in four areas. Choose a topic and step through it.
        </p>

        <ul className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {categories.map((category) => (
            <li key={category.key} className="scroll-reveal">
              <Link
                to={`/visualizations#directory-${category.key}`}
                className="glass glass-edge glass-hover spotlight flex h-full flex-col rounded-2xl p-6 hover:-translate-y-0.5"
                onPointerMove={trackPointer}
              >
                <span className="mb-4 grid h-11 w-11 place-items-center rounded-xl border border-primary/30 bg-primary/10">
                  {category.icon}
                </span>
                <span className="text-lg font-semibold text-foreground">{category.title}</span>
                <span className="mb-4 text-sm text-muted-foreground">{category.description}</span>
                <span className="mt-auto flex items-center justify-between text-sm font-medium text-primary">
                  {visualizations[category.key].length} visualizers
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <Link
          to={NEETCODE_PATH}
          className="glass glass-edge glass-hover spotlight scroll-reveal mb-16 flex items-center justify-between gap-4 rounded-2xl p-6 hover:-translate-y-0.5"
          onPointerMove={trackPointer}
        >
          <span className="flex items-center gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10">
              <Route className="h-6 w-6 text-primary" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-lg font-semibold text-foreground">NeetCode 150 learning path</span>
              <span className="text-sm text-muted-foreground">
                All {visualizations.interviewPatterns.length} interview patterns, in a guided order.
              </span>
            </span>
          </span>
          <ArrowRight className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
        </Link>

        <h3 className="mb-5 text-xl font-semibold text-foreground">Popular visualizers</h3>
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((viz) => (
            <li key={viz.key} className="scroll-reveal">
              <Link
                to={`/visualize/${viz.key}`}
                className="glass glass-hover spotlight block h-full rounded-2xl p-5 hover:-translate-y-0.5"
                onPointerMove={trackPointer}
              >
                <span className="mb-2 block text-base font-semibold text-foreground">{viz.title}</span>
                <span className="line-clamp-3 text-sm leading-relaxed text-muted-foreground">{viz.description}</span>
              </Link>
            </li>
          ))}
        </ul>

        <div className="mt-8">
          <Link
            to="/visualizations"
            className="glass-pill glass-hover inline-flex h-11 items-center gap-2 px-6 text-sm font-semibold text-primary"
          >
            See all {allVisualizations.length} visualizers
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
  );
};
