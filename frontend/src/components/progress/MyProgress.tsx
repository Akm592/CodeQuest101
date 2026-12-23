// /progress: what the learner has finished, what is left and where to carry
// on. Topics are ticked by hand; design problems tick themselves once a design
// is accepted. Guests are asked to log in.

import { ArrowRight, Check, ChevronDown } from "lucide-react";
import * as React from "react";
import { Link } from "react-router-dom";

import { onProgressChange, useAccountId, useProgressReady } from "../../lib/progress/account";
import { setDone, useDoneTopics, useStudyFailed } from "../../lib/progress/study";
import { continueWith, TOPIC_SECTIONS } from "../../lib/progress/topics";
import { PROBLEMS } from "../../lib/sysdesign/problems/problems";
import { statusOf } from "../../lib/sysdesign/problems/progress";
import { cn } from "../../lib/utils";
import Footer from "../Footer";
import Header from "../Header";
import { Surface } from "../ui/surface";
import { AccountLinks } from "./SavePrompt";

interface Item {
  id: string;
  title: string;
  to: string;
  done: boolean;
  /** Set for topics, which are ticked by hand. */
  toggle?: () => void;
}
interface Section {
  key: string;
  title: string;
  items: Item[];
  done: number;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const TOTAL_TOPICS = TOPIC_SECTIONS.reduce((n, s) => n + s.topics.length, 0);

const solvedText = () => PROBLEMS.filter((p) => statusOf(p.id) === "accepted").map((p) => p.id).join(" ");

function useSections(done: ReadonlyMap<string, number>): Section[] {
  const solved = React.useSyncExternalStore(onProgressChange, solvedText, () => "");
  return React.useMemo(() => {
    const ids = new Set(solved.split(" "));
    return TOPIC_SECTIONS.map((s) => {
      const items: Item[] = s.topics.map((t) => {
        const on = done.has(t.key);
        return { id: t.key, title: t.title, to: `/visualize/${t.key}`, done: on, toggle: () => setDone(t.key, !on) };
      });
      if (s.key === "systemDesign") for (const p of PROBLEMS) items.push({ id: `problem-${p.id}`, title: p.title, to: `/visualize/designProblems?p=${p.id}`, done: ids.has(p.id) });
      return { key: s.key, title: s.title, items, done: items.filter((i) => i.done).length };
    });
  }, [done, solved]);
}

const tickBox = (on: boolean) =>
  cn("grid h-6 w-6 place-items-center border-2", on ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/70 text-transparent");

const ItemRow: React.FC<{ item: Item }> = ({ item }) => (
  <li className="flex min-w-0 items-center gap-1">
    {item.toggle ? (
      <button type="button" aria-pressed={item.done} aria-label={`${item.title}: done`} onClick={item.toggle} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl hover:bg-ink/[0.05]">
        <span className={cn(tickBox(item.done), "rounded-md")}>
          <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden="true" />
        </span>
      </button>
    ) : (
      <span className="grid h-11 w-11 shrink-0 place-items-center">
        <span className={cn(tickBox(item.done), "rounded-full")}>
          <Check className="h-4 w-4" strokeWidth={3.5} aria-hidden="true" />
        </span>
      </span>
    )}
    <Link to={item.to} className={cn("min-w-0 flex-1 py-2.5 text-[15px] leading-snug hover:underline", item.done ? "text-muted-foreground" : "text-foreground")}>
      {item.title}
      {!item.toggle && <span className="ml-2 whitespace-nowrap text-xs text-muted-foreground">{item.done ? "Solved" : "Problem"}</span>}
    </Link>
  </li>
);

type Filter = "all" | "left" | "done";
const FILTERS: [Filter, string][] = [
  ["all", "All"],
  ["left", "Left"],
  ["done", "Done"],
];

const SectionCard: React.FC<{ section: Section; filter: Filter; open: boolean; onToggle: () => void }> = ({ section, filter, open, onToggle }) => {
  const { items, done } = section;
  const left = items.length - done;
  const shown = items.filter((i) => filter === "all" || (filter === "done") === i.done);
  const id = `progress-${section.key}`;
  return (
    <Surface variant="card" radius="2xl" className="overflow-hidden">
      <h3>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex min-h-16 w-full flex-wrap items-center gap-x-3 gap-y-2 px-5 sm:gap-x-5 py-3.5 text-left">
          <span className="min-w-0 flex-1 text-[17px] sm:flex-[1_1_12rem] font-semibold text-foreground">{section.title}</span>
          <span aria-hidden="true" className="order-last h-2 w-full overflow-hidden rounded-full bg-ink/[0.1] sm:order-none sm:w-auto sm:flex-[2_1_12rem]">
            <span className="block h-full rounded-full bg-primary transition-[width]" style={{ width: `${(done / items.length) * 100}%` }} />
          </span>
          <span className="text-sm text-muted-foreground sm:w-36">
            <span className="font-semibold text-foreground">
              {done} of {items.length}
            </span>{" "}
            · {left ? `${left} left` : "all done"}
          </span>
          <ChevronDown className={cn("h-5 w-5 shrink-0 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden="true" />
        </button>
      </h3>
      <div id={id} hidden={!open} className="border-t border-ink/[0.08] p-3">
        {shown.length ? (
          <ul className="grid gap-x-3 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((i) => (
              <ItemRow key={i.id} item={i} />
            ))}
          </ul>
        ) : (
          <p className="px-2 py-1.5 text-sm text-muted-foreground">{filter === "done" ? "Nothing done here yet." : "All done. Nice work."}</p>
        )}
      </div>
    </Surface>
  );
};

const Guest: React.FC = () => (
  <div className="mx-auto max-w-2xl space-y-6">
    <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Log in to see your progress</h1>
    <p className="text-muted-foreground sm:text-lg">
      Mark topics as done, see what you have left and carry on from any device. There are {TOTAL_TOPICS} topics and {PROBLEMS.length} design problems to work through.
    </p>
    <AccountLinks />
    <ul className="divide-y divide-ink/[0.08] border-y border-ink/[0.08]">
      {TOPIC_SECTIONS.map((s) => (
        <li key={s.key} className="flex items-baseline justify-between gap-4 py-3">
          <span className="font-medium text-foreground">{s.title}</span>
          <span className="text-right text-sm text-muted-foreground">
            {s.topics.length} topics{s.key === "systemDesign" && `, ${PROBLEMS.length} problems`}
          </span>
        </li>
      ))}
    </ul>
  </div>
);

const Tracker: React.FC = () => {
  const done = useDoneTopics();
  const sections = useSections(done);
  const failed = useStudyFailed();
  const [now] = React.useState(() => Date.now());
  const next = continueWith(done);
  const [open, setOpen] = React.useState<string | null>(() => next?.section.key ?? null);
  const [filter, setFilter] = React.useState<Filter>("all");

  const total = sections.reduce((n, s) => n + s.items.length, 0);
  const count = sections.reduce((n, s) => n + s.done, 0);
  const week = [...done].filter(([key, at]) => at > now - WEEK_MS && TOPIC_SECTIONS.some((s) => s.topics.some((t) => t.key === key))).length;
  // Every topic is done: what can still be left is design problems.
  const problem = next ? undefined : sections.flatMap((s) => s.items).find((i) => !i.done);
  const target = next
    ? { title: next.topic.title, note: next.section.title, to: `/visualize/${next.topic.key}`, button: "Open topic" }
    : problem && { title: problem.title, note: "Design Problems", to: problem.to, button: "Open problem" };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap gap-6">
        <div className="min-w-0 flex-[999_1_32rem] space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-5 gap-y-1">
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {count} of {total} done
            </h1>
            <p className="text-sm text-muted-foreground">
              {total - count} left{week > 0 && ` · ${week} ${week === 1 ? "topic" : "topics"} done in the last 7 days`}
            </p>
          </div>
          {failed && (
            <p role="status" className="text-sm text-viz-compare">
              Couldn't reach your account. Your changes are kept in this browser and will be saved when it's back.
            </p>
          )}
          <div aria-hidden="true" className="space-y-3">
            {sections.map((s) => (
              <div key={s.key} className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3.5">
                <span className="shrink-0 text-[13px] text-muted-foreground sm:w-40">{s.title}</span>
                <span className="flex min-w-0 flex-1 flex-wrap gap-[5px]">
                  {s.items.map((i) => (
                    <span key={i.id} title={i.title} className={cn("h-4 w-4 rounded border", i.done ? "border-primary bg-primary" : "border-muted-foreground/50")} />
                  ))}
                </span>
              </div>
            ))}
          </div>
        </div>
        <div className="flex min-w-0 flex-[1_1_20rem] flex-col justify-between gap-5 rounded-3xl border border-primary/30 bg-primary/10 p-6">
          <div className="space-y-1">
            <h2 className="text-sm text-muted-foreground">{!target ? "Everything is done" : count ? "Continue where you left off" : "Start here"}</h2>
            <p className="text-2xl font-bold leading-tight text-foreground">{target ? target.title : `All ${total} finished. Great work.`}</p>
            {target && <p className="text-sm text-muted-foreground">{target.note}</p>}
          </div>
          {target && (
            <Link to={target.to} className="inline-flex min-h-11 items-center gap-2 self-start rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              {target.button} <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      <section aria-labelledby="progress-sections" className="space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="progress-sections" className="text-xl font-semibold">
            Sections
          </h2>
          <div role="group" aria-label="Show topics" className="flex gap-2">
            {FILTERS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className={cn(
                  "min-h-10 rounded-full border px-4 text-sm transition-colors",
                  filter === key ? "border-primary bg-primary/10 font-semibold text-foreground" : "border-ink/[0.1] text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        {sections.map((s) => (
          <SectionCard key={s.key} section={s} filter={filter} open={open === s.key} onToggle={() => setOpen(open === s.key ? null : s.key)} />
        ))}
      </section>
    </div>
  );
};

export default function MyProgress() {
  const account = useAccountId();
  const ready = useProgressReady();
  // On a new device the copy here is empty until the account answers; don't show that as "0 done".
  const waiting = account === undefined || (account !== null && !ready);
  return (
    <div className="flex min-h-screen w-full flex-col">
      <Header />
      <main className="container mx-auto flex-1 px-4 pb-16 pt-28">
        {waiting ? <p className="py-16 text-center text-sm text-muted-foreground">Loading your progress…</p> : account ? <Tracker key={account} /> : <Guest />}
      </main>
      <Footer />
    </div>
  );
}
