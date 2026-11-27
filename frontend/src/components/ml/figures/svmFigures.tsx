// Illustrations for the SVM page, on the shared 240×150 canvas.
// The street's centre line runs through x = 60 + 0.8667·(150 − y).

import { C } from "../colors";
import { Arrowhead, Art, type ConceptFigure } from "../shared";

export const svmFigures: ConceptFigure[] = [
  {
    title: "Find the widest street",
    caption: "Many lines separate the two classes. An SVM picks the one with the widest empty street on either side. The points on the edge of the street, ringed, are the support vectors: they alone decide where it goes.",
    art: (
      <Art label="Teal points lower left, amber upper right, a diagonal street between them with three ringed points on its edges">
        <polygon points="42,150 172,0 208,0 78,150" fill={C.fg} fillOpacity={0.07} />
        <line x1={42} y1={150} x2={172} y2={0} stroke={C.teal} strokeDasharray="5 4" />
        <line x1={78} y1={150} x2={208} y2={0} stroke={C.amber} strokeDasharray="5 4" />
        <line x1={60} y1={150} x2={190} y2={0} stroke={C.fg} strokeWidth={2} />
        {[[40, 60], [60, 110], [30, 120], [90, 30], [70, 50], [85.3, 100], [137.3, 40]].map(([x, y]) => (
          <circle key={`t${x}`} cx={x} cy={y} r={5} fill={C.teal} />
        ))}
        {[[200, 110], [180, 130], [215, 60], [170, 100], [220, 30], [150, 140], [147.3, 70]].map(([x, y]) => (
          <circle key={`a${x}`} cx={x} cy={y} r={5} fill={C.amber} />
        ))}
        {[[85.3, 100], [137.3, 40], [147.3, 70]].map(([x, y]) => (
          <circle key={`s${x}`} cx={x} cy={y} r={9} fill="none" stroke={C.fg} strokeWidth={1.5} />
        ))}
      </Art>
    ),
  },
  {
    title: "C: how strict the street is",
    caption: "Real data overlaps. A soft margin lets a few points sit inside the street or even on the wrong side, at a cost. A small C makes them cheap (a wide, relaxed street); a big C makes them expensive (a narrow street that bends to please every point).",
    art: (
      <Art label="A wide street with one teal point inside it and one amber point on the wrong side, both circled in red">
        <polygon points="30,150 160,0 220,0 90,150" fill={C.fg} fillOpacity={0.07} />
        <line x1={30} y1={150} x2={160} y2={0} stroke={C.teal} strokeDasharray="5 4" />
        <line x1={90} y1={150} x2={220} y2={0} stroke={C.amber} strokeDasharray="5 4" />
        <line x1={60} y1={150} x2={190} y2={0} stroke={C.fg} strokeWidth={2} />
        {[[30, 60], [50, 110], [24, 125], [80, 30], [60, 50], [108, 80]].map(([x, y]) => (
          <circle key={`t${x}`} cx={x} cy={y} r={5} fill={C.teal} />
        ))}
        {[[205, 110], [185, 135], [222, 60], [190, 85], [95, 90]].map(([x, y]) => (
          <circle key={`a${x}`} cx={x} cy={y} r={5} fill={C.amber} />
        ))}
        {[[108, 80], [95, 90]].map(([x, y]) => (
          <circle key={`v${x}`} cx={x} cy={y} r={9} fill="none" stroke={C.red} strokeWidth={1.5} strokeDasharray="3 2" />
        ))}
      </Art>
    ),
  },
  {
    title: "The kernel trick",
    caption: "No straight line splits a disc from the ring around it. Add a feature, distance² from the centre, and the inner points sit low while the ring sits high: now a flat cut works. Kernels do this without ever building the new features.",
    art: (
      <Art label="Left: amber points inside a ring of teal points. Right: the same points lifted onto a bowl, split by a horizontal line.">
        <Arrowhead id="svm-f3" color={C.muted} />
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
          <circle key={`r${i}`} cx={58 + 42 * Math.cos((i * Math.PI) / 6)} cy={72 + 42 * Math.sin((i * Math.PI) / 6)} r={4.5} fill={C.teal} />
        ))}
        {[[58, 72], [46, 64], [70, 80], [64, 60], [50, 84], [72, 68]].map(([x, y]) => (
          <circle key={`i${x}${y}`} cx={x} cy={y} r={4.5} fill={C.amber} />
        ))}
        <line x1={110} y1={72} x2={130} y2={72} stroke={C.muted} strokeWidth={1.5} markerEnd="url(#svm-f3)" />
        <path d="M140,20 Q185,170 230,20" fill="none" stroke={C.grid} />
        {[[146, 38], [156, 64], [214, 64], [224, 38], [150, 50], [220, 50]].map(([x, y]) => (
          <circle key={`u${x}${y}`} cx={x} cy={y} r={4.5} fill={C.teal} />
        ))}
        {[[176, 92], [185, 95], [194, 92], [168, 84.5], [202, 84.5]].map(([x, y]) => (
          <circle key={`d${x}${y}`} cx={x} cy={y} r={4.5} fill={C.amber} />
        ))}
        <line x1={140} y1={76} x2={232} y2={76} stroke={C.fg} strokeWidth={2} />
        <text x={185} y={140} fontSize={9.5} fill={C.muted} textAnchor="middle">
          up: x² + y²
        </text>
      </Art>
    ),
  },
];
