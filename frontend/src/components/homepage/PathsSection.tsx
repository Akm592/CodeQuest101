import React from 'react';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';

import { NEETCODE_PATH, PATH_STAGES } from '../../lib/learningPath';
import { trackPointer } from '../../lib/spotlight';
import { allVisualizations, categories, type CategoryKey, visualizations } from './catalog';
import { BarsArt, NodesArt, ScatterArt, WindowArt } from './MiniArt';
import { SystemArt } from './SystemArt';
import { SystemDesignKinds } from '../systemDesign/section';

// Where to start, as a bento of unequal tiles, each with its own little
// picture of what that area feels like. Titles and blurbs come from the
// catalogue; counts are measured from it.

const ART: Record<CategoryKey, React.FC> = {
  algorithms: BarsArt,
  dataStructures: NodesArt,
  interviewPatterns: WindowArt,
  machineLearning: ScatterArt,
  systemDesign: SystemArt,
};

// Column spans on a 6-column grid: wide, narrow / narrow, wide.
const SPAN: Record<CategoryKey, string> = {
  algorithms: 'lg:col-span-4',
  dataStructures: 'lg:col-span-2',
  interviewPatterns: 'lg:col-span-2',
  machineLearning: 'lg:col-span-4',
  systemDesign: 'lg:col-span-6',
};

export const PathsSection: React.FC = () => {
  return (
    <section aria-labelledby="start-here" className="relative py-20">
      <div className="container mx-auto px-4">
        <p className="scroll-reveal mb-3 font-mono text-xs uppercase tracking-[0.2em] text-primary">01 / Explore</p>
        <h2 id="start-here" className="scroll-reveal mb-3 text-4xl font-extrabold tracking-[-0.03em] text-foreground sm:text-5xl">
          Pick where to start
        </h2>
        <p className="scroll-reveal mb-10 max-w-2xl text-lg text-muted-foreground">
          {allVisualizations.length} free visualizers in five areas. Choose a topic and step through it.
        </p>

        <ul className="grid gap-4 lg:grid-cols-6">
          {categories.map((category, index) => {
            const Art = ART[category.key];
            return (
              <li key={category.key} className={`scroll-reveal min-w-0 ${SPAN[category.key]}`}>
                <Link
                  to={`/visualizations#directory-${category.key}`}
                  onPointerMove={trackPointer}
                  className="glass glass-edge glass-hover spotlight group flex h-full min-h-[17rem] flex-col rounded-3xl p-6 sm:p-7"
                >
                  <div className="mb-auto flex items-start justify-between gap-4">
                    <div>
                      <span className="font-mono text-xs text-primary">0{index + 1}</span>
                      <h3 className="mt-1 text-2xl font-bold tracking-tight text-foreground">{category.title}</h3>
                      <p className="mt-1 max-w-xs text-sm text-muted-foreground">{category.description}</p>
                    </div>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 text-primary transition-transform group-hover:-rotate-45">
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <div className="my-6 flex min-h-24 min-w-0 items-end overflow-hidden">
                    <Art />
                  </div>
                  {category.key === 'systemDesign' ? (
                    <SystemDesignKinds />
                  ) : (
                    <span className="font-mono text-sm text-primary">{visualizations[category.key].length} visualizer{visualizations[category.key].length === 1 ? '' : 's'}</span>
                  )}
                </Link>
              </li>
            );
          })}
        </ul>

        <Link
          to={NEETCODE_PATH}
          onPointerMove={trackPointer}
          className="glass glass-edge glass-hover spotlight scroll-reveal group mt-4 block rounded-3xl p-6 sm:p-7"
        >
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="font-mono text-xs text-primary">Learning path</span>
              <h3 className="mt-1 text-2xl font-bold tracking-tight text-foreground">Interview patterns, in a guided order</h3>
              <p className="mt-1 text-sm text-muted-foreground">
                All {visualizations.interviewPatterns.length} interview patterns, one stage at a time.
              </p>
            </div>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-white/10 text-primary transition-transform group-hover:-rotate-45">
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>

          <div className="mt-7 flex items-center gap-4 sm:gap-6" aria-hidden="true">
            {PATH_STAGES.map((stage, s) => (
              <div key={stage.id} className="flex items-center gap-1 sm:gap-1.5">
                {stage.keys.map((key, k) => (
                  <span
                    key={key}
                    className="live-dot h-2.5 w-2.5 rounded-full bg-primary sm:h-3 sm:w-3"
                    style={{ animationDelay: `${(s * 5 + k) * 0.12}s` }}
                  />
                ))}
              </div>
            ))}
          </div>
          <div className="mt-3 hidden gap-6 font-mono text-xs text-muted-foreground sm:flex">
            {PATH_STAGES.map((stage, s) => (
              <span key={stage.id}>
                {s + 1} · {stage.title}
              </span>
            ))}
          </div>
        </Link>
      </div>
    </section>
  );
};
