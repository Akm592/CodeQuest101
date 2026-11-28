// Geometry for the PCA page's opening figures.

// A tilted cloud: points along a line tilted 28° up with a little scatter across it.
const ANG = (-28 * Math.PI) / 180;
export const CLOUD: [number, number][] = [
  [-80, 6], [-66, -8], [-58, 10], [-46, -3], [-38, 12], [-30, -10], [-20, 4], [-12, -6], [-4, 9], [4, -4],
  [12, 7], [20, -9], [28, 3], [36, 11], [44, -6], [52, 5], [60, -3], [70, 8], [78, -5],
].map(([a, b]) => [120 + a * Math.cos(ANG) - b * Math.sin(ANG), 72 + a * Math.sin(ANG) + b * Math.cos(ANG)]);
export const dir: [number, number] = [Math.cos(ANG), Math.sin(ANG)];
export const perp: [number, number] = [-Math.sin(ANG), Math.cos(ANG)];
export const onLine = ([x, y]: [number, number]): [number, number] => {
  const t = (x - 120) * dir[0] + (y - 72) * dir[1];
  return [120 + t * dir[0], 72 + t * dir[1]];
};

export const SCREE = [0.46, 0.27, 0.14, 0.05, 0.03, 0.02, 0.015, 0.01, 0.005];
