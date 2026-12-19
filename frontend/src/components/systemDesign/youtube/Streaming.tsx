// Adaptive streaming: thirty 4-second chunks over a steady connection, a
// tunnel or a shaky one, with the player always asking for 1080p, always for
// 240p, or choosing for every chunk.

import * as React from "react";

import { bandwidth, CHUNK_S, CHUNKS, type Network, play, type Policy, QUALITIES } from "../../../lib/sysdesign/youtube";
import { C } from "../../ml/colors";
import { SectionTitle } from "../../ml/mathBlocks";
import { Segmented, Stat } from "../../ml/shared";
import { Surface } from "../../ui/surface";
import { Note } from "../upi/parts";

const NETWORKS: { value: Network; label: string }[] = [
  { value: "steady", label: "Steady Wi-Fi" },
  { value: "tunnel", label: "Through a tunnel" },
  { value: "shaky", label: "Shaky 4G" },
];
const POLICIES: { value: Policy; label: string }[] = [
  { value: "highest", label: "Always 1080p" },
  { value: "lowest", label: "Always 240p" },
  { value: "adaptive", label: "Choose per chunk" },
];
const TOP = QUALITIES.length - 1;
const MAX_MBPS = 10;
const secs = (s: number) => (s === 0 ? "none" : `${s < 10 ? s.toFixed(1) : Math.round(s)} s`);

const Streaming: React.FC = () => {
  const [net, setNet] = React.useState<Network>("tunnel");
  const [policy, setPolicy] = React.useState<Policy>("highest");
  const r = React.useMemo(() => play(net, policy), [net, policy]);
  const bw = bandwidth(net);
  return (
    <section aria-labelledby="yt-stream-title" className="space-y-4">
      <SectionTitle id="yt-stream-title" kicker="Adaptive streaming" title="The player chooses, chunk by chunk">
        <p>
          Every version is cut into chunks a few seconds long, so the player can change quality between any two of them. It asks for the next chunk in the best quality it thinks will arrive
          before the video it has runs out.
        </p>
      </SectionTitle>
      <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap gap-x-6 gap-y-3">
          <Segmented label="Connection" value={net} onChange={setNet} options={NETWORKS} />
          <Segmented label="Player" value={policy} onChange={setPolicy} options={POLICIES} />
        </div>
        <div className="grid gap-5 md:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]">
          <div className="min-w-0 space-y-3">
            <div>
              <p className="pb-1 text-xs text-muted-foreground">Connection speed, Mbps</p>
              <div role="img" aria-label={`Connection speed for each of ${CHUNKS} chunks, from ${Math.min(...bw)} to ${Math.max(...bw)} Mbps`} className="flex h-16 items-end gap-0.5 border-b border-ink/25">
                {bw.map((b, i) => (
                  <span key={i} className="flex-1 rounded-t-sm bg-viz-compare/70" style={{ height: `${(b / MAX_MBPS) * 100}%` }} />
                ))}
              </div>
            </div>
            <div>
              <p className="pb-1 text-xs text-muted-foreground">Quality the player asked for</p>
              <div
                role="img"
                aria-label={`Quality of each chunk: ${r.picks.map((q) => QUALITIES[q].name).join(", ")}`}
                className="flex h-24 items-end gap-0.5 border-b border-ink/25"
              >
                {r.picks.map((q, i) => (
                  <span
                    key={i}
                    className="flex-1 rounded-t-sm"
                    style={{ height: `${((q + 1) / (TOP + 1)) * 100}%`, background: q === TOP ? C.green : q >= 2 ? C.teal : C.amber }}
                  />
                ))}
              </div>
              <div className="flex justify-between gap-2 pt-1 text-xs text-muted-foreground">
                <span>Chunk 1</span>
                <span>Bar height: 240p to 1080p</span>
                <span>Chunk {CHUNKS}</span>
              </div>
            </div>
          </div>
          <div className="space-y-3" aria-live="polite">
            <dl className="space-y-2">
              <Stat label="Wait before the first frame" value={secs(r.startup)} />
              <Stat label="Frozen while watching" value={secs(r.stalled)} />
              <Stat label="Average picture" value={`${Math.round(r.avgLines)} lines`} />
              <Stat label="Quality changes" value={String(r.switches)} />
            </dl>
          </div>
        </div>
        <p className="text-sm text-foreground">
          {policy === "highest"
            ? r.stalled > 0
              ? "Sharp when it plays, but the connection can't keep up, so the video keeps stopping to load."
              : "Fine on a fast, steady connection, but the first frame takes longest."
            : policy === "lowest"
              ? "It never stops, but everyone gets a blurry picture, even on fast Wi-Fi."
              : "It starts small, climbs while chunks arrive quickly, and drops before the buffer runs dry."}
        </p>
        <p className="text-xs text-muted-foreground">
          A model, not YouTube's player: {CHUNKS} chunks of {CHUNK_S} seconds, example bitrates from {QUALITIES[0].mbps} Mbps (240p) to {QUALITIES[TOP].mbps} Mbps (1080p), and a simple
          rule. YouTube's own rule isn't published.
        </p>
      </Surface>
      <div className="grid gap-3 md:grid-cols-2">
        <Note title="A list, then chunks">
          The player first fetches a short list (a manifest, in the MPEG-DASH format YouTube uses) of every version and where its chunks are. After that, every request is just one chunk of one
          version.
        </Note>
        <Note title="Chunks suit caches">
          Each chunk is a small, ordinary file with its own address, so any cache can keep it. Two viewers watching in the same quality ask for the very same files.
        </Note>
      </div>
    </section>
  );
};

export default Streaming;
