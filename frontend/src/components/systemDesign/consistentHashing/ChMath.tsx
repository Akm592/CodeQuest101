// "The maths, step by step" for the Consistent Hashing page: how many keys
// move with mod N and with the ring, how uneven one spot per server is, how
// virtual nodes shrink the spread, the hot-key limit, and the lookup cost.
// Every formula is shown next to what the page's own rings measure.

import * as React from "react";

import { atScale, harmonic, hottestKeyShare, predictedSpread, ringStats, SCALE_KEYS } from "../../../lib/sysdesign/consistentHashing";
import { C } from "../../ml/colors";
import { SectionTitle, Step } from "../../ml/mathBlocks";

const N = 4;
const SPREAD_N = 8;
const VNODES = [1, 10, 100, 200];
const pct = (x: number, d = 0) => `${(x * 100).toFixed(d)}%`;

const ChMath: React.FC = () => {
  const grow = React.useMemo(() => atScale(N, 200), []);
  const spread = React.useMemo(() => VNODES.map((v) => ({ v, ...ringStats(SPREAD_N, v, 200) })), []);
  const hn = harmonic(SPREAD_N);
  const hot = hottestKeyShare();

  return (
    <section aria-labelledby="ch-math-title" className="space-y-4">
      <SectionTitle id="ch-math-title" kicker="Back-of-the-envelope" title="The maths, step by step">
        <p>Each result is checked against the page's own rings: {SCALE_KEYS.toLocaleString()} keys, and for the averages 200 rings with different server names.</p>
      </SectionTitle>
      <ol className="space-y-3">
        <Step n={1} title="hash mod N: almost every key moves" plain="A key keeps its server only if hash mod N and hash mod (N + 1) happen to agree, which is true for about 1 key in N + 1.">
          <p>
            going from {N} to {N + 1} servers: moved ≈ N ÷ (N + 1) = {N} ÷ {N + 1} = <span style={{ color: C.redText }}>{pct(N / (N + 1))}</span> · measured:{" "}
            {pct(grow.movedMod, 1)}
          </p>
        </Step>
        <Step n={2} title="The ring: only the new server's share moves" plain="The new server takes over one arc. With enough virtual nodes its arcs add up to about 1/(N + 1) of the ring, and only the keys in them move.">
          <p>
            moved ≈ 1 ÷ (N + 1) = 1 ÷ {N + 1} = <span style={{ color: C.green }}>{pct(1 / (N + 1))}</span> · measured with 200 virtual nodes: {pct(grow.movedRing, 1)}
          </p>
          <p className="text-muted-foreground">That is the minimum possible: the new server has to end up with its fair share of keys from somewhere.</p>
        </Step>
        <Step n={3} title="One spot per server is lopsided" plain="N random spots cut the ring into N arcs of very different lengths. On average the biggest is H_N times the fair share, where H_N = 1 + 1/2 + … + 1/N ≈ ln N + 0.58.">
          <p>
            {SPREAD_N} servers: H<sub>{SPREAD_N}</sub> = <span style={{ color: C.amber }}>{hn.toFixed(2)}×</span> the fair share · measured over 200 rings:{" "}
            {spread[0].maxOverMean.toFixed(2)}×
          </p>
          <p className="text-muted-foreground">So the unluckiest server does well over twice its share of the work, and runs out of room or CPU first.</p>
        </Step>
        <Step n={4} title="Virtual nodes shrink the spread" plain="With V spots per server, each server's share is the sum of V small arcs. Its typical distance from the fair share (relative standard deviation) is √((N − 1) ÷ (N·V + 1)), roughly 1 ÷ √V.">
          <div className="overflow-x-auto">
            <table className="w-full max-w-md text-sm tabular-nums">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-1 pr-3 font-medium">Virtual nodes</th>
                  <th className="py-1 pr-3 font-medium">Predicted spread</th>
                  <th className="py-1 pr-3 font-medium">Measured</th>
                  <th className="py-1 font-medium">Biggest share</th>
                </tr>
              </thead>
              <tbody>
                {spread.map((s) => (
                  <tr key={s.v} className="border-t border-ink/10">
                    <td className="py-1 pr-3 font-mono">{s.v}</td>
                    <td className="py-1 pr-3 font-mono">±{pct(predictedSpread(SPREAD_N, s.v))}</td>
                    <td className="py-1 pr-3 font-mono">±{pct(s.spread)}</td>
                    <td className="py-1 font-mono">{s.maxOverMean.toFixed(2)}×</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-muted-foreground">
            100 times the spots only makes it 10 times more even, because of the square root. That's why real systems use around 100 to 256 virtual nodes and stop
            there.
          </p>
        </Step>
        <Step n={5} title="A hot key can't be spread" plain="Virtual nodes spread keys, not requests for one key. If one key gets a big share of the traffic, its server gets all of it.">
          <p>
            with Zipf popularity over {SCALE_KEYS.toLocaleString()} keys the top key gets 1 ÷ H<sub>{SCALE_KEYS.toLocaleString()}</sub> ={" "}
            <span style={{ color: C.redText }}>{pct(hot, 1)}</span> of all requests. Each of 8 servers' fair share is {pct(1 / 8, 1)}, so that one key is already{" "}
            {pct(hot * 8)} of a server's fair load, before its other keys.
          </p>
        </Step>
        <Step n={6} title="Finding a key's server" plain="The ring is a sorted list of N·V positions, so a lookup is one binary search." tone="update">
          <p>
            1,000 servers × 200 virtual nodes = 200,000 spots: log₂ 200,000 ≈ <span style={{ color: C.green }}>18 comparisons</span> per lookup, and a few megabytes
            of memory on every client.
          </p>
        </Step>
      </ol>
    </section>
  );
};

export default ChMath;
