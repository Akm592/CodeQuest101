import { ArrowRight, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";

import { PATH_STAGES } from "../lib/learningPath";
import { cn } from "../lib/utils";
import { DoneTick } from "./progress/DoneTick";
import Footer from "./Footer";
import Header from "./Header";
import { allVisualizations, type Visualization, visualizations } from "./homepage/catalog";
import { Surface } from "./ui/surface";

// A guided route through the interview-pattern pages. Every title, description
// and level here is read from the catalogue; this page only orders and frames them.

const LEVEL_STYLE: Record<Visualization["level"], string> = {
  Easy: "bg-viz-found/10 text-viz-found",
  Medium: "bg-viz-compare/10 text-viz-compare",
  Hard: "bg-destructive/10 text-destructive-bright",
};

const byKey = new Map(allVisualizations.map((viz) => [viz.key, viz]));

export default function LearningPath() {
  const total = visualizations.interviewPatterns.length;
  let n = 0;
  const stages = PATH_STAGES.map((stage) => {
    const first = n + 1;
    const items = stage.keys.map((key) => ({ number: ++n, viz: byKey.get(key) as Visualization }));
    return { ...stage, first, last: n, items };
  });

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header />
      <main className="container mx-auto flex-1 px-4 pb-16 pt-28">
        <nav aria-label="Breadcrumb" className="mb-5 text-sm text-muted-foreground">
          <Link to="/" className="text-primary hover:underline">Home</Link>
          <span aria-hidden="true"> › </span>
          Interview Patterns
        </nav>

        <div className="mb-12 flex flex-col gap-10 lg:flex-row lg:items-end">
          <div className="min-w-0 lg:flex-[2]">
            <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-primary">
              Learning path · Coding interviews
            </p>
            <h1 className="mb-5 text-4xl font-extrabold leading-[1.05] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
              Interview patterns visualized,
              <br />
              <span className="text-foreground/55">pattern by pattern</span>
            </h1>
            <p className="mb-7 max-w-2xl text-lg leading-relaxed text-muted-foreground">
              Learn the {total} coding interview patterns behind 150 classic LeetCode problems. Each pattern has
              animated solutions, a brute-force comparison and Python code, so you learn the idea instead of
              memorizing answers.
            </p>
            <div className="flex flex-col gap-3 sm:flex-row">
              <Link
                to={`/visualize/${stages[0].items[0].viz.key}`}
                className="group inline-flex h-12 items-center justify-center gap-2 rounded-full bg-primary px-7 text-sm font-semibold text-primary-foreground shadow-[inset_0_1px_0_hsl(0_0%_100%/0.35),0_8px_24px_-8px_hsl(var(--primary)/0.6)] transition-colors hover:bg-primary/90"
              >
                Start with {stages[0].items[0].viz.title}
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Link>
              <Link
                to="/chat"
                className="glass-pill glass-hover inline-flex h-12 items-center justify-center gap-2 px-7 text-sm font-semibold text-foreground"
              >
                <MessageCircle className="h-4 w-4 text-primary" aria-hidden="true" />
                Ask the AI tutor
              </Link>
            </div>
          </div>

          <Surface as="dl" variant="card" radius="2xl" className="glass-edge m-0 px-6 py-2 lg:flex-1">
            <div className="border-b border-ink/[0.08] py-4">
              <dd className="text-3xl font-semibold tracking-tight text-foreground">{total}</dd>
              <dt className="text-sm text-muted-foreground">Interview patterns</dt>
            </div>
            <div className="py-4">
              <dd className="text-lg font-semibold text-foreground">Python solutions</dd>
              <dt className="text-sm text-muted-foreground">On every pattern page</dt>
            </div>
          </Surface>
        </div>

        <div className="flex flex-col gap-10 lg:flex-row lg:items-start">
          <div className="min-w-0 space-y-12 lg:flex-[3]">
            {stages.map((stage, i) => (
              <section key={stage.id} id={stage.id} aria-labelledby={`${stage.id}-title`} className="scroll-mt-28">
                <p className="mb-1 font-mono text-xs text-primary">
                  STAGE {i + 1} · PATTERNS {stage.first}–{stage.last}
                </p>
                <h2 id={`${stage.id}-title`} className="mb-1 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
                  {stage.title}
                </h2>
                <p className="mb-5 text-muted-foreground">{stage.blurb}</p>
                <ol className="space-y-3">
                  {stage.items.map(({ number, viz }) => (
                    <li key={viz.key}>
                      <Link
                        to={`/visualize/${viz.key}`}
                        className="glass glass-edge glass-hover flex items-center gap-4 rounded-2xl px-5 py-4 hover:-translate-y-0.5"
                      >
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-primary/30 bg-primary/10 font-mono text-primary">
                          {number}
                        </span>
                        <span className="min-w-0 flex-1">
                          <h3 className="text-lg font-semibold text-foreground">{viz.title}</h3>
                          <span className="line-clamp-2 text-sm text-muted-foreground">{viz.description}</span>
                        </span>
                        <DoneTick topicKey={viz.key} />
                        <span
                          className={cn(
                            "hidden shrink-0 rounded px-2 py-1 text-[10px] font-bold uppercase tracking-wider sm:block",
                            LEVEL_STYLE[viz.level],
                          )}
                        >
                          {viz.level}
                        </span>
                        <ArrowRight className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </div>

          <aside className="space-y-4 lg:sticky lg:top-28 lg:flex-1">
            <Surface as="nav" variant="card" radius="2xl" aria-label="On this path" className="glass-edge p-5">
              <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">On this path</p>
              <ul className="space-y-0.5 text-sm font-medium">
                {stages.map((stage, i) => (
                  <li key={stage.id}>
                    <a
                      href={`#${stage.id}`}
                      className="block rounded-xl px-3 py-2.5 text-muted-foreground transition-colors hover:bg-ink/5 hover:text-foreground"
                    >
                      {i + 1} · {stage.title}
                    </a>
                  </li>
                ))}
              </ul>
            </Surface>
            <Surface variant="card" radius="2xl" className="glass-edge p-5">
              <h2 className="mb-2 text-lg font-bold text-foreground">Stuck on a problem?</h2>
              <p className="mb-4 text-sm text-muted-foreground">
                Paste a LeetCode link and the AI tutor explains it, then can visualize your example.
              </p>
              <Link
                to="/chat"
                className="glass-pill glass-hover inline-flex h-11 items-center px-5 text-sm font-semibold text-primary"
              >
                Ask the AI tutor <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Surface>
          </aside>
        </div>

        <section aria-labelledby="more-ways" className="mt-20">
          <h2 id="more-ways" className="mb-5 text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            More ways to learn
          </h2>
          <Link
            to="/visualizations"
            className="glass glass-edge glass-hover flex items-center justify-between gap-4 rounded-2xl p-6 hover:-translate-y-0.5"
          >
            <span>
              <span className="block text-lg font-semibold text-foreground">All algorithm, data structure and ML visualizers</span>
              <span className="text-sm text-muted-foreground">Browse all {allVisualizations.length} visualizers.</span>
            </span>
            <ArrowRight className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          </Link>
        </section>

        <p className="mt-12 max-w-3xl text-xs leading-relaxed text-muted-foreground">
          Problem selection and order based on the{" "}
          <a className="text-primary underline-offset-2 hover:underline" href="https://neetcode.io/roadmap" target="_blank" rel="noreferrer">
            NeetCode 150
          </a>
          . CodeQuest is an independent project and is not affiliated with or endorsed by NeetCode or LeetCode. NeetCode and
          LeetCode are trademarks of their respective owners.
        </p>
      </main>
      <Footer />
    </div>
  );
}
