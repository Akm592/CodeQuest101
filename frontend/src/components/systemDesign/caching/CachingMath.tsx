// "The maths, step by step" for the Caching page: average latency from the
// hit rate, the load left for the database, why skew matters, and what
// happens when the database is asked for more than it can do. Every figure
// is checked against the simulator's own run.

import * as React from "react";

import { averageLatency, CACHE_MS, DB_CAPACITY, DB_MS, DB_WORKERS, KEYS, RUN_SECONDS, runTraffic, SKEW } from "../../../lib/sysdesign/caching";
import { Zipf } from "../../../lib/sysdesign/sim";
import { C } from "../../ml/colors";
import { SectionTitle, Step } from "../../ml/mathBlocks";

const RATE = 300;
const SIZE = 100;
const pct = (x: number) => `${(x * 100).toFixed(0)}%`;

const CachingMath: React.FC = () => {
  const run = React.useMemo(() => runTraffic({ cacheSize: SIZE, policy: "lru", skew: "strong", rate: RATE, shift: false }), []);
  const none = React.useMemo(() => runTraffic({ cacheSize: 0, policy: "lru", skew: "strong", rate: RATE, shift: false }), []);
  const h = run.total.hitRate;
  const dbLoad = (1 - h) * RATE;
  const strong = new Zipf(KEYS, SKEW.strong.s).topShare(SIZE);
  const growth = RATE - DB_CAPACITY;
  const predictedQueue = growth * RUN_SECONDS;

  return (
    <section aria-labelledby="sd-math-title" className="space-y-4">
      <SectionTitle id="sd-math-title" kicker="Back-of-the-envelope" title="The maths, step by step">
        <p>
          The numbers an interviewer expects you to estimate, worked with the simulator's settings: {RATE} requests a second, a {SIZE}-key LRU
          cache, few hot keys. Each result is checked against what the simulation measured.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="Average latency from the hit rate" plain="Every request pays for the cache lookup; only misses also pay for the database.">
          <p>average = t_cache + (1 − hit rate) × t_db</p>
          <p>
            = {CACHE_MS} + (1 − {h.toFixed(2)}) × {DB_MS} = <span style={{ color: C.green }}>{averageLatency(h).toFixed(1)} ms</span>
            {"  "}(without a cache: {averageLatency(0)} ms)
          </p>
          <p className="text-muted-foreground">
            90% hits gives {averageLatency(0.9).toFixed(1)} ms; 99% gives {averageLatency(0.99).toFixed(1)} ms. Going from 90% to 99% cuts the misses
            tenfold, which matters more than the 9 points suggest.
          </p>
        </Step>

        <Step n={2} title="What still reaches the database" plain="Only misses do. That is the real reason to cache: protecting the database." tone="backward">
          <p>
            database load = (1 − hit rate) × traffic = (1 − {h.toFixed(2)}) × {RATE} = <span style={{ color: C.green }}>{Math.round(dbLoad)} req/s</span>
          </p>
          <p>
            capacity = {DB_WORKERS} workers × (1000 ms ÷ {DB_MS} ms) = {DB_CAPACITY} req/s, so it is {pct(dbLoad / DB_CAPACITY)} busy
          </p>
          <p className="text-muted-foreground">Simulated: {run.total.dbReads.toLocaleString()} database reads in {RUN_SECONDS} s = {Math.round(run.total.dbReads / RUN_SECONDS)} req/s.</p>
        </Step>

        <Step n={3} title="Why skew decides the hit rate" plain="If the cache holds the most popular keys, its hit rate is roughly their share of the traffic.">
          <p>
            Zipf (s = {SKEW.strong.s}): top {SIZE} of {KEYS.toLocaleString()} keys = {pct(strong)} of requests
          </p>
          <p>Uniform: top {SIZE} of {KEYS.toLocaleString()} keys = {pct(SIZE / KEYS)} of requests</p>
          <p className="text-muted-foreground">
            The simulated LRU cache reached {pct(h)}: a little below the ideal {pct(strong)}, because it starts empty and sometimes holds a less
            popular key that was used recently.
          </p>
        </Step>

        <Step n={4} title="Above capacity, the queue grows without limit" plain="With no cache, all 300 req/s hit a database that can do 200. The extra 100 a second pile up." tone="backward">
          <p>
            queue growth = arrivals − capacity = {RATE} − {DB_CAPACITY} = {growth} req/s
          </p>
          <p>
            after {RUN_SECONDS} s: {growth} × {RUN_SECONDS} ≈ <span style={{ color: C.redText }}>{predictedQueue.toLocaleString()} waiting</span>
            {"  "}(simulated: {none.total.maxQueue.toLocaleString()})
          </p>
          <p>
            wait at the back ≈ queue ÷ capacity = {predictedQueue.toLocaleString()} ÷ {DB_CAPACITY} = {(predictedQueue / DB_CAPACITY).toFixed(0)} s
            {"  "}(simulated p99: {(none.total.p99 / 1000).toFixed(1)} s)
          </p>
          <p className="text-muted-foreground">
            Latency doesn't rise gently near the limit: once arrivals pass capacity it grows for as long as the overload lasts. That is why
            systems are sized to run well below 100% busy.
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default CachingMath;
