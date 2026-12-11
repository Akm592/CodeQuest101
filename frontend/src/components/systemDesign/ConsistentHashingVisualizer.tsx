// Consistent Hashing: the third System Design page. An interactive hash ring
// (add and remove servers, virtual nodes, copies), a step-by-step look at a
// server joining, the same questions at 10,000 keys (how even, how much
// moves, where a hot key lands), the maths, and what goes wrong.

import * as React from "react";

import { useAlgorithmPlayer } from "../../hooks/useAlgorithmPlayer";
import { consistentHashingGuide, consistentHashingGuideStepFor } from "../../lib/guides/systemDesignGuides";
import {
  atScale,
  buildChWalk,
  compareMoves,
  hash32,
  hottestKeyShare,
  movedKeys,
  NODE_POOL,
  place,
  Ring,
  RING_KEYS,
  RING_SIZE,
  SCALE_KEYS,
  WALK_NEW,
  walkOrder,
} from "../../lib/sysdesign/consistentHashing";
import { cn } from "../../lib/utils";
import { Slider } from "../ui/slider";
import { Surface } from "../ui/surface";
import AlgorithmGuidePanel from "../Visualizer/AlgorithmGuide";
import VisualizerControls from "../Visualizer/VisualizerControls";
import { C } from "../ml/colors";
import { SectionTitle } from "../ml/mathBlocks";
import { type Resource, Resources } from "../ml/Resources";
import { ConceptFigures, Plot, Segmented, Stat } from "../ml/shared";
import ChMath from "./consistentHashing/ChMath";
import { HashRing } from "./consistentHashing/HashRing";
import { nodeColor } from "./consistentHashing/nodeColor";
import { consistentHashingFigures } from "./figures/consistentHashingFigures";

const JUMPS: [string, string][] = [
  ["#ch-ring-title", "Play with the ring"],
  ["#ch-walk-title", "A server joins"],
  ["#ch-scale-title", "At scale"],
  ["#ch-math-title", "The maths"],
  ["#ch-wrong-title", "What goes wrong"],
  ["#ch-interview-title", "In the interview"],
  ["#ch-res-title", "Resources"],
  ["#ch-guide", "Summary"],
];

const RESOURCES: Resource[] = [
  {
    title: "Consistent Hashing",
    source: "Tom White",
    url: "https://tom-e-white.com/2007/11/consistent-hashing.html",
    kind: "course",
    note: "The classic short explanation: why mod N hurts a cache, the ring, virtual nodes (“replicas”) and a small Java implementation.",
  },
  {
    title: "Consistent Hashing and Random Trees",
    source: "Karger, Lehman, Leighton, Panigrahy, Levine & Lewin (1997)",
    url: "https://www.cs.princeton.edu/courses/archive/fall09/cos518/papers/chash.pdf",
    kind: "paper",
    note: "The paper that introduced consistent hashing, to spread web caching without hot spots. The idea behind Akamai.",
  },
  {
    title: "Dynamo: Amazon's Highly Available Key-value Store",
    source: "DeCandia et al., SOSP 2007",
    url: "https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf",
    kind: "paper",
    note: "Section 4 is the ring in production: virtual nodes, copies on the next servers clockwise (the preference list) and adding servers without downtime.",
  },
  {
    title: "Dynamo (architecture)",
    source: "Apache Cassandra docs",
    url: "https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html",
    kind: "docs",
    note: "How Cassandra uses a token ring with virtual nodes, places replicas, and keeps membership with gossip.",
  },
  {
    title: "Redis cluster specification",
    source: "redis.io",
    url: "https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/",
    kind: "docs",
    note: "The alternative to a ring: 16,384 fixed hash slots (CRC16 of the key) assigned to nodes, with hash tags to keep related keys together.",
  },
  {
    title: "A Fast, Minimal Memory, Consistent Hash Algorithm",
    source: "Lamping & Veach, Google (2014)",
    url: "https://arxiv.org/abs/1406.2294",
    kind: "paper",
    note: "Jump consistent hash: a few lines of code, no ring in memory and near-perfect balance, for servers numbered 0 to N − 1.",
  },
  {
    title: "Consistent Hashing with Bounded Loads",
    source: "Google Research blog (2017)",
    url: "https://research.google/blog/consistent-hashing-with-bounded-loads/",
    kind: "paper",
    note: "Cap every server at a little over its fair share and send overflow to the next one clockwise. Used in HAProxy and Google Cloud Pub/Sub.",
  },
];

const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;
const VNODE_OPTIONS = [1, 3, 10].map((v) => ({ value: v, label: String(v) }));
const COPY_OPTIONS = [1, 2, 3].map((v) => ({ value: v, label: String(v) }));
const SCALE_VNODES = [1, 10, 100, 200].map((v) => ({ value: v, label: String(v) }));
const VIEW_OPTIONS = [
  { value: "keys" as const, label: "Keys" },
  { value: "traffic" as const, label: "Requests (popular keys)" },
];

const LabeledSlider: React.FC<{ id: string; label: string; shown: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }> = ({
  id,
  label,
  shown,
  value,
  min,
  max,
  step,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-baseline justify-between gap-2">
      <label htmlFor={id} className="text-sm font-medium text-muted-foreground">
        {label}
      </label>
      <span className="font-mono text-sm tabular-nums text-foreground">{shown}</span>
    </div>
    <Slider id={id} value={[value]} min={min} max={max} step={step} onValueChange={([v]) => onChange(v)} aria-label={label} />
  </div>
);

const ConsistentHashingVisualizer: React.FC = () => {
  // --- The interactive ring
  const [nodes, setNodes] = React.useState<string[]>(["A", "B", "C", "D"]);
  const [change, setChange] = React.useState<{ before: string[]; what: string } | null>(null);
  const [vnodes, setVnodes] = React.useState(1);
  const [copies, setCopies] = React.useState(1);
  const [selected, setSelected] = React.useState<string | null>("user:1");
  const ring = React.useMemo(() => new Ring(nodes, vnodes), [nodes, vnodes]);
  const placed = React.useMemo(() => place(ring), [ring]);
  const moved = React.useMemo(() => (change ? movedKeys(place(new Ring(change.before, vnodes)), placed) : new Set<string>()), [change, vnodes, placed]);
  const moves = React.useMemo(() => (change ? compareMoves(change.before, nodes, vnodes) : null), [change, nodes, vnodes]);
  const shares = ring.shares();
  const counts = Object.fromEntries(nodes.map((n) => [n, placed.filter((p) => p.owner === n).length]));
  const sel = placed.find((p) => p.key === selected);
  const selCopies = sel ? ring.owners(sel.h, copies) : [];

  const toggle = (n: string) => {
    const on = nodes.includes(n);
    if (on && nodes.length === 1) return;
    const next = NODE_POOL.filter((x) => (x === n ? !on : nodes.includes(x)));
    setChange({ before: nodes, what: `${on ? "Removed" : "Added"} server ${n}` });
    setNodes(next);
  };
  const changeVnodes = (v: number) => {
    setVnodes(v);
    setChange(null);
  };

  // --- Walkthrough
  const walkSteps = React.useMemo(() => buildChWalk(), []);
  const walk = useAlgorithmPlayer(walkSteps, { initialDelayMs: 900 });
  const ws = walk.current ?? walkSteps[0];
  const walkRing = React.useMemo(() => new Ring(ws.nodes), [ws.nodes]);
  const walkKeys = React.useMemo(() => walkOrder(), []);
  const firstOwners = walkSteps[0].owners;

  // --- At scale
  const [scaleN, setScaleN] = React.useState(8);
  const [scaleV, setScaleV] = React.useState(1);
  const [view, setView] = React.useState<"keys" | "traffic">("keys");
  const scale = React.useMemo(() => atScale(scaleN, scaleV), [scaleN, scaleV]);
  const bars = view === "keys" ? scale.keyShare : scale.trafficShare;
  const top = Math.max(...bars, 1.6 / scaleN);
  const hot = hottestKeyShare();
  const busiestTraffic = Math.max(...scale.trafficShare);

  return (
    <div className="space-y-10">
      <div className="space-y-6">
        <ConceptFigures figures={consistentHashingFigures} />
        <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted-foreground">Jump to:</span>
          {JUMPS.map(([href, label]) => (
            <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
              {label}
            </a>
          ))}
        </nav>
      </div>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="ch-ring-title" className="space-y-4">
        <SectionTitle id="ch-ring-title" kicker="Try it" title="Play with the ring">
          <p>
            {RING_KEYS.length} keys (user:1 to user:{RING_KEYS.length}) and up to {NODE_POOL.length} servers. Each key belongs to the first server clockwise from
            it. Add or remove a server and the keys that changed server get a green ring. Click a key to see its walk.
          </p>
        </SectionTitle>

        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
          <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-4 sm:p-5">
            <HashRing
              ring={ring}
              keys={placed}
              moved={moved}
              selected={selected}
              onSelect={(k) => setSelected((s) => (s === k ? null : k))}
              copies={copies}
              highlight={change && change.what.startsWith("Added") ? change.what.slice(-1) : null}
              label={`Hash ring with servers ${nodes.join(", ")}, ${vnodes} spot${vnodes > 1 ? "s" : ""} each, and ${RING_KEYS.length} keys`}
              centre={
                <>
                  <span className="block font-mono text-base font-semibold text-foreground">{nodes.length} servers</span>
                  {nodes.length * vnodes} spots · {RING_KEYS.length} keys
                </>
              }
            />
            <p className="min-h-[3rem] text-sm text-foreground" aria-live="polite">
              {sel ? (
                <>
                  <span className="font-mono font-semibold">{sel.key}</span> hashes to {pct(sel.h / RING_SIZE, 1)} of the way round. The first server clockwise is{" "}
                  <span className="font-semibold" style={{ color: nodeColor(sel.owner) }}>
                    {sel.owner}
                  </span>
                  {copies > 1 ? `. ${copies} copies go to the next ${selCopies.length} different servers: ${selCopies.join(", ")}.` : "."}
                  {copies > selCopies.length && ` Only ${selCopies.length} server${selCopies.length > 1 ? "s" : ""} exist${selCopies.length > 1 ? "" : "s"}.`}
                </>
              ) : (
                "Click a key (a small dot inside the ring) to see which server it belongs to."
              )}
            </p>
          </Surface>

          <div className="flex min-w-0 flex-col gap-4">
            <Surface variant="card" radius="2xl" className="space-y-4 p-4">
              <div className="space-y-1.5">
                <span className="block text-sm font-medium text-muted-foreground">Servers (tap to add or remove)</span>
                <div className="flex flex-wrap gap-1.5">
                  {NODE_POOL.map((n) => {
                    const on = nodes.includes(n);
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={on}
                        aria-label={`Server ${n}${on ? ", on" : ", off"}`}
                        disabled={on && nodes.length === 1}
                        onClick={() => toggle(n)}
                        className={cn(
                          "flex min-h-9 min-w-11 items-center justify-center gap-1.5 rounded-full border px-3 text-sm font-semibold transition-colors disabled:opacity-50",
                          on ? "border-ink/20 bg-ink/[0.08] text-foreground" : "border-dashed border-ink/20 text-muted-foreground hover:text-foreground",
                        )}
                      >
                        <span className="h-2.5 w-2.5 rounded-full" style={{ background: on ? nodeColor(n) : "transparent", border: `1.5px solid ${nodeColor(n)}` }} />
                        {n}
                      </button>
                    );
                  })}
                </div>
              </div>
              <Segmented label="Spots per server (virtual nodes)" value={vnodes} onChange={changeVnodes} options={VNODE_OPTIONS} />
              <Segmented label="Copies of each key" value={copies} onChange={setCopies} options={COPY_OPTIONS} />
            </Surface>

            <Surface variant="card" radius="2xl" className="space-y-3 p-4">
              <p className="text-sm font-semibold text-foreground">{change ? change.what : "Add or remove a server"}</p>
              <dl className="grid grid-cols-2 gap-2">
                <Stat label="Moved on the ring" value={moves ? `${moves.ring} of ${moves.total}` : "–"} tone={moves ? C.green : undefined} />
                <Stat label="With hash mod N" value={moves ? `${moves.mod} of ${moves.total}` : "–"} tone={moves ? C.redText : undefined} />
              </dl>
              <ul className="space-y-1.5" aria-label="Share of the ring and keys per server">
                {nodes.map((n) => (
                  <li key={n} className="grid grid-cols-[1.25rem_minmax(0,1fr)_auto] items-center gap-2 text-xs">
                    <span className="font-semibold text-foreground">{n}</span>
                    <span className="h-2.5 overflow-hidden rounded-full bg-ink/[0.07]">
                      <span className="block h-full rounded-full" style={{ width: `${Math.min(100, shares[n] * 100)}%`, background: nodeColor(n) }} />
                    </span>
                    <span className="font-mono tabular-nums text-muted-foreground">
                      {pct(shares[n])} · {counts[n]} key{counts[n] === 1 ? "" : "s"}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">Bars: share of the ring each server owns. A fair share would be {pct(1 / nodes.length)}.</p>
            </Surface>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="ch-walk-title" className="space-y-4">
        <SectionTitle id="ch-walk-title" kicker="Up close" title="A server joins, key by key">
          <p>
            Four servers, one spot each, and {walkKeys.length} keys. Server {WALK_NEW} joins; step through the keys in clockwise order and check which ones change
            server.
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <div className="grid items-start gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <HashRing
              ring={walkRing}
              keys={walkKeys.map((k) => ({ key: k, h: hash32(k), owner: ws.owners[k] }))}
              moved={new Set(ws.moved)}
              current={ws.key ?? null}
              highlight={ws.phase === "start" ? null : WALK_NEW}
              label={`Ring with servers ${ws.nodes.join(", ")} and ${walkKeys.length} keys`}
              centre={
                <>
                  <span className="block font-mono text-base font-semibold text-foreground">{ws.moved.length} moved</span>
                  {ws.checked.length} of {walkKeys.length} checked
                </>
              }
            />
            <ol className="grid grid-cols-1 gap-1 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2" aria-label="Keys in clockwise order">
              {walkKeys.map((k) => {
                const isCur = ws.key === k;
                const done = ws.checked.includes(k);
                const wasMoved = ws.moved.includes(k);
                return (
                  <li
                    key={k}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-sm",
                      isCur ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : "",
                      wasMoved ? "border-viz-found bg-viz-found/15" : done ? "border-viz-visited/60 bg-viz-visited/10" : "border-ink/10",
                    )}
                  >
                    <span className="font-mono">
                      {k}
                      <span className="ml-1.5 text-[11px] text-muted-foreground">{pct(hash32(k) / RING_SIZE, 1)}</span>
                    </span>
                    <span className="font-mono text-xs font-semibold">
                      <span style={{ color: nodeColor(firstOwners[k]) }}>{firstOwners[k]}</span>
                      {wasMoved && (
                        <>
                          {" → "}
                          <span style={{ color: nodeColor(ws.owners[k]) }}>{ws.owners[k]}</span>
                        </>
                      )}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
          <VisualizerControls
            status={walk.status}
            onPlay={walk.play}
            onPause={walk.pause}
            onReset={walk.reset}
            onStepForward={walk.stepForward}
            onStepBack={walk.stepBack}
            delayMs={walk.delayMs}
            onDelayChange={walk.setDelayMs}
            minDelayMs={300}
            maxDelayMs={3000}
            stepMs={100}
            stepIndex={walk.index}
            stepCount={walk.stepCount}
          />
          <p className="min-h-[2.5rem] text-sm text-foreground" aria-live="polite">
            {walk.current ? ws.explanation : "Press Step to add server E."}
          </p>
          <p className="border-t border-ink/10 pt-3 text-sm text-muted-foreground">
            The percentage next to each key is its spot on the ring. Only keys between {WALK_NEW}'s spot and the server before it can move, and they all move to{" "}
            {WALK_NEW}. With hash mod N the same change moves {ws.modMoved} of {walkKeys.length}.
          </p>
        </Surface>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="ch-scale-title" className="space-y-4">
        <SectionTitle id="ch-scale-title" kicker="At scale" title="10,000 keys: how even, and what moves">
          <p>
            The same ring with {SCALE_KEYS.toLocaleString()} keys. Each bar is one server's share. Switch to requests to give the keys realistic popularity (a few
            keys get most of the traffic, as on the Caching page).
          </p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-4 md:grid-cols-3">
            <LabeledSlider id="ch-servers" label="Servers" shown={String(scaleN)} value={scaleN} min={2} max={16} step={1} onChange={setScaleN} />
            <Segmented label="Virtual nodes per server" value={scaleV} onChange={setScaleV} options={SCALE_VNODES} />
            <Segmented label="Share of" value={view} onChange={setView} options={VIEW_OPTIONS} />
          </div>
          <div className="mx-auto max-w-xl">
            <Plot xDomain={[0, scaleN]} yDomain={[0, top * 1.15]} width={400} height={220} label={`Share of ${view === "keys" ? "keys" : "requests"} on each of ${scaleN} servers`}
              background={(s) =>
                bars.map((_, i) => (
                  <text key={i} x={s.x(i + 0.5)} y={s.y(0) + 14} textAnchor="middle" fontSize={10} fill={C.muted}>
                    {i + 1}
                  </text>
                ))
              }
            >
              {(s) => (
                <>
                  {bars.map((b, i) => {
                    const x0 = s.x(i + 0.12);
                    const x1 = s.x(i + 0.88);
                    const isHot = view === "traffic" && i === scale.hotNode;
                    return (
                      <g key={i}>
                        <rect x={x0} y={s.y(b)} width={x1 - x0} height={s.y(0) - s.y(b)} rx={2} fill={isHot ? C.red : C.teal} fillOpacity={0.75} />
                        {scaleN <= 10 && (
                          <text x={(x0 + x1) / 2} y={s.y(b) - 4} textAnchor="middle" fontSize={10} fill={C.fg}>
                            {pct(b)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                  <line x1={s.x(0)} x2={s.x(scaleN)} y1={s.y(1 / scaleN)} y2={s.y(1 / scaleN)} stroke={C.fg} strokeDasharray="4 3" strokeWidth={1} />
                </>
              )}
            </Plot>
          </div>
          <p className="-mt-2 text-center text-xs text-muted-foreground">
            Servers 1 to {scaleN} · dashed line: the fair share, {pct(1 / scaleN, 1)}
            {view === "traffic" ? " · red: the server holding the most popular key" : ""}
          </p>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Stat label="Busiest server (keys)" value={`${scale.maxOverMean.toFixed(2)}× fair`} tone={scale.maxOverMean > 1.5 ? C.redText : undefined} />
            <Stat label="Quietest server (keys)" value={`${scale.minOverMean.toFixed(2)}× fair`} />
            <Stat label={`Add server ${scaleN + 1}: ring moves`} value={pct(scale.movedRing, 1)} tone={C.green} />
            <Stat label="hash mod N would move" value={pct(scale.movedMod, 1)} tone={C.redText} />
          </dl>
          <p className="text-sm text-foreground">
            {view === "keys"
              ? scaleV === 1
                ? `With one spot each, the busiest server holds ${scale.maxOverMean.toFixed(1)}× its fair share and the quietest ${scale.minOverMean.toFixed(2)}×. Try 100 virtual nodes.`
                : `With ${scaleV} spots each, every server is within ${pct(Math.max(scale.maxOverMean - 1, 1 - scale.minOverMean))} of its fair share. Adding a server moves ${pct(scale.movedRing, 1)} of keys (the ideal is ${pct(1 / (scaleN + 1), 1)}); hash mod N would move ${pct(scale.movedMod)}.`
              : `The most popular key alone gets ${pct(hot, 1)} of all requests, and all of them go to server ${scale.hotNode + 1} (red). The busiest server takes ${pct(busiestTraffic, 1)} of requests against a fair ${pct(1 / scaleN, 1)}. More virtual nodes even out keys, not one key's requests.`}
          </p>
        </Surface>
      </section>

      <ChMath />

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="ch-wrong-title" className="space-y-4">
        <SectionTitle id="ch-wrong-title" kicker="In production" title="What goes wrong">
          <p>Consistent hashing solves placement. These are the problems that are left, and the follow-ups interviewers like.</p>
        </SectionTitle>
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {[
            ["Hot keys", "A celebrity's profile or a viral post gets a big share of all requests, and all of them hit the one server that owns it. Put a cache in front, keep extra copies of that key, or split it into key#1…key#k and spread the reads."],
            ["Too few virtual nodes", "With one spot per server, some servers own two or three times their share and fill up first. Use 100 to 256 spots per server; give a bigger machine more spots so it gets more keys."],
            ["Moving keys isn't free", "A new cache server starts empty, so its keys miss and fall through to the database until it warms up. A new database server must copy its range before it takes traffic; add servers one at a time."],
            ["Clients must agree on the server list", "If one client still thinks server C exists and another doesn't, they send the same key to different places. Keep membership in one place (ZooKeeper, etcd, or gossip as in Cassandra) and roll changes out carefully."],
            ["Copies on the same machine", "Walking clockwise can hit two spots of the same server. Skip servers you already picked, and in a real cluster also skip servers in the same rack or zone, or one failure loses every copy."],
            ["Range queries get hard", "Hashing scatters neighbouring keys, so “all orders from last week” has to ask every server. If you need ranges, partition by key range instead (and watch for hot ranges)."],
          ].map(([title, body]) => (
            <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
              <h3 className="font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
            </Surface>
          ))}
        </div>
      </section>

      {/* ------------------------------------------------------------------ */}
      <section aria-labelledby="ch-interview-title" className="space-y-4">
        <SectionTitle id="ch-interview-title" kicker="Say it out loud" title="Sharding with consistent hashing in an interview">
          <p>When the data or traffic is too big for one machine (a distributed cache, a key-value store, a big table), walk through these.</p>
        </SectionTitle>
        <Surface variant="card" radius="2xl" className="p-4 sm:p-5">
          <ol className="list-decimal space-y-2 pl-5 text-sm leading-relaxed text-foreground marker:text-primary">
            <li><span className="font-semibold">Why split:</span> say the numbers, for example 5 TB of data against about 1 TB per machine, or 200,000 reads a second against 50,000 per server.</li>
            <li><span className="font-semibold">The key:</span> partition by something every request carries and that spreads evenly, like user_id. A key with a few huge values (country) makes hot shards.</li>
            <li><span className="font-semibold">Placement:</span> not hash mod N, because adding a server would move almost everything. Consistent hashing with around 100–200 virtual nodes per server moves only about 1/N.</li>
            <li><span className="font-semibold">Copies:</span> store each key on the next 3 different servers clockwise, in different zones. Reads and writes can wait for a majority (2 of 3).</li>
            <li><span className="font-semibold">Changes:</span> a new server copies its arcs from its neighbours, then starts serving them. Membership lives in a coordination service or gossip so every client agrees.</li>
            <li><span className="font-semibold">Hot keys:</span> a cache in front, extra copies, or splitting the key. Mention them before the interviewer asks.</li>
            <li><span className="font-semibold">Alternatives:</span> Redis Cluster's 16,384 fixed hash slots, rendezvous hashing, jump hash, or range partitioning when you need range queries.</li>
          </ol>
        </Surface>
      </section>

      <Resources id="ch-res-title" items={RESOURCES} />

      <div id="ch-guide" className="scroll-mt-20">
        <AlgorithmGuidePanel guide={consistentHashingGuide} activeStageId={walk.current ? consistentHashingGuideStepFor(walk.current) : null} />
      </div>
    </div>
  );
};

export default ConsistentHashingVisualizer;
