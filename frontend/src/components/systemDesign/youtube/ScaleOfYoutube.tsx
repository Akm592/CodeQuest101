// How big YouTube is: official figures with their dates, uploads per second
// to day, and the encoding work those uploads create for a choice of sizes and
// formats. Every figure is in the model with its source.

import * as React from "react";

import {
  type Codec,
  CODEC_WORK,
  COUNTRIES,
  encodeLoad,
  LANGUAGES,
  short,
  SHORTS_VIEWS_PER_DAY,
  SIZES,
  type Span,
  UPLOAD_HOURS_PER_MIN,
  uploadedIn,
  VCU_GAIN,
  VIDEOS_PER_DAY,
  WATCH_HOURS_PER_DAY,
} from "../../../lib/sysdesign/youtube";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented, Stat } from "../../ml/shared";
import { Surface } from "../../ui/surface";

const SPANS: { value: Span; label: string }[] = [
  { value: "second", label: "Second" },
  { value: "minute", label: "Minute" },
  { value: "hour", label: "Hour" },
  { value: "day", label: "Day" },
];

const CODEC_SETS: { value: string; label: string; codecs: Codec[] }[] = [
  { value: "h264", label: "H.264", codecs: ["H.264"] },
  { value: "both", label: "H.264 + VP9", codecs: ["H.264", "VP9"] },
];

const Big: React.FC<{ value: string; children: React.ReactNode }> = ({ value, children }) => (
  <div className="rounded-xl border border-ink/[0.06] bg-well/20 px-4 py-3">
    <dd className="font-mono text-xl font-bold tabular-nums text-primary sm:text-2xl">{value}</dd>
    <dt className="mt-0.5 text-sm text-muted-foreground">{children}</dt>
  </div>
);

const n = (x: number) => x.toLocaleString("en-US");

const ScaleOfYoutube: React.FC = () => {
  const [span, setSpan] = React.useState<Span>("second");
  const [sizes, setSizes] = React.useState(6);
  const [set, setSet] = React.useState("both");
  const codecs = CODEC_SETS.find((c) => c.value === set)!.codecs;
  const load = encodeLoad(sizes, codecs);
  return (
    <section aria-labelledby="yt-size-title" className="space-y-4">
      <SectionTitle id="yt-size-title" kicker="The real thing" title="How big YouTube is">
        <p>Before the design, the size of the problem. These are YouTube's and Google's own figures, each with its date. YouTube gives fewer exact numbers than it used to.</p>
      </SectionTitle>

      <dl className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Big value={`${UPLOAD_HOURS_PER_MIN}+ hours`}>of video uploaded every minute (YouTube, 2021)</Big>
        <Big value={`${short(VIDEOS_PER_DAY)}+`}>videos uploaded a day, on average (YouTube, current)</Big>
        <Big value={`${short(WATCH_HOURS_PER_DAY)} hours`}>watched a day, the last official figure (2017)</Big>
        <Big value={`${short(SHORTS_VIEWS_PER_DAY)}+`}>Shorts views a day (YouTube, 2025)</Big>
      </dl>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Surface variant="card" radius="2xl" className="space-y-3 p-4">
          <Segmented label="Uploaded in an average…" value={span} onChange={setSpan} options={SPANS} />
          <dl aria-live="polite">
            <dd className="font-mono text-2xl font-bold tabular-nums text-foreground">{short(uploadedIn(span))}</dd>
            <dt className="text-sm text-muted-foreground">hours of video</dt>
          </dl>
          <p className="text-xs text-muted-foreground">Our arithmetic from 500 hours a minute. Every second, more video arrives than one person could watch in a working day.</p>
        </Surface>

        <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-4">
          <h3 className="font-semibold text-foreground">The encoding bill</h3>
          <div className="flex flex-wrap gap-x-6 gap-y-3">
            <Segmented label="Sizes, from 144p up" value={sizes} onChange={setSizes} options={[4, 6, 8].map((s) => ({ value: s, label: `${s} (to ${SIZES[s - 1]})` }))} />
            <Segmented label="Formats" value={set} onChange={setSet} options={CODEC_SETS.map(({ value, label }) => ({ value, label }))} />
          </div>
          <dl className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2" aria-live="polite">
            <Stat label="Versions of every video" value={String(load.versions)} />
            <Stat label="Hours of encoding every minute, in H.264 hours" value={n(load.work)} />
          </dl>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Every uploaded hour is encoded once per version, and VP9 takes {CODEC_WORK.VP9} times the computing of H.264. It makes smaller files, so it's cheaper to send. AV1, the next format,
            compresses better still and costs even more to encode. That bill is why YouTube built its own encoding chip, {VCU_GAIN[0]} to {VCU_GAIN[1]} times more efficient than its earlier
            software.
          </p>
        </Surface>
      </div>
      <p className="text-xs text-muted-foreground">
        Sources: YouTube's blog (2017, 2021) and press page, which also says YouTube has localized versions in over {COUNTRIES} countries and {LANGUAGES} languages, and Google's 2021 paper on the
        chip. The Shorts figure counts a swipe past as a view since March 2025, so it can't be compared with older counts. All under Resources.
      </p>
    </section>
  );
};

export default ScaleOfYoutube;
