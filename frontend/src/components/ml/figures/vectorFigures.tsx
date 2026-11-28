// Illustrations for the Vector Search page, on the shared 240×150 canvas.

import { C } from "../colors";
import { Arrowhead, Art, type ConceptFigure } from "../shared";

export const vectorFigures: ConceptFigure[] = [
  {
    title: "Exact search measures everything",
    caption: "To find the nearest vectors for certain, compare the query with every stored vector. Fine for thousands; with millions of 768-number embeddings and many queries a second, far too slow.",
    art: (
      <Art label="A query with a faint line to every one of many points">
        {[[30, 30], [52, 92], [70, 50], [92, 120], [110, 28], [134, 76], [150, 128], [170, 40], [190, 100], [212, 62], [40, 130], [80, 80], [124, 108], [160, 70], [200, 26], [222, 120], [60, 20], [100, 60], [180, 132], [26, 70]].map(([x, y]) => (
          <g key={`${x}-${y}`}>
            <line x1={120} y1={75} x2={x} y2={y} stroke={C.fg} strokeOpacity={0.18} />
            <circle cx={x} cy={y} r={3.5} fill={C.fg} fillOpacity={0.6} />
          </g>
        ))}
        <circle cx={120} cy={75} r={7} fill={C.card} stroke={C.fg} strokeWidth={2} />
        <text x={120} y={78.5} fontSize={9} fontWeight={700} textAnchor="middle" fill={C.fg}>q</text>
        <text x={8} y={146} fontSize={9.5} fill={C.muted}>20 points → 20 distances</text>
      </Art>
    ),
  },
  {
    title: "Graphs: hop toward the query",
    caption: "HNSW links every vector to a few near neighbours, plus a sparse top layer of long links. Start anywhere, keep hopping to whichever neighbour is closer, and you arrive near the query after measuring only a few vectors.",
    art: (
      <Art label="A network of points; a highlighted path of hops leads from a start point to the query">
        <Arrowhead id="vs-f2" color={C.amber} />
        {[[[20, 120], [50, 100]], [[50, 100], [60, 60]], [[50, 100], [96, 116]], [[60, 60], [100, 40]], [[96, 116], [130, 90]], [[100, 40], [130, 90]], [[130, 90], [160, 58]], [[160, 58], [196, 40]], [[160, 58], [190, 92]], [[196, 40], [222, 70]], [[190, 92], [222, 70]], [[130, 90], [150, 128]], [[190, 92], [200, 130]]].map(([a, b], i) => (
          <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={C.fg} strokeOpacity={0.25} />
        ))}
        {[[20, 120], [50, 100], [60, 60], [96, 116], [100, 40], [130, 90], [160, 58], [196, 40], [190, 92], [222, 70], [150, 128], [200, 130]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={4} fill={C.fg} fillOpacity={0.6} />
        ))}
        <path d="M20,120 L50,100 L96,116 L130,90 L160,58 L190,92" fill="none" stroke={C.amber} strokeWidth={2.2} markerEnd="url(#vs-f2)" />
        <circle cx={204} cy={84} r={7} fill={C.card} stroke={C.fg} strokeWidth={2} />
        <text x={204} y={87.5} fontSize={9} fontWeight={700} textAnchor="middle" fill={C.fg}>q</text>
        <text x={8} y={146} fontSize={9.5} fill={C.muted}>6 hops, not 12 measurements</text>
      </Art>
    ),
  },
  {
    title: "Cells and codes: search less, store less",
    caption: "IVF sorts the vectors into cells around k-means centres and searches only the cells nearest the query. Product quantisation squeezes each vector into a few bytes of codes, so millions fit in memory.",
    art: (
      <Art label="Space split into four cells, one highlighted around the query; the others are ignored">
        <polygon points="0,0 120,0 104,70 0,82" fill={C.teal} fillOpacity={0.08} />
        <polygon points="120,0 240,0 240,64 104,70" fill={C.amber} fillOpacity={0.3} />
        <polygon points="0,82 104,70 130,150 0,150" fill={C.violet} fillOpacity={0.08} />
        <polygon points="104,70 240,64 240,150 130,150" fill={C.green} fillOpacity={0.08} />
        <g stroke={C.fg} strokeOpacity={0.4}>
          <line x1={120} y1={0} x2={104} y2={70} />
          <line x1={0} y1={82} x2={104} y2={70} />
          <line x1={104} y1={70} x2={240} y2={64} />
          <line x1={104} y1={70} x2={130} y2={150} />
        </g>
        {[[30, 30], [70, 50], [40, 60], [150, 20], [190, 40], [214, 18], [170, 50], [30, 110], [70, 120], [60, 96], [170, 110], [210, 96], [190, 130]].map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={3.5} fill={C.fg} fillOpacity={y < 64 && x > 120 ? 0.9 : 0.3} />
        ))}
        <circle cx={182} cy={30} r={7} fill={C.card} stroke={C.fg} strokeWidth={2} />
        <text x={182} y={33.5} fontSize={9} fontWeight={700} textAnchor="middle" fill={C.fg}>q</text>
        <text x={8} y={146} fontSize={9.5} fill={C.muted}>search 1 cell of 4</text>
      </Art>
    ),
  },
];
