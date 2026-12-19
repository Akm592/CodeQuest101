// The long tail: a cache inside an internet provider holds only the most
// watched videos, yet serves most plays. Pick how much it holds.

import * as React from "react";

import { CACHE_SHARES, CATALOG, GGC_SHARE, hitRate } from "../../../lib/sysdesign/youtube";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented, Stat } from "../../ml/shared";
import { Surface } from "../../ui/surface";
import { Note } from "../upi/parts";

const pct = (x: number) => `${Number((x * 100).toFixed(x < 0.001 ? 2 : x < 0.01 ? 1 : 0))}%`;
const n = (x: number) => Math.round(x).toLocaleString("en-US");

const LongTail: React.FC = () => {
  const [share, setShare] = React.useState<number>(0.01);
  const hit = hitRate(share);
  return (
    <section aria-labelledby="yt-cache-title" className="space-y-4">
      <SectionTitle id="yt-cache-title" kicker="Caching close to viewers" title="A small cache, most of the plays">
        <p>
          Google puts its own servers inside internet providers' buildings, free, and the provider gives them space, power and a connection. Popular videos are served from there, without
          crossing the wider internet. Why can a small cache serve so much?
        </p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
        <Segmented label="The cache holds the most-watched" value={share} onChange={setShare} options={CACHE_SHARES.map((s) => ({ value: s, label: pct(s) }))} />
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
          <div className="min-w-0 space-y-2">
            <p className="text-xs text-muted-foreground">Plays served from the cache</p>
            <div className="h-8 overflow-hidden rounded-lg border border-ink/20 bg-well/30" role="img" aria-label={`${pct(hit)} of plays served from the cache`}>
              <div className="h-full bg-viz-found transition-[width] duration-300" style={{ width: `${hit * 100}%` }} />
            </div>
            <div className="relative h-2" aria-hidden="true">
              <span
                className="absolute inset-y-0 rounded-sm border-x-2 border-primary/70 bg-primary/20"
                style={{ left: `${GGC_SHARE[0] * 100}%`, width: `${(GGC_SHARE[1] - GGC_SHARE[0]) * 100}%` }}
              />
            </div>
            <p className="text-xs text-muted-foreground">Marked band: Google's caches typically serve 70–90% of cacheable traffic.</p>
          </div>
          <dl className="space-y-2" aria-live="polite">
            <Stat label="Videos in the cache" value={`${n(CATALOG * share)} of ${n(CATALOG)}`} />
            <Stat label="Plays it serves" value={pct(hit)} />
          </dl>
        </div>
        <p className="text-sm text-foreground">
          Plays pile up on a few videos. In this model the top 1% of videos get about two-thirds of the plays, and the remaining 99% share the rest, a few plays each. Those rarely watched videos
          are the expensive ones: they come from Google's own network every time.
        </p>
        <p className="text-xs text-muted-foreground">
          A model: {n(CATALOG)} videos, each watched in proportion to 1 ÷ its rank (a Zipf curve, common for popularity). The 70–90% band is Google's published figure for its caches inside
          internet providers.
        </p>
      </Surface>
      <div className="grid gap-3 md:grid-cols-2">
        <Note title="Good for the provider too">
          A provider usually pays for traffic that leaves its network. Video served from inside it is cheaper for them and faster for their customers.
        </Note>
        <Note title="Same idea as the Caching page">
          Keep the hot items close and fetch the rest on a miss. Here the “hot items” are video chunks, and close means inside the viewer's own internet provider.
        </Note>
      </div>
    </section>
  );
};

export default LongTail;
