// The System Design section's own chrome: its directory listing, the badge in a
// page's header and the strip under it.
//
// The section has three kinds of page (building blocks, case studies and the
// Playground). They used to share one card style and one "Interactive" badge,
// so nothing said which kind a page was. Each kind now has a colour and a
// label, used the same way in the directory, the header and the strip:
//   building blocks  teal    (primary)
//   case studies     amber   (viz-compare)
//   Playground       violet  (secondary-bright), on a graph-paper grid

import { ArrowRight } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { cn } from "../../lib/utils";
import { DoneTick } from "../progress/DoneTick";
import { ALL_CHALLENGES } from "../../lib/sysdesign/canvas/canvasChallenges";
import { SD_CAP_ALL, SD_CAP_FULL, themesOf } from "../directory/directoryModel";
import { SD_GROUPS, type SdGroupKey, type Visualization, visualizations } from "../homepage/catalog";

export const SD_TONE: Record<SdGroupKey, { text: string; border: string; soft: string }> = {
  blocks: { text: "text-primary", border: "border-primary/40", soft: "bg-primary/[0.08]" },
  cases: { text: "text-viz-compare", border: "border-viz-compare/45", soft: "bg-viz-compare/[0.08]" },
  lab: { text: "text-secondary-bright", border: "border-secondary-bright/50", soft: "bg-secondary/[0.10]" },
};

const DIRECTORY = "/visualizations#directory-systemDesign";
const pages = () => visualizations.systemDesign;
const groupItems = (g: SdGroupKey) => pages().filter((v) => v.group === g);

/** Where a System Design page sits: its group, its place in that group, and the page after it. */
export function sdPlace(key: string) {
  const all = pages();
  const i = all.findIndex((v) => v.key === key);
  const viz = all[i];
  if (!viz || !viz.group) return null;
  const group = viz.group as SdGroupKey;
  const peers = groupItems(group);
  return { group, index: peers.findIndex((v) => v.key === key), of: peers.length, next: all[i + 1] as Visualization | undefined };
}

function badgeLabel(place: NonNullable<ReturnType<typeof sdPlace>>, key: string) {
  if (place.group === "blocks") return `Building block · ${place.index + 1} of ${place.of}`;
  if (place.group === "cases") return "Case study";
  return key === "playground" ? "Playground" : "Practice";
}

/** Header pill naming the kind of page, in place of the generic "Interactive". */
export const SystemDesignBadge: React.FC<{ pageKey: string }> = ({ pageKey }) => {
  const place = sdPlace(pageKey);
  if (!place) return null;
  const tone = SD_TONE[place.group];
  return (
    <span className={cn("hidden rounded-full border px-3 py-1 text-[10px] font-semibold uppercase tracking-widest sm:block", tone.text, tone.border, tone.soft)}>
      {badgeLabel(place, pageKey)}
    </span>
  );
};

/** The strip under the header: where this page is in the section, and what comes next. */
export const SystemDesignTrail: React.FC<{ pageKey: string }> = ({ pageKey }) => {
  const place = sdPlace(pageKey);
  if (!place) return null;
  const next = place.next;
  return (
    <nav aria-label="System Design section" className="border-b border-ink/[0.08]">
      <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 text-sm sm:px-6">
        <Link to={DIRECTORY} className="hidden min-h-10 items-center text-muted-foreground transition-colors hover:text-foreground sm:inline-flex">
          System Design
        </Link>
        <span aria-hidden="true" className="hidden text-muted-foreground sm:inline">›</span>
        {SD_GROUPS.map((g) => {
          const on = g.key === place.group;
          const tone = SD_TONE[g.key];
          return (
            <Link
              key={g.key}
              to={`${DIRECTORY}-${g.key}`}
              aria-current={on ? "page" : undefined}
              className={cn(
                "inline-flex min-h-10 items-center rounded-full border px-3 text-[13px] transition-colors",
                on ? cn("font-semibold", tone.text, tone.border, tone.soft) : "border-ink/[0.08] text-muted-foreground hover:text-foreground",
              )}
            >
              {g.title}
            </Link>
          );
        })}
        <Link
          to={next ? `/visualize/${next.key}` : DIRECTORY}
          className={cn("ml-auto inline-flex min-h-10 items-center gap-1.5 font-medium", SD_TONE[place.group].text)}
        >
          {next ? `Next: ${next.title}` : "All System Design pages"}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </nav>
  );
};

/** Header badge and strip for a System Design page; nothing for any other page. */
export function systemDesignChrome(key: string) {
  const place = sdPlace(key);
  if (!place) return {};
  return {
    badge: <SystemDesignBadge pageKey={key} />,
    belowHeader: <SystemDesignTrail pageKey={key} />,
    lab: place.group === "lab",
  };
}

/** The homepage tile's count, by kind: "3 building blocks", "1 case study", "Playground". */
export const SystemDesignKinds: React.FC = () => {
  const blocks = groupItems("blocks").length;
  const cases = groupItems("cases").length;
  const parts: [SdGroupKey, string][] = [
    ["blocks", `${blocks} building block${blocks === 1 ? "" : "s"}`],
    ["cases", `${cases} case stud${cases === 1 ? "y" : "ies"}`],
    ["lab", "Playground"],
  ];
  return (
    <span className="flex flex-wrap gap-2">
      {parts.map(([k, label]) => (
        <span key={k} className={cn("rounded-full border px-2.5 py-1 font-mono text-xs", SD_TONE[k].text, SD_TONE[k].border, k === "lab" && SD_TONE.lab.soft)}>
          {label}
        </span>
      ))}
    </span>
  );
};

// ---------------------------------------------------------------------------
// The directory listing

const Chip: React.FC<{ className?: string; children: React.ReactNode }> = ({ className, children }) => (
  <span className={cn("rounded-md border px-2 py-0.5 font-mono text-[11px]", className)}>{children}</span>
);

const Arrow: React.FC<{ flip?: boolean }> = ({ flip }) => (
  <svg width="30" height="12" viewBox="0 0 30 12" aria-hidden="true" className={cn("shrink-0 text-muted-foreground", flip && "-scale-x-100")}>
    <path d="M1 6h27M23 1l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
  </svg>
);

const Box: React.FC<{ className: string; children: React.ReactNode; dashed?: boolean }> = ({ className, children, dashed }) => (
  <span className={cn("rounded-lg border-[1.5px] px-2.5 py-1.5 text-xs font-semibold text-foreground", dashed && "border-dashed text-muted-foreground", className)}>{children}</span>
);

/** A small drawing for each case study, keyed by page. */
const CASE_ART: Record<string, React.FC> = {
  upi: () => (
    <div aria-hidden="true" className="flex items-center justify-between gap-2 rounded-xl bg-well/30 px-4 py-7">
      <Box className="border-viz-pointer">Payer bank</Box>
      <Arrow flip />
      <Box className="border-viz-compare">UPI</Box>
      <Arrow />
      <Box className="border-viz-found">Payee bank</Box>
    </div>
  ),
  whatsapp: () => (
    <div aria-hidden="true" className="flex items-center justify-between gap-2 rounded-xl bg-well/30 px-4 py-7">
      <Box className="border-viz-pointer">Asha</Box>
      <Arrow />
      <Box className="border-primary">Chat server</Box>
      <Arrow />
      <Box className="border-viz-found">Ravi ✓✓</Box>
    </div>
  ),
  youtube: () => (
    <div aria-hidden="true" className="flex items-center justify-between gap-2 rounded-xl bg-well/30 px-4 py-7">
      <Box className="border-viz-pointer">Upload</Box>
      <Arrow />
      <Box className="border-primary">Encode</Box>
      <Arrow />
      <Box className="border-viz-found">ISP cache ▶</Box>
    </div>
  ),
  googleDocs: () => (
    <div aria-hidden="true" className="flex items-center justify-between gap-2 rounded-xl bg-well/30 px-4 py-7">
      <Box className="border-viz-pointer">Meera</Box>
      <Arrow />
      <Box className="border-primary">One order</Box>
      <Arrow flip />
      <Box className="border-viz-compare">Arjun</Box>
    </div>
  ),
};

const PipelineArt: React.FC = () => (
  <div aria-hidden="true" className="hidden items-center justify-between gap-1 overflow-hidden rounded-xl sm:flex border border-dashed border-ink/[0.12] bg-well/30 px-3 py-4">
    <Box className="border-viz-pointer">Users</Box>
    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    <Box className="border-primary">LB</Box>
    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    <span className="flex flex-col gap-1">
      {[0, 1, 2].map((i) => (
        <Box key={i} className="border-secondary-bright py-0.5 text-[11px]">App</Box>
      ))}
    </span>
    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    <Box dashed className="border-muted-foreground">Cache</Box>
    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
    <Box className="border-viz-swap">DB</Box>
  </div>
);

const GroupHeading: React.FC<{ g: (typeof SD_GROUPS)[number]; n: number }> = ({ g, n }) => (
  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
    <span className={cn("font-mono text-xs uppercase", SD_TONE[g.key].text)}>
      {n} · {g.step}
    </span>
    <h3 id={`directory-systemDesign-${g.key}`} className="scroll-mt-28 text-xl font-semibold">
      {g.title}
    </h3>
    <p className="text-sm text-muted-foreground">{g.blurb}</p>
  </div>
);

const Blocks: React.FC<{ items: Visualization[]; numberOf: (v: Visualization) => number }> = ({ items, numberOf }) => (
  <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {items.map((viz) => (
      <li key={viz.key}>
        <Link to={`/visualize/${viz.key}`} className="glass glass-hover flex h-full flex-col gap-3 rounded-2xl p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          <span className="flex items-center justify-between">
            <span className="font-mono text-2xl text-primary">{String(numberOf(viz)).padStart(2, "0")}</span>
            <span className="flex items-center gap-2">
              <DoneTick topicKey={viz.key} />
              <Chip className="border-primary/40 text-primary">{viz.level}</Chip>
            </span>
          </span>
          <h4 className="text-lg font-semibold">{viz.seoTitle ?? viz.title}</h4>
          <p className="text-sm leading-relaxed text-muted-foreground">{viz.description}</p>
        </Link>
      </li>
    ))}
  </ol>
);

const Cases: React.FC<{ items: Visualization[] }> = ({ items }) => (
  <ul className={cn("grid gap-4", items.length > 1 && "lg:grid-cols-2")}>
    {items.map((viz) => {
      const Art = CASE_ART[viz.key];
      return (
        <li key={viz.key}>
          <Link
            to={`/visualize/${viz.key}`}
            className={cn("glass glass-hover grid h-full items-center gap-6 rounded-2xl border-viz-compare/45 p-5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:p-6", items.length === 1 && "lg:grid-cols-[minmax(0,1fr)_22rem]")}
          >
            <span className="flex min-w-0 flex-col gap-3">
              <span className="flex flex-wrap gap-2">
                <Chip className="border-viz-compare/45 uppercase text-viz-compare">Case study</Chip>
                <Chip className="border-ink/[0.12] text-muted-foreground">{viz.level}</Chip>
                <DoneTick topicKey={viz.key} />
              </span>
              <h4 className="text-xl font-bold leading-snug">{viz.seoTitle ?? viz.title}</h4>
              <p className="text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{viz.description}</p>
            </span>
            {Art && <Art />}
          </Link>
        </li>
      );
    })}
  </ul>
);

const Lab: React.FC<{ viz: Visualization }> = ({ viz }) => (
  <div className="lab-grid rounded-3xl border border-secondary-bright/50 p-5 sm:p-7">
    <div className="grid gap-8 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-3.5">
        <Chip className={cn("self-start uppercase", SD_TONE.lab.text, SD_TONE.lab.border, SD_TONE.lab.soft)}>Playground</Chip>
        <h4 className="text-2xl font-bold leading-tight">{viz.seoTitle ?? viz.title}</h4>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{viz.description}</p>
        <div className="mt-1 flex flex-wrap gap-3">
          <Link
            to={`/visualize/${viz.key}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-secondary-bright px-5 font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary-bright"
          >
            Open the Playground
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link to={`/visualize/${viz.key}?challenge=sandbox`} className="glass-pill glass-hover inline-flex min-h-11 items-center px-5 font-medium text-foreground">
            Free sandbox
          </Link>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <PipelineArt />
        <ol className="grid gap-2">
          {ALL_CHALLENGES.map((ch, i) => (
            <li key={ch.id}>
              <Link
                to={`/visualize/${viz.key}?${"design" in ch ? "mode=canvas&" : ""}challenge=${ch.id}`}
                className="glass glass-hover flex min-h-11 items-center gap-3 rounded-xl px-3.5 py-2 text-sm font-medium text-foreground"
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full border border-secondary-bright/60 font-mono text-xs text-secondary-bright">{i + 1}</span>
                {ch.title}
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </div>
  </div>
);

/** Any other Practice page (Design Problems): a plainer card under the Playground's. */
const PracticeCard: React.FC<{ viz: Visualization }> = ({ viz }) => (
  <div className="rounded-3xl border border-secondary-bright/50 p-5 sm:p-7">
    <div className="flex max-w-3xl flex-col gap-3.5">
      <h4 className="text-xl font-bold leading-tight">{viz.title}</h4>
      <p className="text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{viz.description}</p>
      <Link
        to={`/visualize/${viz.key}`}
        className="mt-1 inline-flex min-h-11 w-fit items-center gap-2 rounded-xl bg-secondary-bright px-5 font-semibold text-background transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary-bright"
      >
        Open {viz.title}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </div>
  </div>
);

const stepsWithItems = () => SD_GROUPS.map((g, i) => ({ g, n: i + 1, items: groupItems(g.key) })).filter((x) => x.items.length);

const nounFor: Record<SdGroupKey, string> = { blocks: "building blocks", cases: "case studies", lab: "pages" };

/** What each Practice entry point holds, shown under its name in the summary. */
const PRACTICE_NOTE: Record<string, string> = {
  playground: `${ALL_CHALLENGES.length} challenges and a free sandbox`,
  designProblems: "Problems with a brief and hidden scenarios",
};

/**
 * System Design on the directory's "All" view: the path in three columns,
 * Learn → Apply → Practice. Each column shows at most SD_CAP_ALL pages, so
 * it stays this size however many pages the section gains (the rest are in
 * the page but hidden, so search engines find them); Practice lists
 * entry points (the Playground, Design Problems), never single problems.
 */
export const SystemDesignSummary: React.FC<{ onOpen: () => void }> = ({ onOpen }) => (
  <ol className="grid gap-4 lg:grid-cols-3 lg:gap-5">
    {stepsWithItems().map(({ g, n, items }) => {
      const tone = SD_TONE[g.key];
      const cap = g.key === "lab" ? items.length : SD_CAP_ALL;
      return (
        <li key={g.key} className={cn("relative flex flex-col gap-3 rounded-2xl border p-4", tone.border, tone.soft)}>
          {n > 1 && <ArrowRight aria-hidden="true" className="absolute -left-[18px] top-6 hidden h-4 w-4 text-muted-foreground lg:block" />}
          <div className="space-y-0.5">
            <p className="flex flex-wrap items-baseline gap-x-2">
              <span className={cn("font-mono text-xs uppercase tracking-wide", tone.text)}>
                {n} · {g.step}
              </span>
              <span className="font-semibold">{g.title}</span>
              {g.key !== "lab" && <span className="font-mono text-xs text-muted-foreground">{items.length}</span>}
            </p>
            <p className="text-sm text-muted-foreground">{g.blurb}</p>
          </div>
          <ul className="flex flex-col gap-2">
            {items.map((viz, i) => (
              <li key={viz.key} hidden={i >= cap}>
                <Link
                  to={`/visualize/${viz.key}`}
                  title={viz.seoTitle}
                  className="glass glass-hover flex min-h-11 flex-col justify-center gap-0.5 rounded-xl px-3 py-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
                >
                  <span className="flex items-center gap-2.5">
                    {g.key === "blocks" && <span className={cn("font-mono text-sm", tone.text)}>{String(i + 1).padStart(2, "0")}</span>}
                    <span className="min-w-0 flex-1 text-sm font-semibold">{viz.title}</span>
                    <DoneTick topicKey={viz.key} short />
                    <Chip className="border-ink/[0.12] text-muted-foreground">{viz.level}</Chip>
                  </span>
                  {PRACTICE_NOTE[viz.key] && <span className="text-xs text-muted-foreground">{PRACTICE_NOTE[viz.key]}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {items.length > cap && (
            <button type="button" onClick={onOpen} className={cn("mt-auto self-start text-sm font-semibold hover:underline", tone.text)}>
              All {items.length} {nounFor[g.key]} →
            </button>
          )}
        </li>
      );
    })}
  </ol>
);

/**
 * System Design when it is the chosen topic: the whole path, as roomy cards.
 * Building blocks and case studies show SD_CAP_FULL at a time with "Show all";
 * building blocks gain theme chips once there are many (themesOf).
 */
export const SystemDesignFull: React.FC = () => {
  const [open, setOpen] = React.useState<Partial<Record<SdGroupKey, boolean>>>({});
  const [theme, setTheme] = React.useState("All");
  const steps = stepsWithItems();
  return (
    <div className="space-y-8">
      <nav aria-label="System Design groups" className="flex flex-wrap items-center gap-2 text-sm">
        {steps.map(({ g, n, items }) => (
          <React.Fragment key={g.key}>
            {n > 1 && <ArrowRight className="hidden h-4 w-4 text-muted-foreground sm:block" aria-hidden="true" />}
            <a
              href={`#directory-systemDesign-${g.key}`}
              className={cn("glass-pill glass-hover inline-flex min-h-10 items-center gap-2 px-3.5", g.key === "lab" && cn("border", SD_TONE.lab.border, SD_TONE.lab.soft))}
            >
              <span className={cn("font-mono text-xs uppercase", SD_TONE[g.key].text)}>
                {n} · {g.step}
              </span>
              <span className="font-medium text-foreground">{g.title}</span>
              {g.key !== "lab" && <span className="text-muted-foreground">{items.length}</span>}
            </a>
          </React.Fragment>
        ))}
      </nav>
      {steps.map(({ g, n, items }) => {
        const themes = g.key === "blocks" ? themesOf(items) : [];
        const picked = themes.includes(theme) ? theme : "All";
        const list = picked === "All" ? items : items.filter((v) => v.theme === picked);
        const capped = g.key !== "lab" && !open[g.key] && list.length > SD_CAP_FULL;
        const shown = capped ? list.slice(0, SD_CAP_FULL) : list;
        return (
          <section key={g.key} aria-labelledby={`directory-systemDesign-${g.key}`} className="space-y-4">
            <GroupHeading g={g} n={n} />
            {themes.length > 0 && (
              <div role="group" aria-label="Building block themes" className="flex flex-wrap gap-2">
                {["All", ...themes].map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={picked === t}
                    onClick={() => setTheme(t)}
                    className={cn("min-h-9 rounded-full border px-3 text-sm", picked === t ? cn("font-semibold text-foreground", SD_TONE.blocks.border, SD_TONE.blocks.soft) : "border-ink/[0.1] text-muted-foreground")}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
            {g.key === "blocks" && <Blocks items={shown} numberOf={(v) => items.indexOf(v) + 1} />}
            {g.key === "cases" && <Cases items={shown} />}
            {g.key === "lab" && shown.map((viz) => (viz.key === "playground" ? <Lab key={viz.key} viz={viz} /> : <PracticeCard key={viz.key} viz={viz} />))}
            {(capped || (open[g.key] && list.length > SD_CAP_FULL)) && (
              <button type="button" onClick={() => setOpen((o) => ({ ...o, [g.key]: !o[g.key] }))} className={cn("min-h-10 text-sm font-semibold hover:underline", SD_TONE[g.key].text)}>
                {capped ? `Show all ${list.length} ${nounFor[g.key]}` : "Show fewer"}
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
};
