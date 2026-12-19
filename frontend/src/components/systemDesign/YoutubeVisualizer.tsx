// Case study: Design YouTube. How one video gets from Priya's phone to
// Kabir's: its size, one video hop by hop, four failures to handle yourself,
// adaptive streaming, caching near viewers, the database story, what is known
// about the design, and how to tell it in an interview.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { youtubeGuide, youtubeGuideStepFor } from "../../lib/guides/systemDesignGuides";
import { buildVideoWalk, DB_STEPS, type Scenario, SCENARIOS } from "../../lib/sysdesign/youtube";
import { C } from "../ml/colors";
import { SectionTitle } from "../ml/mathBlocks";
import { type Resource, Resources } from "../ml/Resources";
import { ConceptFigures } from "../ml/shared";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import { youtubeFigures } from "./figures/youtubeFigures";
import { DataTable, Note } from "./upi/parts";
import BreakIt from "./youtube/BreakIt";
import LongTail from "./youtube/LongTail";
import ScaleOfYoutube from "./youtube/ScaleOfYoutube";
import Streaming from "./youtube/Streaming";
import VideoFlow from "./youtube/VideoFlow";

const JUMPS: [string, string][] = [
  ["#yt-size-title", "How big it is"],
  ["#yt-flow-title", "One video"],
  ["#yt-break-title", "Break it yourself"],
  ["#yt-stream-title", "Adaptive streaming"],
  ["#yt-cache-title", "Caching"],
  ["#yt-db-title", "The database"],
  ["#yt-scale-title", "At scale"],
  ["#yt-interview-title", "In the interview"],
  ["#yt-res-title", "Resources"],
  ["#yt-guide", "Summary and code"],
];

const KNOWN = [
  "Uploads can be resumed: each has its own session link, which answers “308 Resume Incomplete” with the bytes it has. (YouTube's upload guide)",
  "Encoding runs on YouTube's own chip, 20 to 33 times more efficient than its earlier software; the next generation adds AV1. (2021)",
  "Streams use the MPEG-DASH format, in both H.264 and VP9: every version cut into chunks the player picks from. (Google case study, since 2015)",
  "Google's servers inside internet providers serve typically 70–90% of cacheable traffic. (Google)",
  "Vitess was built at YouTube in 2010 to scale MySQL, and is now open source. (vitess.io)",
  "Views are checked for real people; counts may be slowed or frozen meanwhile, and low-quality plays are discarded. (YouTube Help)",
  "Over 98% of copyright management happens through Content ID, which matches uploads against rights holders' reference files. (Google, 2016)",
  "Recommendations run in two stages: a few hundred candidates out of millions, then a ranking of those. (Google paper, 2016)",
];

const PROPOSED = [
  "Uploads go straight to storage through the session link, so app servers never carry video bytes.",
  "Originals and versions in object storage, copied across regions; video details in a database split by video ID.",
  "Encoding as a queue of small jobs, one per piece and version, each with a timeout, and publish when all are done.",
  "New videos from big channels copied to caches before the rush; on a miss, one fetch per chunk, with everyone else waiting for it.",
  "View counts kept in counters split across machines and added up every few seconds, with fraud checks in a separate pipeline.",
];

const PLAN: [string, string][] = [
  ["0–5", "Agree on the scope: upload, process, watch. Leave comments, search and live streams out unless asked."],
  ["5–10", "Estimate: 500 hours a minute is about 8 hours of video every second, times the number of versions to encode. Watching is far bigger than uploading, so size for reads."],
  ["10–18", "Upload: a resumable session, the original stored first, then “Processing”."],
  ["18–26", "Processing: pieces × versions as jobs on many machines, retries, the copyright check alongside, publish when everything is done."],
  ["26–38", "Watching: a manifest, chunks, the player choosing a quality, caches near viewers and the long tail. Spend the most time here."],
  ["38–45", "Data and scale: video details split across databases, view counts, and what happens when a machine or a cache fails."],
];

const RESOURCES: Resource[] = [
  {
    title: "Reimagining video infrastructure to empower YouTube",
    source: "YouTube blog (April 2021)",
    url: "https://blog.youtube/inside-youtube/new-era-video-infrastructure/",
    kind: "docs",
    note: "Why YouTube built its own encoding chip: over 500 hours uploaded a minute, VP9's cost, AV1 next, and 20–33× better efficiency.",
  },
  {
    title: "Warehouse-Scale Video Acceleration: Co-design and Deployment in the Wild",
    source: "Google, ASPLOS 2021",
    url: "https://research.google/pubs/warehouse-scale-video-acceleration-co-design-and-deployment-in-the-wild/",
    kind: "paper",
    note: "The paper behind the chip: how encoding is spread over a whole data centre, and how failures are handled.",
  },
  {
    title: "Resumable Uploads",
    source: "YouTube Data API",
    url: "https://developers.google.com/youtube/v3/guides/using_resumable_upload_protocol",
    kind: "docs",
    note: "The upload session, “308 Resume Incomplete”, the Range header, and growing waits between retries.",
  },
  {
    title: "YouTube HTML5 VP9 case study",
    source: "Google Developers",
    url: "https://developers.google.com/media/pdf/Youtube-HTML5-VP9-Case-Study.pdf",
    kind: "paper",
    note: "How YouTube streams with MPEG-DASH in H.264 and VP9 since moving to HTML5 in 2015, and what VP9 saved.",
  },
  {
    title: "Introduction to Google Global Cache",
    source: "Google",
    url: "https://support.google.com/interconnect/answer/9058809?hl=en",
    kind: "docs",
    note: "Google's servers inside internet providers: who provides what, and the 70–90% of cacheable traffic they typically serve.",
  },
  {
    title: "History of Vitess",
    source: "vitess.io",
    url: "https://vitess.io/docs/overview/history/",
    kind: "docs",
    note: "How YouTube's MySQL went from one server to copies to split data, and why the routing moved out of the app.",
  },
  {
    title: "How engagement metrics are counted",
    source: "YouTube Help",
    url: "https://support.google.com/youtube/answer/2991785?hl=en",
    kind: "docs",
    note: "Why counts can slow down or freeze while views are checked, and which plays are thrown away.",
  },
  {
    title: "YouTube does away with its practice of displaying “301+” views",
    source: "TechCrunch (August 2015)",
    url: "https://techcrunch.com/2015/08/05/youtube-does-away-with-its-wretched-practice-of-displaying-301-views",
    kind: "docs",
    note: "The famous 301 freeze, and the change to showing views YouTube is confident are real as they come in.",
  },
  {
    title: "Continuing to create value while fighting piracy: an update",
    source: "Google (July 2016)",
    url: "https://blog.google/company-news/outreach-and-initiatives/public-policy/continuing-to-create-value-while/",
    kind: "docs",
    note: "Content ID: over 98% of copyright management on YouTube, and what rights holders choose to do with matches.",
  },
  {
    title: "Deep Neural Networks for YouTube Recommendations",
    source: "Google, RecSys 2016",
    url: "https://research.google/pubs/pub45530/",
    kind: "paper",
    note: "The two-stage design: candidate generation, then ranking.",
  },
  {
    title: "YouTube for Press",
    source: "YouTube",
    url: "https://blog.youtube/press/",
    kind: "docs",
    note: "The current official figures: 20 million+ uploads a day, 200 billion+ Shorts views a day, 100+ countries.",
  },
  {
    title: "You know what's cool? A billion hours",
    source: "YouTube blog (February 2017)",
    url: "https://blog.youtube/news-and-events/you-know-whats-cool-billion-hours/",
    kind: "docs",
    note: "The last official daily watch-time figure.",
  },
];

const YoutubeVisualizer: React.FC = () => {
  const steps = React.useMemo(() => buildVideoWalk(), []);
  const player = useAlgorithmPlayer(steps, { initialDelayMs: 1800 });
  const [scenario, setScenario] = React.useState<Scenario>(SCENARIOS[0]);
  const [pick, setPick] = React.useState<string | null>(null);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={youtubeFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      <ScaleOfYoutube />

      <VideoFlow player={player} />

      <BreakIt
        scenario={scenario}
        pick={pick}
        onScenario={(s) => {
          setScenario(s);
          setPick(null);
        }}
        onPick={setPick}
      />

      <Streaming />

      <LongTail />

      <section aria-labelledby="yt-db-title" className="space-y-4">
        <SectionTitle id="yt-db-title" kicker="The database" title="From one MySQL server to Vitess">
          <p>
            Videos live in storage, but their details (title, channel, who can see it, its versions) live in a database. YouTube's grew the way most do, one fix at a time, until it built a tool
            that is now used well beyond YouTube.
          </p>
        </SectionTitle>
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {DB_STEPS.map((s, i) => (
            <li key={s.title}>
              <Surface variant="card" radius="2xl" className="h-full space-y-1.5 p-4">
                <p className="font-mono text-xs text-primary">Step {i + 1}</p>
                <h3 className="font-semibold text-foreground">{s.title}</h3>
                <p className="text-sm leading-relaxed text-muted-foreground">{s.text}</p>
              </Surface>
            </li>
          ))}
        </ol>
        <p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">
          Vitess started at YouTube in 2010, was open-sourced, and became a graduated Cloud Native Computing Foundation project in 2019. Sources disagree on whether YouTube still runs it today, so
          take this as history. The lesson holds either way: split the data by a key, and keep the knowledge of where each row lives out of the app.
        </p>
      </section>

      <section aria-labelledby="yt-scale-title" className="space-y-4">
        <SectionTitle id="yt-scale-title" kicker="At scale" title="What it takes to run this">
          <p>YouTube publishes parts of its design, mostly the parts Google sells or shares with others. This section keeps what is known apart from what we would suggest.</p>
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

      <section aria-labelledby="yt-interview-title" className="space-y-4">
        <SectionTitle id="yt-interview-title" kicker="Say it out loud" title="“Design YouTube” in 45 minutes">
          <p>
            The short version: make uploads resumable and store the original first, encode small pieces in parallel into every version, and let the player pick chunks from caches close to
            viewers.
          </p>
        </SectionTitle>
        <DataTable caption="A 45-minute interview plan" head={["Minutes", "Cover"]} rows={PLAN} />
        <h3 className="font-semibold text-foreground">Answers that cost marks</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Note title="“Stream the file from our servers”">Millions of streams from one place would swamp it. Serve chunks from caches near viewers.</Note>
          <Note title="“The upload server encodes it”">Slow, and one crash loses everything. Queue small jobs on many machines.</Note>
          <Note title="“Send the best quality”">On a weak connection it stops every few seconds. Let the player choose per chunk.</Note>
          <Note title="“Add 1 to the view count in the database on every play”">A viral video makes one row the hottest in the system, and bots get counted.</Note>
        </div>
      </section>

      <Resources id="yt-res-title" items={RESOURCES} />

      <div id="yt-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={youtubeGuide} activeStageId={player.current ? youtubeGuideStepFor(player.current) : null} />
      </div>
    </div>
  );
};

export default YoutubeVisualizer;
