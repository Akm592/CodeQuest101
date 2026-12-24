// Case study: Design Google Docs. How two people type in one document at the
// same moment: a guided example, the same model with real text boxes, three
// problems to handle yourself, long documents, four ways to merge, what is
// known about the design, and how to tell it in an interview.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { googleDocsGuide, googleDocsGuideStepFor } from "../../lib/guides/systemDesignGuides";
import { buildDocsWalk, MAX_CHARACTERS } from "../../lib/sysdesign/googleDocs";
import { C } from "../ml/colors";
import { SectionTitle } from "../ml/mathBlocks";
import { type Resource, Resources } from "../ml/Resources";
import { ConceptFigures } from "../ml/shared";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import { googleDocsFigures } from "./figures/googleDocsFigures";
import BreakIt from "./googleDocs/BreakIt";
import LongDocument from "./googleDocs/LongDocument";
import TwoEdits from "./googleDocs/TwoEdits";
import TypeYourself from "./googleDocs/TypeYourself";
import { DataTable, Note } from "./upi/parts";

const JUMPS: [string, string][] = [
  ["#gd-two-title", "Two edits meet"],
  ["#gd-type-title", "Type it yourself"],
  ["#gd-break-title", "Break it yourself"],
  ["#gd-open-title", "Long documents"],
  ["#gd-ways-title", "Ways to merge"],
  ["#gd-scale-title", "At scale"],
  ["#gd-interview-title", "In the interview"],
  ["#gd-res-title", "Resources"],
  ["#gd-guide", "Summary and code"],
];

const WAYS: string[][] = [
  ["Lock a paragraph", "One person types in it at a time.", "No merging to write", "People wait, and two can still start at the same moment", "Forms and records"],
  ["Compare versions", "The server compares two copies and guesses how to join them. The old Google Docs did this.", "Simple to store", "It can't tell what each person meant, so words can be doubled or lost", "Files that rarely clash"],
  ["List of changes and OT", "Each change is moved to fit the ones before it. Google Docs, 2010.", "Every letter kept, in one agreed order", "Hard to write correctly, and it needs a server to set the order", "Text"],
  ["Last one wins, for each property", "Two changes to the same property of an object: the later one stays. Figma, 2019.", "Much simpler", "If two people edit the same piece of text, one loses", "Shapes, colours, settings"],
];

const KNOWN = [
  "A document is stored as a list of three kinds of change: insert text, delete text, and apply a style. (Google, 2010)",
  "Each browser sends one change at a time, and waits for the reply before the next. (Google, 2010)",
  "The server doesn't need to know the state of each browser, so merging a change doesn't get harder with more editors. (Google, 2010)",
  `A document can hold up to ${(MAX_CHARACTERS / 1e6).toFixed(2)} million characters. (Google Drive Help)`,
  "Figma runs a separate process for each open file, and everyone editing it connects to that one. (Figma, 2019)",
];

const PROPOSED = [
  "One server at a time looks after each open document, so its changes have one clear order.",
  "An open connection (WebSocket) from every browser to that server.",
  "Save the change first, then reply. If the server dies, another one loads the list and takes over.",
  "Give every change its own ID, so one that is sent twice is saved once.",
  "Send cursors separately, and never save them: a lost cursor doesn't matter.",
];

const PLAN: [string, string][] = [
  ["0–5", "Agree on the scope: many people typing in one document, plus offline. Leave comments and sharing out unless asked."],
  ["5–10", "Why saving the whole text fails: the last person to save wipes out the others."],
  ["10–25", "The list of changes, positions that move, and one worked example. Spend the most time here."],
  ["25–33", "What the browser keeps, what the server keeps, and what happens when a reply is lost."],
  ["33–40", "One server for each document, full copies, and moving to another server after a crash."],
  ["40–45", "What you gave up, and when you would choose “last one wins” or a CRDT instead: data built so that copies can be joined in any order, without one server deciding."],
];

const RESOURCES: Resource[] = [
  {
    title: "What's different about the new Google Docs: Working together, even apart",
    source: "Google Drive blog (September 21, 2010)",
    url: "https://drive.googleblog.com/2010/09/whats-different-about-new-google-docs_21.html",
    kind: "docs",
    note: "Part 1: why comparing versions and locking paragraphs both fall short, and why a document became a list of changes.",
  },
  {
    title: "What's different about the new Google Docs: Conflict resolution",
    source: "Google Drive blog (September 22, 2010)",
    url: "https://drive.googleblog.com/2010/09/whats-different-about-new-google-docs_22.html",
    kind: "docs",
    note: "Part 2: the three kinds of change, and how one is moved past another.",
  },
  {
    title: "What's different about the new Google Docs: Making collaboration fast",
    source: "Google Drive blog (September 23, 2010)",
    url: "https://drive.googleblog.com/2010/09/whats-different-about-new-google-docs.html",
    kind: "docs",
    note: "Part 3: what the browser and the server each keep, and the “Hello world!” example on this page.",
  },
  {
    title: "How Figma's multiplayer technology works",
    source: "Figma blog (October 2019)",
    url: "https://www.figma.com/blog/how-figmas-multiplayer-technology-works/",
    kind: "docs",
    note: "Why Figma chose something simpler than OT, and what it gave up.",
  },
  {
    title: "Files you can store in Google Drive",
    source: "Google Drive Help",
    url: "https://support.google.com/drive/answer/37603",
    kind: "docs",
    note: "The size limit for one document.",
  },
  {
    title: "About CRDTs",
    source: "crdt.tech",
    url: "https://crdt.tech/",
    kind: "docs",
    note: "The other family of answers: data that can be joined without one server setting the order.",
  },
];

const GoogleDocsVisualizer: React.FC = () => {
  const [move, setMove] = React.useState(true);
  const steps = React.useMemo(() => buildDocsWalk(move), [move]);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 5000 });

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={googleDocsFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      <TwoEdits player={player} move={move} onMove={setMove} />

      <TypeYourself />

      <BreakIt />

      <LongDocument />

      <section aria-labelledby="gd-ways-title" className="space-y-4">
        <SectionTitle id="gd-ways-title" kicker="Ways to merge" title="Four answers to the same problem">
          <p>Each one gives something up. The right one depends on what people edit.</p>
        </SectionTitle>
        <DataTable caption="Four ways to merge two people's edits" head={["How", "What it does", "You gain", "You give up", "Good for"]} rows={WAYS} />
      </section>

      <section aria-labelledby="gd-scale-title" className="space-y-4">
        <SectionTitle id="gd-scale-title" kicker="At scale" title="What it takes to run this">
          <p>Google explained its merging in 2010. It hasn't published how the servers behind it are arranged, or how it works today, so we keep what is known apart from what we would suggest.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2">
          {(
            [
              ["What is known", "Published", KNOWN, C.green],
              ["A design you could propose", "Our suggestion, not published", PROPOSED, C.amber],
            ] as const
          ).map(([title, tag, items, color]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-2.5 p-4 sm:p-5">
              <p className="inline-block rounded-full border px-2.5 py-0.5 text-xs" style={{ color, borderColor: color }}>
                {tag}
              </p>
              <h3 className="font-semibold text-foreground">{title}</h3>
              <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-foreground marker:text-muted-foreground">
                {items.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </Surface>
          ))}
        </div>
      </section>

      <section aria-labelledby="gd-interview-title" className="space-y-4">
        <SectionTitle id="gd-interview-title" kicker="Say it out loud" title="“Design Google Docs” in 45 minutes">
          <p>The short version: store changes, not text. Let one server put them in order. Move each change to fit the ones before it.</p>
        </SectionTitle>
        <DataTable caption="A 45-minute interview plan" head={["Minutes", "Cover"]} rows={PLAN} />
        <h3 className="font-semibold text-foreground">Answers that cost marks</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <Note title="“Save the whole document every second”">Two people save, and the later one wipes out the other.</Note>
          <Note title="“Lock the document”">Then it isn't shared editing. People wait for each other.</Note>
          <Note title="“Use the time to decide the order”">Clocks on two laptops don't agree. Let the server set the order.</Note>
        </div>
      </section>

      <Resources id="gd-res-title" items={RESOURCES} />

      <div id="gd-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={googleDocsGuide} activeStageId={player.current ? googleDocsGuideStepFor(player.current) : null} />
      </div>
    </div>
  );
};

export default GoogleDocsVisualizer;
