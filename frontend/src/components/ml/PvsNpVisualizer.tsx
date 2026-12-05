// P vs NP: the biggest open question in computer science, in pictures.
// One running example (a delivery route through towns), then the map of
// P, NP, NP-complete and NP-hard, simplest first.

import * as React from "react";

import { Surface } from "../ui/surface";
import { pnpFigures } from "./figures/pnpFigures";
import { SectionTitle } from "./mathBlocks";
import ComplexityMap from "./pnp/ComplexityMap";
import GrowthRace from "./pnp/GrowthRace";
import ReductionDemo from "./pnp/ReductionDemo";
import TspBoard from "./pnp/TspBoard";
import { type Resource, Resources } from "./Resources";
import { ConceptFigures } from "./shared";

const JUMPS: [string, string][] = [
  ["#pnp-find-title", "Find vs check"],
  ["#pnp-fast-title", "Fast vs slow"],
  ["#pnp-map-title", "The map"],
  ["#pnp-reduce-title", "NP-complete"],
  ["#pnp-wrong-title", "Common mix-ups"],
  ["#pnp-resources", "Resources"],
];

const MIXUPS: [string, string][] = [
  ["“NP means not polynomial”", "It stands for nondeterministic polynomial time. NP is the problems whose answers can be checked quickly, and that includes every problem in P."],
  ["“Every NP problem is hard”", "Sorting is in NP (and in P). NP only promises that checking is quick. Hardness belongs to the NP-complete corner."],
  ["“Hard in theory means hopeless in practice”", "NP-complete is a worst-case label. Route planners and SAT solvers routinely handle huge real inputs, or settle for a good-enough answer such as the nearest-town shortcut."],
  ["“The shortest route is in NP”", "Only the yes/no question “is there a route within budget?” is. “Find the shortest route” is NP-hard but its answer can't be checked fast: you'd have to know no shorter one exists."],
  ["“Quantum computers solve NP”", "Not as far as anyone knows. They speed up some problems (Shor's algorithm factors numbers), but no quantum algorithm is known to solve NP-complete problems quickly."],
  ["“Most experts think P = NP”", "The opposite: in Gasarch's 2019 poll, 88% of respondents expected P ≠ NP. A belief isn't a proof, which is why it's still an open prize problem."],
];

const RESOURCES: Resource[] = [
  { title: "The P versus NP Problem", source: "Clay Mathematics Institute (Stephen Cook)", url: "https://www.claymath.org/wp-content/uploads/2022/06/pvsnp.pdf", kind: "paper", note: "The official problem statement for the $1M prize, written by the person who posed it." },
  { title: "P vs. NP and the Computational Complexity Zoo", source: "hackerdashery (YouTube)", url: "https://www.youtube.com/watch?v=YX40hbAHx3s", kind: "video", note: "A friendly animated tour of P, NP, NP-complete and the classes around them." },
  { title: "P and NP reading", source: "University of Washington CSE 417", url: "https://courses.cs.washington.edu/courses/cse417/25au/readings/pnp.html", kind: "course", note: "A short course reading that clears up the usual confusions about what NP means." },
  { title: "Karp's 21 NP-complete problems", source: "Wikipedia", url: "https://en.wikipedia.org/wiki/Karp%27s_21_NP-complete_problems", kind: "docs", note: "The 1972 list that showed how many everyday problems are secretly the same problem." },
  { title: "NP-intermediate problems", source: "Wikipedia", url: "https://en.wikipedia.org/wiki/NP-intermediate", kind: "docs", note: "Ladner's theorem and the in-between candidates such as factoring and graph isomorphism." },
  { title: "The Third P =? NP Poll", source: "William Gasarch (SIGACT News)", url: "https://www.cs.umd.edu/users/gasarch/papers/poll3.pdf", kind: "paper", note: "Where the 88% figure comes from, with researchers' own comments." },
];

const PvsNpVisualizer: React.FC = () => (
  <div className="space-y-10">
    <div className="space-y-6">
      <ConceptFigures figures={pnpFigures} />
      <nav aria-label="On this page" className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-muted-foreground">Jump to:</span>
        {JUMPS.map(([href, label]) => (
          <a key={href} href={href} className="glass-pill glass-hover px-3.5 py-1.5 text-foreground">
            {label}
          </a>
        ))}
      </nav>
    </div>

    <section aria-labelledby="pnp-find-title" className="space-y-4">
      <SectionTitle id="pnp-find-title" kicker="The whole idea" title="Finding an answer vs checking one">
        <p>
          A delivery driver must visit 8 towns and come home, with a budget on the total distance. This is the Travelling Salesman problem, and we'll use it all page. Build a route by hand and the check is instant. Then ask the
          computer to <em>find</em> the best route and watch how much work that is.
        </p>
      </SectionTitle>
      <TspBoard />
    </section>

    <section aria-labelledby="pnp-fast-title" className="space-y-4">
      <SectionTitle id="pnp-fast-title" kicker="What “fast” means" title="Polynomial vs explosive growth">
        <p>
          Computer scientists call an algorithm <strong className="text-foreground">fast</strong> when its steps grow like n², n³ and so on (<em>polynomial</em>). It's <strong className="text-foreground">slow</strong> when it
          doubles with every extra item (2ⁿ) or tries every ordering (n!). Drag the slider and watch the gap open up.
        </p>
      </SectionTitle>
      <GrowthRace />
    </section>

    <section aria-labelledby="pnp-map-title" className="space-y-4">
      <SectionTitle id="pnp-map-title" kicker="The map" title="P, NP, NP-complete and NP-hard">
        <p>Step through the picture. Each step adds one idea and one new word.</p>
      </SectionTitle>
      <ComplexityMap />
    </section>

    <section aria-labelledby="pnp-reduce-title" className="space-y-4">
      <SectionTitle id="pnp-reduce-title" kicker="Why NP-complete is special" title="One problem wearing a different costume">
        <p>
          A <strong className="text-foreground">reduction</strong> rewrites one problem as another so that the answers match. Here a logic puzzle (SAT) becomes a "find a group of friendly nodes" problem (Clique). That's how
          Karp showed all those problems were NP-complete: if you can solve the target quickly, you can solve the original quickly too.
        </p>
      </SectionTitle>
      <ReductionDemo />
    </section>

    <section aria-labelledby="pnp-wrong-title" className="space-y-4">
      <SectionTitle id="pnp-wrong-title" kicker="Watch out" title="Common mix-ups">
        <p>These are the ones that trip people up most.</p>
      </SectionTitle>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {MIXUPS.map(([title, body]) => (
          <Surface key={title} variant="card" radius="2xl" className="space-y-1.5 p-4">
            <h3 className="font-semibold text-foreground">{title}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{body}</p>
          </Surface>
        ))}
      </div>
    </section>

    <Resources id="pnp-resources" items={RESOURCES} />
  </div>
);

export default PvsNpVisualizer;
