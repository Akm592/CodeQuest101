// /visualizations: every visualizer, by topic. With 68 pages, showing them
// all at once was too much, so the page opens on a short view of each topic
// (8 cards, 4 on phones) with "Show all", and a bar that stays in view to
// search, pick one topic or filter by difficulty. System Design keeps its own
// shape, a path from Learn to Apply to Practice (systemDesign/section.tsx).
//
// Every card is in the prerendered page even when a topic is collapsed, so
// search engines still see a link to every visualizer.

import { Search, X } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { cn } from "../lib/utils";
import Footer from "./Footer";
import Header from "./Header";
import { ALL_CAP, matches, parseDirectoryHash, type Level, type TopicChoice } from "./directory/directoryModel";
import { categories, ML_GROUPS, type CategoryKey, type Visualization, visualizations } from "./homepage/catalog";
import { DoneCount, DoneTick } from "./progress/DoneTick";
import { SystemDesignFull, SystemDesignSummary } from "./systemDesign/section";

const ALL_PAGES = categories.flatMap((c) => visualizations[c.key]);
const CATEGORY_KEYS = categories.map((c) => c.key);

/** A colour per topic, for its card icons and heading mark. Full class names, so Tailwind keeps them. */
const TONE: Record<CategoryKey, { text: string; soft: string; mark: string }> = {
  algorithms: { text: "text-primary", soft: "bg-primary/10", mark: "bg-primary" },
  dataStructures: { text: "text-viz-pointer", soft: "bg-viz-pointer/10", mark: "bg-viz-pointer" },
  interviewPatterns: { text: "text-secondary-bright", soft: "bg-secondary-bright/10", mark: "bg-secondary-bright" },
  machineLearning: { text: "text-viz-found", soft: "bg-viz-found/10", mark: "bg-viz-found" },
  systemDesign: { text: "text-viz-compare", soft: "bg-viz-compare/10", mark: "bg-viz-compare" },
};

/** Short names for the topic chips. */
const CHIP_LABEL: Partial<Record<CategoryKey, string>> = { machineLearning: "ML & AI" };

const LEVELS: (Level | "all")[] = ["all", "Easy", "Medium", "Hard"];

const LevelTag: React.FC<{ level: Level; className?: string }> = ({ level, className }) => (
  <span
    className={cn(
      "whitespace-nowrap rounded-full border px-2 py-0.5 text-xs",
      level === "Easy" && "border-viz-found/50 text-viz-found",
      level === "Medium" && "border-viz-compare/50 text-viz-compare",
      level === "Hard" && "border-viz-swap/50 text-destructive-bright",
      className,
    )}
  >
    {level}
  </span>
);

/** One visualizer: a card on wider screens, a slim row on phones. `extra` cards are kept for the "Show all" view and search engines, hidden until then. */
function Card({ viz, topic, Title, hidden, phoneHidden }: { viz: Visualization; topic: CategoryKey; Title: "h3" | "h4"; hidden?: boolean; phoneHidden?: boolean }) {
  const tone = TONE[topic];
  return (
    <li hidden={hidden} className={cn(phoneHidden && "max-sm:hidden")}>
      <Link
        to={`/visualize/${viz.key}`}
        title={viz.seoTitle}
        className="glass glass-hover flex h-full items-center gap-3 rounded-xl px-3.5 py-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:flex-col sm:items-stretch sm:gap-2 sm:rounded-2xl sm:p-4"
      >
        <span className="flex min-w-0 flex-1 items-center gap-3 sm:flex-none">
          <span aria-hidden="true" className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg [&>svg]:h-4 [&>svg]:w-4", tone.soft, tone.text)}>
            {viz.icon}
          </span>
          <Title className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{viz.title}</Title>
        </span>
        <span className="hidden text-sm leading-relaxed text-muted-foreground sm:line-clamp-2">{viz.description}</span>
        <span className="flex sm:mt-auto">
          <LevelTag level={viz.level} />
          <DoneTick topicKey={viz.key} className="ml-2" />
        </span>
      </Link>
    </li>
  );
}

const grid = "grid gap-2 sm:grid-cols-2 sm:gap-3 lg:grid-cols-3 xl:grid-cols-4";

/** One topic: its heading, then its cards, grouped when the topic is chosen and has groups (ML). */
function Topic({ cat, items, mode, onOpen }: { cat: (typeof categories)[number]; items: Visualization[]; mode: "summary" | "full" | "results"; onOpen: () => void }) {
  const capped = mode === "summary" && items.length > ALL_CAP;
  const grouped = mode === "full" && cat.key === "machineLearning";
  return (
    <section aria-labelledby={`directory-${cat.key}`} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={`directory-${cat.key}`} className="flex scroll-mt-40 items-center gap-2.5 text-xl font-semibold">
          <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-[3px]", TONE[cat.key].mark)} />
          {cat.title}
          <span className="font-mono text-sm font-normal text-muted-foreground">{items.length}</span>
          <DoneCount section={cat.key} />
        </h2>
        {mode === "summary" && (capped || items.length > ALL_CAP / 2) && (
          // Phones show 4 cards, so a topic with 5 to 8 still needs the link there.
          <button type="button" onClick={onOpen} className={cn("min-h-10 text-sm font-medium text-primary hover:underline", !capped && "sm:hidden")}>
            Show all {items.length} →
          </button>
        )}
      </div>
      {grouped ? (
        ML_GROUPS.map((g) => {
          const list = items.filter((v) => v.group === g.key);
          if (!list.length) return null;
          return (
            <div key={g.key} className="space-y-2.5 pt-1">
              <h3 id={`directory-${cat.key}-${g.key}`} className="scroll-mt-40 text-sm">
                <span className="font-semibold">{g.title}</span> <span className="text-muted-foreground">· {g.blurb}</span>
              </h3>
              <ul className={grid}>
                {list.map((viz) => (
                  <Card key={viz.key} viz={viz} topic={cat.key} Title="h4" />
                ))}
              </ul>
            </div>
          );
        })
      ) : (
        <ul className={grid}>
          {items.map((viz, i) => (
            <Card key={viz.key} viz={viz} topic={cat.key} Title="h3" hidden={mode === "summary" && i >= ALL_CAP} phoneHidden={mode === "summary" && i >= ALL_CAP / 2} />
          ))}
        </ul>
      )}
    </section>
  );
}

export default function VisualizationDirectory() {
  const [topic, setTopic] = React.useState<TopicChoice>("all");
  const [query, setQuery] = React.useState("");
  const [level, setLevel] = React.useState<Level | "all">("all");
  const scrollTo = React.useRef<string | null>(null);

  // Pages link back here as #directory-<topic>[-<group>]: open that topic and scroll to it.
  React.useEffect(() => {
    const read = () => {
      const target = parseDirectoryHash(window.location.hash, CATEGORY_KEYS);
      if (!target) return;
      setTopic(target.topic);
      scrollTo.current = target.anchor;
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  React.useEffect(() => {
    const id = scrollTo.current;
    if (!id) return;
    scrollTo.current = null;
    requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "start" }));
  }, [topic]);

  /** Pick a topic, and keep it in the address so Back from a page returns to it. */
  const choose = (next: TopicChoice) => {
    setTopic(next);
    const url = next === "all" ? window.location.pathname + window.location.search : `#directory-${next}`;
    window.history.replaceState(window.history.state, "", url);
    if (next !== "all") requestAnimationFrame(() => document.getElementById(`directory-${next}`)?.scrollIntoView({ block: "start" }));
  };

  const searching = query.trim() !== "" || level !== "all";
  const shown = categories
    .filter((c) => topic === "all" || topic === c.key)
    .map((c) => ({ cat: c, items: visualizations[c.key].filter((v) => matches(v, query, level)) }))
    .filter((x) => x.items.length);
  const total = shown.reduce((n, x) => n + x.items.length, 0);
  const topicName = topic === "all" ? "" : categories.find((c) => c.key === topic)?.title;

  const chip = (on: boolean) =>
    cn(
      "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm transition-colors",
      on ? "border-primary bg-primary/10 font-semibold text-foreground" : "border-ink/[0.1] text-muted-foreground hover:text-foreground",
    );

  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header />
      <main className="container mx-auto flex-1 space-y-6 px-4 pb-16 pt-28">
        <div className="max-w-3xl space-y-2">
          <p className="font-mono text-xs uppercase tracking-widest text-primary">{ALL_PAGES.length} interactive visualizers</p>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Algorithms, data structures, ML and system design</h1>
          <p className="text-muted-foreground sm:text-lg">Choose a topic, explore its explanation and watch the steps unfold. These interactive learning tools are free to use.</p>
        </div>

        {/* Stays in view while scrolling on wider screens; on phones it would cover a fifth of the screen, so it scrolls away. */}
        <div className="-mx-4 space-y-2.5 border-b border-ink/[0.08] bg-background/90 px-4 py-3 backdrop-blur sm:sticky sm:top-16 sm:z-30">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="glass flex min-h-11 min-w-0 flex-[1_1_16rem] items-center gap-2 rounded-xl px-3.5 focus-within:ring-2 focus-within:ring-primary/60">
              <Search className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="sr-only">Search visualizers</span>
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${ALL_PAGES.length} visualizers`}
                className="min-w-0 flex-1 appearance-none border-0 bg-transparent p-0 text-[15px] text-foreground shadow-none outline-none ring-0 placeholder:text-muted-foreground focus:ring-0 [&::-webkit-search-cancel-button]:hidden"
              />
              {query && (
                <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="grid h-8 w-8 place-items-center rounded-md text-muted-foreground hover:text-foreground">
                  <X className="h-4 w-4" />
                </button>
              )}
            </label>
            <div role="group" aria-label="Difficulty" className="glass flex rounded-xl p-1">
              {LEVELS.map((l) => (
                <button
                  key={l}
                  type="button"
                  aria-pressed={level === l}
                  onClick={() => setLevel(l)}
                  className={cn("min-h-9 rounded-lg px-3 text-sm", level === l ? "bg-ink/[0.08] font-semibold text-foreground" : "text-muted-foreground hover:text-foreground")}
                >
                  {l === "all" ? "Any level" : l}
                </button>
              ))}
            </div>
          </div>
          <nav aria-label="Topics" className="-mx-4 flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            {([{ key: "all", title: "All" } as const, ...categories] as const).map((c) => {
              const count = c.key === "all" ? ALL_PAGES.length : visualizations[c.key].length;
              return (
                <button key={c.key} type="button" aria-pressed={topic === c.key} onClick={() => choose(c.key)} className={chip(topic === c.key)}>
                  {CHIP_LABEL[c.key as CategoryKey] ?? c.title}
                  <span className={cn("font-mono text-xs", topic === c.key ? "text-primary" : "text-muted-foreground")}>{count}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {searching && (
          <p role="status" className="text-sm text-muted-foreground">
            {total} {total === 1 ? "result" : "results"}
            {query.trim() && ` for “${query.trim()}”`}
            {level !== "all" && ` at ${level} level`}
            {topicName && ` in ${topicName}`}
          </p>
        )}
        {!total && (
          <div className="rounded-2xl border border-dashed border-ink/[0.12] p-10 text-center text-muted-foreground">
            Nothing matches.{" "}
            <button
              type="button"
              className="font-medium text-primary hover:underline"
              onClick={() => {
                setQuery("");
                setLevel("all");
                choose("all");
              }}
            >
              Clear the filters
            </button>
          </div>
        )}

        <div className="space-y-10">
          {shown.map(({ cat, items }) =>
            cat.key === "systemDesign" && !searching ? (
              <section key={cat.key} aria-labelledby="directory-systemDesign" className="space-y-3">
                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                  <h2 id="directory-systemDesign" className="flex scroll-mt-40 items-center gap-2.5 text-xl font-semibold">
                    <span aria-hidden="true" className={cn("h-2.5 w-2.5 rounded-[3px]", TONE.systemDesign.mark)} />
                    {cat.title}
                    <span className="font-mono text-sm font-normal text-muted-foreground">{items.length}</span>
                    <DoneCount section={cat.key} />
                  </h2>
                  {topic === "all" && (
                    <button type="button" onClick={() => choose("systemDesign")} className="min-h-10 text-sm font-medium text-primary hover:underline">
                      Open System Design →
                    </button>
                  )}
                </div>
                {topic === "all" ? <SystemDesignSummary onOpen={() => choose("systemDesign")} /> : <SystemDesignFull />}
              </section>
            ) : (
              <Topic key={cat.key} cat={cat} items={items} mode={searching ? "results" : topic === "all" ? "summary" : "full"} onOpen={() => choose(cat.key)} />
            ),
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
