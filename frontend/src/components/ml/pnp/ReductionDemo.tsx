// Reduction: any SAT puzzle can be rewritten as "find a group of mutually-friendly nodes" (Clique).
// Solve one and you've solved the other.

import { Check, Search, X } from "lucide-react";
import * as React from "react";

import {
  assignmentFromClique,
  findClique,
  type Formula,
  formulaVars,
  litLabel,
  SAT_FORMULA,
  toCliqueGraph,
  UNSAT_FORMULA,
} from "../../../lib/ml/pnp";
import { Surface } from "../../ui/surface";
import { C, CLUSTER } from "../colors";
import { Segmented } from "../shared";

type Which = "sat" | "unsat";

const FORMULAS: Record<Which, { label: string; f: Formula }> = {
  sat: { label: "A solvable puzzle", f: SAT_FORMULA },
  unsat: { label: "An impossible puzzle", f: UNSAT_FORMULA },
};

const clauseText = (c: Formula[number]) => `(${c.map(litLabel).join(" ∨ ")})`;

const ReductionDemo: React.FC = () => {
  const [which, setWhich] = React.useState<Which>("sat");
  const [solved, setSolved] = React.useState(false);
  const f = FORMULAS[which].f;
  const g = React.useMemo(() => toCliqueGraph(f), [f]);
  const clique = React.useMemo(() => findClique(g), [g]);
  const vars = formulaVars(f);

  const N = g.nodes.length;
  const pos = g.nodes.map((_, i) => {
    const a = (i / N) * Math.PI * 2 - Math.PI / 2;
    return { x: 160 + 100 * Math.cos(a), y: 130 + 100 * Math.sin(a) };
  });
  const inClique = new Set(solved && clique ? clique : []);
  const cliqueEdge = (a: number, b: number) => inClique.has(a) && inClique.has(b);
  const assignment = clique ? assignmentFromClique(g, clique, vars) : null;
  const names = ["x", "y", "z"];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Surface variant="card" radius="2xl" className="min-w-0 space-y-3 p-4">
        <Segmented
          label="Pick a puzzle"
          value={which}
          onChange={(w) => {
            setWhich(w);
            setSolved(false);
          }}
          options={(Object.keys(FORMULAS) as Which[]).map((k) => ({ value: k, label: FORMULAS[k].label }))}
        />
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">Puzzle (SAT)</p>
          <p className="mt-1 text-sm text-muted-foreground">Can you set each of {vars === 3 ? "x, y, z" : "x, y"} to true or false so that every bracket has at least one true item?</p>
          <ul className="mt-2 space-y-1">
            {f.map((c, i) => (
              <li key={i} className="flex items-center gap-2 font-mono text-sm text-foreground">
                <span className="h-3 w-3 rounded-full" style={{ background: CLUSTER[i % CLUSTER.length] }} />
                {clauseText(c)}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-ink/[0.06] bg-well/20 p-3 text-sm leading-relaxed text-muted-foreground">
          <strong className="text-foreground">The rewrite:</strong> make one node for every item in a bracket (colour = which bracket). Join two nodes with a line if they're in <em>different</em> brackets and don't contradict
          (x and ¬x can't both be true). Now a group of <strong className="text-foreground">{g.k} nodes that are all joined to each other</strong> (a clique) picks one true item from every bracket: exactly a solution.
        </div>
        <button
          type="button"
          onClick={() => setSolved(true)}
          disabled={solved}
          className="glass-pill glass-hover inline-flex min-h-9 items-center gap-1.5 px-3.5 text-sm text-foreground disabled:opacity-40"
        >
          <Search className="h-4 w-4" /> Look for a group of {g.k}
        </button>
        {solved && (
          <div className="rounded-xl border border-ink/[0.06] bg-well/20 p-3 text-sm" aria-live="polite">
            {clique && assignment ? (
              <>
                <p className="flex items-center gap-2 font-semibold" style={{ color: C.green }}>
                  <Check className="h-4 w-4" /> Found a group of {g.k}
                </p>
                <p className="mt-1 text-muted-foreground">
                  Read it back as an answer: {assignment.map((v, i) => `${names[i]} = ${v ? "true" : "false"}`).join(", ")}. Every bracket now has a true item, so the puzzle is solved.
                </p>
              </>
            ) : (
              <>
                <p className="flex items-center gap-2 font-semibold" style={{ color: C.redText }}>
                  <X className="h-4 w-4" /> No group of {g.k} exists
                </p>
                <p className="mt-1 text-muted-foreground">So the puzzle has no solution: whatever you pick, some bracket ends up with nothing true.</p>
              </>
            )}
          </div>
        )}
      </Surface>

      <Surface variant="card" radius="2xl" className="min-w-0 p-3 sm:p-4">
        <svg viewBox="0 0 320 260" className="block h-auto w-full" role="img" aria-label={`Graph with ${N} nodes, one per item in the puzzle's brackets`}>
          {g.edges.map(([a, b]) => (
            <line
              key={`${a}-${b}`}
              x1={pos[a].x}
              y1={pos[a].y}
              x2={pos[b].x}
              y2={pos[b].y}
              stroke={cliqueEdge(a, b) ? C.green : C.muted}
              strokeOpacity={cliqueEdge(a, b) ? 1 : solved ? 0.12 : 0.35}
              strokeWidth={cliqueEdge(a, b) ? 3 : 1}
            />
          ))}
          {g.nodes.map((n, i) => (
            <g key={i}>
              <circle cx={pos[i].x} cy={pos[i].y} r={14} fill={CLUSTER[n.clause % CLUSTER.length]} fillOpacity={solved && !inClique.has(i) ? 0.3 : 1} stroke={inClique.has(i) ? C.green : "none"} strokeWidth={3} />
              <text x={pos[i].x} y={pos[i].y + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="hsl(var(--primary-foreground))">
                {litLabel(n.lit)}
              </text>
            </g>
          ))}
        </svg>
        <p className="mt-2 text-xs text-muted-foreground">
          Checking a proposed group is quick (are all {g.k} nodes joined?). Finding one means searching. That's the NP pattern again, and why this rewrite proves Clique is as hard as SAT.
        </p>
      </Surface>
    </div>
  );
};

export default ReductionDemo;
