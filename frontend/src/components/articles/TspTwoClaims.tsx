// One route, two claims about it: "it is under budget" takes a few additions to
// check, "it is the shortest" means ruling out every other route.

import { Calculator, Search } from "lucide-react";
import * as React from "react";

import { bigLabel, timeLabel, TOWNS } from "../../lib/ml/pnp";
import { isShortest, legsOf, lengthOf, ROUTES, workFor } from "../../lib/ml/tsp";
import { C } from "../ml/colors";
import { Segmented } from "../ml/shared";
import { Surface } from "../ui/surface";

const BUDGET = 290;
const SIZES = [8, 12, 20, 30].map((n) => ({ value: n, label: `${n} towns` }));

const Claim: React.FC<{ title: string; icon: React.ReactNode; button: string; onCheck: () => void; color?: string; children?: React.ReactNode }> = ({ title, icon, button, onCheck, color, children }) => (
  <div className="min-w-0 space-y-2 rounded-xl border-l-4 border-border bg-ink/[0.04] p-4" style={color ? { borderColor: color } : undefined}>
    <p className="text-sm font-semibold text-foreground">{title}</p>
    <button type="button" onClick={onCheck} className="glass-pill glass-hover inline-flex min-h-11 items-center gap-1.5 px-4 text-sm text-foreground">
      {icon} {button}
    </button>
    <div className="text-sm text-muted-foreground" aria-live="polite">
      {children}
    </div>
  </div>
);

export default function TspTwoClaims() {
  const [id, setId] = React.useState<string>("a");
  const [added, setAdded] = React.useState(false);
  const [searched, setSearched] = React.useState(false);
  const [n, setN] = React.useState(20);

  const route = ROUTES.find((r) => r.id === id)!;
  const length = lengthOf(route.order);
  const under = length <= BUDGET;
  const result = React.useMemo(() => (searched ? isShortest(route.order) : null), [searched, route]);
  const work = workFor(n);

  return (
    <Surface variant="card" radius="2xl" className="my-6 min-w-0 space-y-4 p-4 sm:p-5">
      <p className="font-semibold text-foreground">Someone hands you a route. Which claims can you check?</p>
      <Segmented
        label="Route"
        value={id}
        options={ROUTES.map((r) => ({ value: r.id as string, label: r.label }))}
        onChange={(v) => {
          setId(v);
          setAdded(false);
          setSearched(false);
        }}
      />
      <div className="grid gap-4 md:grid-cols-2">
        <svg viewBox="0 0 100 94" className="block w-full rounded-xl border border-ink/[0.06] bg-well/25" role="img" aria-label={`${route.label} visits ${route.order.map((c) => TOWNS[c].name).join(", ")} and returns to ${TOWNS[route.order[0]].name}`}>
          {route.order.map((c, i) => {
            const a = TOWNS[c];
            const b = TOWNS[route.order[(i + 1) % route.order.length]];
            return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={C.teal} strokeWidth={1.2} />;
          })}
          {TOWNS.map((t) => (
            <g key={t.name}>
              <circle cx={t.x} cy={t.y} r={4.6} fill={C.card} stroke={C.fg} strokeWidth={0.7} />
              <text x={t.x} y={t.y + 1.7} textAnchor="middle" fontSize={4.6} fontWeight={700} fill={C.fg}>
                {t.name}
              </text>
            </g>
          ))}
        </svg>
        <div className="space-y-3">
          <Claim title={`Claim 1: this route is ${BUDGET} km or less`} icon={<Calculator className="h-4 w-4" aria-hidden="true" />} button="Add it up" onCheck={() => setAdded(true)} color={added ? (under ? C.green : C.red) : undefined}>
            {added && (
              <p>
                {legsOf(route.order).join(" + ")} = <strong className="text-foreground">{length} km</strong>. {under ? "True." : "False."} That took {route.order.length} roads.
              </p>
            )}
          </Claim>
          <Claim title="Claim 2: no shorter route exists" icon={<Search className="h-4 w-4" aria-hidden="true" />} button="Compare with every route" onCheck={() => setSearched(true)} color={result ? (result.yes ? C.green : C.red) : undefined}>
            {result && (
              <p>
                {result.yes ? "True, but" : `False: there is one of ${result.best} km, and`} this check looked at all <strong className="text-foreground">{result.tried.toLocaleString("en-US")}</strong> routes.
              </p>
            )}
          </Claim>
        </div>
      </div>
      <div className="space-y-3 border-t border-ink/[0.06] pt-4">
        <Segmented label="Now make the map bigger" value={n} options={SIZES} onChange={setN} />
        <dl className="grid gap-2 text-sm sm:grid-cols-2" aria-live="polite">
          <div className="rounded-xl bg-well/20 p-3">
            <dt className="text-muted-foreground">Claim 1</dt>
            <dd className="font-semibold text-foreground">{work.add} roads to add up</dd>
          </div>
          <div className="rounded-xl bg-well/20 p-3">
            <dt className="text-muted-foreground">Claim 2, comparing every route</dt>
            <dd className="font-semibold text-foreground">
              {bigLabel(work.routes)} routes: {timeLabel(work.routes)}
            </dd>
          </div>
        </dl>
      </div>
      <p className="text-xs text-muted-foreground">Times assume a billion routes a second. Cleverer methods than comparing every route exist, but none is known that is always fast.</p>
    </Surface>
  );
}
