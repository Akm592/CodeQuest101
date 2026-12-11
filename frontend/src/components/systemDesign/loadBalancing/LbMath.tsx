// "The maths, step by step" for the Load Balancing page: capacity, how busy
// the servers are, why random splitting is slower than one shared queue (and
// how close "least busy" gets to it), and how many servers to run. Every
// figure is checked against the simulator's own runs.

import * as React from "react";

import { mmcMeanResponse } from "../../../lib/sysdesign/engine/analytic";
import { PER_SERVER, runLb, SERVER_MS, WORKERS } from "../../../lib/sysdesign/loadBalancing";
import { C } from "../../ml/colors";
import { SectionTitle, Step } from "../../ml/mathBlocks";

const SERVERS = 4;
const RATE = 300;
/** Each request crosses two hops each way (users ↔ balancer ↔ server) at 0.5 ms each. */
const HOPS_MS = 2;
const TARGET = 1000;
const HEADROOM = 0.7;

const LbMath: React.FC = () => {
  // Averaged over a few seeds: one 20-second run is noisy enough to drift several percent from the formula.
  const run = (policy: "random" | "leastOutstanding") => {
    const runs = [1, 2, 3, 4].map((seed) => runLb({ servers: SERVERS, rate: RATE, policy, slow: false, crash: false, healthCheckMs: 3000, seed }).total);
    const avg = (f: (t: (typeof runs)[number]) => number) => runs.reduce((a, t) => a + f(t), 0) / runs.length;
    return { mean: avg((t) => t.mean), p99: avg((t) => t.p99) };
  };
  const random = React.useMemo(() => run("random"), []);
  const least = React.useMemo(() => run("leastOutstanding"), []);
  const util = RATE / (SERVERS * PER_SERVER);
  const perServer = RATE / SERVERS;
  const split = mmcMeanResponse(WORKERS, perServer / 1000, SERVER_MS) + HOPS_MS;
  const pooled = mmcMeanResponse(WORKERS * SERVERS, RATE / 1000, SERVER_MS) + HOPS_MS;
  const needed = Math.ceil(TARGET / (PER_SERVER * HEADROOM));

  return (
    <section aria-labelledby="lb-math-title" className="space-y-4">
      <SectionTitle id="lb-math-title" kicker="Back-of-the-envelope" title="The maths, step by step">
        <p>
          Worked with the simulator's settings: {SERVERS} servers, each with {WORKERS} workers at about {SERVER_MS} ms a request, and {RATE} requests a
          second. Each result is checked against what the simulation measured.
        </p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="What one server can handle" plain="Workers divided by the time each request takes.">
          <p>
            capacity = workers ÷ time per request = {WORKERS} ÷ {SERVER_MS / 1000} s = <span style={{ color: C.green }}>{PER_SERVER} requests a second</span>
          </p>
          <p>
            {SERVERS} servers: {SERVERS} × {PER_SERVER} = {SERVERS * PER_SERVER} a second in total.
          </p>
        </Step>
        <Step n={2} title="How busy they are" plain="Utilisation is traffic over capacity. Waiting grows sharply as it nears 100%.">
          <p>
            utilisation = {RATE} ÷ {SERVERS * PER_SERVER} = <span style={{ color: C.amber }}>{Math.round(util * 100)}%</span>
          </p>
          <p className="text-muted-foreground">Above 100% no policy helps: the queues grow by the difference every second, as in the live run with too much traffic.</p>
        </Step>
        <Step n={3} title="Random splitting: four separate queues" plain="Each server gets a quarter of the traffic and its own queue. A request can wait at a busy server while another is free.">
          <p>
            each server: {perServer} a second into {WORKERS} workers (an M/M/{WORKERS} queue). Its mean time, from the Erlang C formula, plus {HOPS_MS} ms of network:
          </p>
          <p>
            predicted <span style={{ color: C.amber }}>{split.toFixed(1)} ms</span> · simulated with Random (average of 4 runs): {random.mean.toFixed(1)} ms
          </p>
        </Step>
        <Step n={4} title="One shared queue: the best any policy can do" plain="If every request could go to whichever worker frees up first, the 4 servers would act like one big server.">
          <p>
            {WORKERS * SERVERS} workers sharing {RATE} a second (an M/M/{WORKERS * SERVERS} queue): predicted{" "}
            <span style={{ color: C.green }}>{pooled.toFixed(1)} ms</span> · simulated with Least busy (average of 4 runs): {least.mean.toFixed(1)} ms
          </p>
          <p className="text-muted-foreground">
            Least busy gets almost all the way there, and its p99 is {Math.round(least.p99)} ms against {Math.round(random.p99)} ms for random. Same servers, same
            traffic: only the choice changed.
          </p>
        </Step>
        <Step n={5} title="How many servers to run" plain="Plan to run at most about 70% busy, so bursts and a lost server don't push you over 100%." tone="update">
          <p>
            for {TARGET.toLocaleString()} requests a second: {TARGET.toLocaleString()} ÷ ({PER_SERVER} × {HEADROOM}) = {(TARGET / (PER_SERVER * HEADROOM)).toFixed(1)} →{" "}
            <span style={{ color: C.green }}>{needed} servers</span>, and one more so a failure doesn't overload the rest ({needed + 1}).
          </p>
          <p className="text-muted-foreground">
            Check the failure case: losing one of {SERVERS} servers at {RATE} a second leaves {RATE} ÷ {(SERVERS - 1) * PER_SERVER} = {Math.round((100 * RATE) / ((SERVERS - 1) * PER_SERVER))}%
            busy, right at the edge. That is why the crash in the live run hurts.
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default LbMath;
