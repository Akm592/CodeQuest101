// The map of the problem: P, NP, NP-complete, NP-hard, and the two possible worlds.
// One picture, built up a layer per step.

import { ChevronLeft, ChevronRight } from "lucide-react";
import * as React from "react";

import { cn } from "../../../lib/utils";
import { Surface } from "../../ui/surface";
import { C } from "../colors";
import { Segmented } from "../shared";

type World = "differ" | "equal";

interface Stage {
  title: string;
  body: React.ReactNode;
}

const STAGES: Stage[] = [
  {
    title: "NP: answers you can check fast",
    body: (
      <>
        Everything inside the big circle has one thing in common: if someone hands you an answer, you can <strong className="text-foreground">check</strong> it quickly. Is this route within budget? Does this
        Sudoku grid follow the rules? That's all NP means. It does <em>not</em> mean "not polynomial", and it doesn't say finding the answer is hard.
      </>
    ),
  },
  {
    title: "P: also fast to solve",
    body: (
      <>
        Inside NP sits <strong className="text-foreground">P</strong>: problems you can <em>solve</em> quickly from scratch, like sorting a list or finding the shortest way between two towns. If you can solve it fast you can certainly check
        it fast, so P lives inside NP. The open question is whether the rest of the circle is empty.
      </>
    ),
  },
  {
    title: "NP-complete: the hardest problems in NP",
    body: (
      <>
        Some NP problems are special: <strong className="text-foreground">every other NP problem can be turned into them</strong> (a "reduction"). Cook and Levin proved this for SAT in 1971–73, and Karp found 21 more in 1972. The delivery-route
        question is one. Solve any single NP-complete problem fast and you've solved <em>all</em> of NP fast.
      </>
    ),
  },
  {
    title: "NP-hard: at least as hard, not necessarily checkable",
    body: (
      <>
        <strong className="text-foreground">NP-hard</strong> means "at least as hard as everything in NP". It includes NP-complete problems, plus harder ones that fall <em>outside</em> NP because their answers can't be checked fast, such as
        the halting problem. "Find the <em>shortest</em> route" is NP-hard too; only the yes/no version, "is there a route within budget?", is in NP.
      </>
    ),
  },
  {
    title: "Two possible worlds",
    body: null, // set per world below
  },
];

const WORLD_TEXT: Record<World, React.ReactNode> = {
  differ: (
    <>
      <strong className="text-foreground">P ≠ NP</strong>, which almost everyone expects (88% in a 2019 poll of researchers). Then NP-complete problems have no fast solution, ever. Ladner's theorem (1975) adds that NP would also hold
      in-between problems, neither easy nor complete. Factoring and graph isomorphism are suspects, but none is proven.
    </>
  ),
  equal: (
    <>
      <strong className="text-foreground">P = NP</strong>, the surprise. One fast algorithm for any NP-complete problem would crack all of them: perfect routes, schedules and designs, but also much of today's cryptography. The
      circles collapse into one. Nobody has found such an algorithm, and nobody has proved none exists. Clay's prize is $1,000,000.
    </>
  ),
};

const fade = (on: boolean): React.CSSProperties => ({ opacity: on ? 1 : 0, transition: "opacity 0.5s ease", pointerEvents: "none" });

const Label: React.FC<{ x: number; y: number; size?: number; weight?: number; fill?: string; children: React.ReactNode }> = ({ x, y, size = 12, weight = 400, fill = C.fg, children }) => (
  <text x={x} y={y} textAnchor="middle" fontSize={size} fontWeight={weight} fill={fill}>
    {children}
  </text>
);

const MapSvg: React.FC<{ stage: number; world: World }> = ({ stage, world }) => {
  const equal = stage === 4 && world === "equal";
  const differ = stage === 4 && world === "differ";
  return (
    <svg viewBox="0 0 520 320" className="block h-auto w-full" role="img" aria-label="Map of problem classes: P inside NP, NP-complete at NP's edge, NP-hard reaching outside NP">
      {/* NP-hard: the widest region, reaching outside NP */}
      <g style={fade(stage >= 3)}>
        <ellipse cx={345} cy={165} rx={160} ry={140} fill={C.red} fillOpacity={0.1} stroke={C.red} strokeWidth={1.5} strokeDasharray="2 0" />
        <Label x={440} y={48} size={14} weight={700} fill={C.redText}>NP-hard</Label>
        <Label x={440} y={168} size={12} fill={C.muted}>Halting problem</Label>
        <Label x={440} y={182} size={12} fill={C.muted}>(can't even be solved</Label>
        <Label x={440} y={196} size={12} fill={C.muted}>by any algorithm)</Label>
      </g>

      {/* NP */}
      <g>
        <ellipse cx={190} cy={165} rx={175} ry={130} fill={C.violet} fillOpacity={equal ? 0.2 : 0.1} stroke={C.violet} strokeWidth={2} style={{ transition: "fill-opacity 0.5s" }} />
        <Label x={190} y={62} size={13} weight={700}>NP</Label>
        <Label x={190} y={77} size={12} fill={C.muted}>{equal ? "everything checkable is also solvable fast" : "answers can be checked fast"}</Label>
      </g>

      {/* P */}
      <g style={fade(stage >= 1)}>
        <ellipse cx={equal ? 190 : 105} cy={equal ? 190 : 190} rx={equal ? 150 : 70} ry={equal ? 95 : 55} fill={C.teal} fillOpacity={0.2} stroke={C.teal} strokeWidth={2} style={{ transition: "all 0.6s ease" }} />
        <Label x={equal ? 110 : 105} y={equal ? 212 : 172} size={15} weight={700}>{equal ? "P = NP" : "P"}</Label>
        <Label x={equal ? 110 : 105} y={equal ? 228 : 190} size={12} fill={C.muted}>Sorting</Label>
        <Label x={equal ? 110 : 105} y={equal ? 242 : 204} size={12} fill={C.muted}>Shortest path</Label>
        <Label x={equal ? 110 : 105} y={equal ? 256 : 218} size={12} fill={C.muted}>Multiplying</Label>
      </g>

      {/* NP-intermediate: only in the P ≠ NP world */}
      <g style={fade(differ)}>
        <ellipse cx={190} cy={112} rx={46} ry={30} fill="none" stroke={C.sky} strokeWidth={1.5} strokeDasharray="5 4" />
        <Label x={190} y={104} size={12} weight={700} fill={C.sky}>In-between?</Label>
        <Label x={190} y={118} size={11} fill={C.muted}>factoring?</Label>
        <Label x={190} y={130} size={11} fill={C.muted}>graph iso.?</Label>
      </g>

      {/* NP-complete */}
      <g style={fade(stage >= 2)}>
        <ellipse cx={285} cy={160} rx={62} ry={70} fill={C.amber} fillOpacity={0.2} stroke={C.amber} strokeWidth={2} />
        <Label x={285} y={116} size={13} weight={700} fill={C.amber}>NP-complete</Label>
        <Label x={285} y={146} size={12}>Route ≤ budget</Label>
        <Label x={285} y={160} size={12}>SAT</Label>
        <Label x={285} y={174} size={12}>Clique</Label>
        <Label x={285} y={188} size={12}>Sudoku</Label>
        <Label x={285} y={202} size={12}>Subset sum</Label>
      </g>

      {/* The same circle, merged */}
      <g style={fade(equal)}>
        <Label x={285} y={238} size={12} fill={C.amber}>NP-complete problems become solvable fast</Label>
      </g>
    </svg>
  );
};

const ComplexityMap: React.FC<{ initialStage?: number; initialWorld?: World }> = ({ initialStage = 0, initialWorld = "differ" }) => {
  const [stage, setStage] = React.useState(initialStage);
  const [world, setWorld] = React.useState<World>(initialWorld);
  const s = STAGES[stage];

  return (
    <Surface variant="card" radius="2xl" className="min-w-0 space-y-4 p-3 sm:p-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="overflow-hidden rounded-xl border border-white/[0.06] bg-black/25">
          <MapSvg stage={stage} world={world} />
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-xs font-semibold uppercase tracking-widest text-primary">
            Step {stage + 1} of {STAGES.length}
          </p>
          <h3 className="text-lg font-bold text-foreground">{s.title}</h3>
          <p className="text-sm leading-relaxed text-muted-foreground" aria-live="polite">
            {stage === 4 ? WORLD_TEXT[world] : s.body}
          </p>
          {stage === 4 && (
            <Segmented
              label="Which world?"
              value={world}
              onChange={setWorld}
              options={[
                { value: "differ", label: "P ≠ NP" },
                { value: "equal", label: "P = NP" },
              ]}
            />
          )}
        </div>
      </div>
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setStage((v) => Math.max(0, v - 1))}
          disabled={stage === 0}
          className="glass-pill glass-hover inline-flex min-h-9 items-center gap-1 px-3.5 text-sm text-foreground disabled:opacity-40"
        >
          <ChevronLeft className="h-4 w-4" /> Back
        </button>
        <div className="flex gap-1.5" role="group" aria-label="Steps">
          {STAGES.map((_, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setStage(i)}
              aria-label={`Step ${i + 1}`}
              aria-current={i === stage}
              className={cn("h-2.5 rounded-full transition-all", i === stage ? "w-6 bg-primary" : "w-2.5 bg-white/20 hover:bg-white/40")}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => setStage((v) => Math.min(STAGES.length - 1, v + 1))}
          disabled={stage === STAGES.length - 1}
          className="glass-pill glass-hover inline-flex min-h-9 items-center gap-1 px-3.5 text-sm text-foreground disabled:opacity-40"
        >
          Next <ChevronRight className="h-4 w-4" />
        </button>
      </div>
    </Surface>
  );
};

export default ComplexityMap;
