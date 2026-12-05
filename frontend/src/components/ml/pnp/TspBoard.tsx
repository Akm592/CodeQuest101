// "Find vs check": build a delivery route by clicking towns. The verifier
// checks it in about 2n steps; the brute-force finder has to try every route.

import { Check, Eraser, Search, Undo2, Wand2, X } from "lucide-react";
import * as React from "react";

import { bruteForceTour, dist, nearestNeighbour, tourCount, TOWNS, verifyTour } from "../../../lib/ml/pnp";
import { Surface } from "../../ui/surface";
import { C } from "../colors";
import { Stat } from "../shared";

const BEST = bruteForceTour(TOWNS);
const NEAREST = nearestNeighbour(TOWNS);
/** Budget: 8% above the true shortest, so good routes pass and sloppy ones fail. */
const BUDGET = Math.round(BEST.length * 1.08);

const Btn: React.FC<{ onClick: () => void; disabled?: boolean; children: React.ReactNode }> = ({ onClick, disabled, children }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="glass-pill glass-hover inline-flex min-h-9 items-center gap-1.5 px-3.5 text-sm text-foreground disabled:opacity-40"
  >
    {children}
  </button>
);

const TspBoard: React.FC = () => {
  const [route, setRoute] = React.useState<number[]>([]);
  const [searching, setSearching] = React.useState<number | null>(null);
  const [note, setNote] = React.useState<string>("");
  const timer = React.useRef<number | null>(null);

  React.useEffect(() => () => void (timer.current !== null && cancelAnimationFrame(timer.current)), []);

  const total = Number(tourCount(TOWNS.length));
  const verdict = route.length ? verifyTour(TOWNS, route, BUDGET) : null;
  const busy = searching !== null;

  const stopSearch = () => {
    if (timer.current !== null) cancelAnimationFrame(timer.current);
    timer.current = null;
  };

  const add = (i: number) => {
    if (busy || route.includes(i)) return;
    setNote("");
    setRoute([...route, i]);
  };

  const find = () => {
    setRoute([]);
    setNote("");
    const start = performance.now();
    const run = (now: number) => {
      const p = Math.min(1, (now - start) / 1600);
      setSearching(Math.round(p * total));
      if (p < 1) timer.current = requestAnimationFrame(run);
      else {
        timer.current = null;
        setSearching(null);
        setRoute(BEST.order);
        setNote(`Brute force tried all ${total.toLocaleString("en-US")} routes to find this one. Checking it took ${BEST.order.length * 2} steps.`);
      }
    };
    timer.current = requestAnimationFrame(run);
  };

  const legs: [number, number][] = route.slice(1).map((c, i) => [route[i], c]);
  if (route.length === TOWNS.length) legs.push([route[route.length - 1], route[0]]);
  const routeLen = legs.reduce((sum, [a, b]) => sum + dist(TOWNS[a], TOWNS[b]), 0);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-3 sm:p-4">
        <svg viewBox="0 0 100 100" className="block aspect-square w-full max-w-[34rem] rounded-xl border border-ink/[0.06] bg-well/25" role="group" aria-label="Eight towns: click them in the order you want to visit">
          {legs.map(([a, b]) => (
            <line
              key={`${a}-${b}`}
              x1={TOWNS[a].x}
              y1={TOWNS[a].y}
              x2={TOWNS[b].x}
              y2={TOWNS[b].y}
              stroke={verdict?.ok ? C.green : C.amber}
              strokeWidth={1.2}
              strokeLinecap="round"
            />
          ))}
          {TOWNS.map((t, i) => {
            const at = route.indexOf(i);
            const visited = at >= 0;
            return (
              <g
                key={t.name}
                role="button"
                tabIndex={busy || visited ? -1 : 0}
                aria-label={`Town ${t.name}${visited ? `, stop ${at + 1}` : ", not visited yet"}`}
                onClick={() => add(i)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), add(i))}
                className={busy || visited ? "outline-none" : "cursor-pointer outline-none"}
              >
                <circle cx={t.x} cy={t.y} r={5.2} fill={visited ? C.teal : C.card} stroke={i === 0 ? C.amber : C.fg} strokeWidth={0.8} />
                <text x={t.x} y={t.y + 1.8} textAnchor="middle" fontSize={5} fontWeight={700} fill={visited ? "hsl(var(--primary-foreground))" : C.fg} style={{ pointerEvents: "none" }}>
                  {visited ? at + 1 : t.name}
                </text>
              </g>
            );
          })}
        </svg>
        <div className="flex flex-wrap gap-2">
          <Btn onClick={() => setRoute((r) => r.slice(0, -1))} disabled={busy || !route.length}>
            <Undo2 className="h-4 w-4" /> Undo
          </Btn>
          <Btn onClick={() => (setRoute([]), setNote(""))} disabled={busy || !route.length}>
            <Eraser className="h-4 w-4" /> Clear
          </Btn>
          <Btn
            onClick={() => (setRoute(NEAREST.order), setNote(`"Always go to the nearest town" is instant, but gives ${NEAREST.length.toFixed(0)}: ${NEAREST.length > BUDGET ? "over budget" : "within budget"}. A quick guess isn't always good enough.`))}
            disabled={busy}
          >
            <Wand2 className="h-4 w-4" /> Nearest-town shortcut
          </Btn>
        </div>
        <p className="text-xs text-muted-foreground">Click the towns in the order you want to visit them. The trip returns to your first town at the end.</p>
      </Surface>

      <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-4">
        <p className="text-sm font-semibold text-foreground">The question: is there a round trip through all 8 towns of length {BUDGET} or less?</p>
        <dl className="grid grid-cols-3 gap-2">
          <Stat label="Budget" value={BUDGET} />
          <Stat label="Your route" value={route.length > 1 ? routeLen.toFixed(0) : "–"} tone={verdict?.ok ? C.green : undefined} />
          <Stat label="Towns visited" value={`${route.length} / ${TOWNS.length}`} />
        </dl>
        <div className="min-h-[5.5rem] rounded-xl border border-ink/[0.06] bg-well/20 p-3 text-sm" aria-live="polite">
          {verdict ? (
            <>
              <p className="flex items-center gap-2 font-semibold" style={{ color: verdict.ok ? C.green : C.redText }}>
                {verdict.ok ? <Check className="h-4 w-4" /> : <X className="h-4 w-4" />} {verdict.ok ? "Yes: valid route" : "Not yet"}
              </p>
              <p className="mt-1 text-muted-foreground">{verdict.reason}</p>
              <p className="mt-1 text-xs text-muted-foreground">Checking took {verdict.steps} small steps, however you got here.</p>
            </>
          ) : (
            <p className="text-muted-foreground">Build a route. The check runs as you click: one step per leg and one per town.</p>
          )}
        </div>
        <div className="space-y-2 border-t border-ink/[0.06] pt-3">
          <Btn onClick={busy ? stopSearch : find}>
            <Search className="h-4 w-4" /> {busy ? "Searching…" : "Find the best route for me"}
          </Btn>
          <p className="font-mono text-sm tabular-nums text-foreground">
            {busy ? `Routes tried: ${searching!.toLocaleString("en-US")} of ${total.toLocaleString("en-US")}` : `${total.toLocaleString("en-US")} possible routes with 8 towns`}
          </p>
          {note && <p className="text-sm leading-relaxed text-muted-foreground">{note}</p>}
        </div>
      </Surface>
    </div>
  );
};

export default TspBoard;
