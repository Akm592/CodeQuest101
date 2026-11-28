// Illustrations for the Embeddings page, on the shared 240×150 canvas.

import { C } from "../colors";
import { Art, Arrowhead, type ConceptFigure } from "../shared";

export const embeddingFigures: ConceptFigure[] = [
  {
    title: "A word becomes a list of numbers",
    caption: "A tokenizer gives each word an id. The embedding table turns the id into a vector: a list of numbers the model can compute with. Real models use hundreds or thousands of numbers per token.",
    art: (
      <Art label="The word cat becomes id 10, which looks up row 10 of the embedding table: six numbers">
        <Arrowhead id="ef-a" color={C.muted} />
        <rect x={14} y={58} width={44} height={24} rx={6} fill={C.card} stroke={C.violet} />
        <text x={36} y={74} textAnchor="middle" fontSize={11} fill={C.fg}>cat</text>
        <line x1={60} y1={70} x2={78} y2={70} stroke={C.muted} markerEnd="url(#ef-a)" />
        <text x={96} y={74} textAnchor="middle" fontSize={11} fontFamily="ui-monospace, monospace" fill={C.amber}>10</text>
        <line x1={110} y1={70} x2={126} y2={70} stroke={C.muted} markerEnd="url(#ef-a)" />
        {/* The same row as the table on this page. */}
        {[0, 0.1, 0.1, 0.8, 0.9, 0].map((v, i) => (
          <g key={i}>
            <rect x={132} y={18 + i * 20} width={92} height={16} rx={3} fill={v >= 0 ? C.teal : C.red} fillOpacity={0.12 + Math.abs(v) * 0.5} stroke={C.grid} />
            <text x={178} y={30 + i * 20} textAnchor="middle" fontSize={10} fontFamily="ui-monospace, monospace" fill={C.fg}>{v.toFixed(1)}</text>
          </g>
        ))}
      </Art>
    ),
  },
  {
    title: "Similar meanings sit close together",
    caption: "Training arranges the vectors so words used in similar ways end up near each other. Distance in this space stands in for difference in meaning.",
    art: (
      <Art label="A map with three clusters: animals, royalty and food">
        {(
          [
            ["animals", C.green, [[40, 40], [60, 54], [36, 62], [62, 34]], ["dog", "cat", "puppy", "kitten"]],
            ["royalty", C.violet, [[160, 36], [190, 46], [172, 62]], ["king", "queen", "prince"]],
            ["food", C.amber, [[96, 112], [124, 124], [140, 104]], ["apple", "bread", "pizza"]],
          ] as const
        ).map(([g, tone, pts, words]) => (
          <g key={g}>
            {pts.map(([x, y], i) => (
              <g key={i}>
                <circle cx={x} cy={y} r={4.5} fill={tone} />
                <text x={x + 7} y={y + 3.5} fontSize={9} fill={C.fg}>{words[i]}</text>
              </g>
            ))}
          </g>
        ))}
      </Art>
    ),
  },
  {
    title: "Closeness is measured by angle",
    caption: "Cosine similarity compares the directions of two vectors: 1 for the same direction, 0 for unrelated (at right angles). Search, recommendations and RAG all rank by it.",
    art: (
      <Art label="Three arrows from one origin: cat and kitten nearly overlap, apple points at right angles">
        <Arrowhead id="ef-b" color={C.green} />
        <Arrowhead id="ef-c" color={C.amber} />
        {/* Drawn to scale: cat and kitten are 0.99 apart in cosine, apple is at a right angle to cat. */}
        <line x1={60} y1={130} x2={210} y2={80} stroke={C.green} strokeWidth={2} markerEnd="url(#ef-b)" />
        <line x1={60} y1={130} x2={200} y2={60} stroke={C.green} strokeWidth={2} markerEnd="url(#ef-b)" />
        <line x1={60} y1={130} x2={25} y2={25} stroke={C.amber} strokeWidth={2} markerEnd="url(#ef-c)" />
        <path d="M 72.6 125.8 L 68.4 113.2 L 55.8 117.4" fill="none" stroke={C.amber} strokeWidth={1} />
        <text x={214} y={86} fontSize={10} fill={C.fg}>cat</text>
        <text x={190} y={52} fontSize={10} fill={C.fg}>kitten</text>
        <text x={30} y={20} fontSize={10} fill={C.fg}>apple</text>
        <text x={120} y={128} fontSize={9.5} fill={C.green}>cat · kitten: 0.99</text>
        <text x={44} y={70} fontSize={9.5} fill={C.amber}>cat · apple: 0</text>
      </Art>
    ),
  },
];
