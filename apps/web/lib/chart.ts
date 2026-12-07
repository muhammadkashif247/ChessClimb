// Pure geometry for inline SVG charts: map data points into a box and build an SVG path string.

export type Point = { x: number; y: number };
export type Box = { width: number; height: number; pad: number };

const round = (v: number) => Math.round(v * 10) / 10;

// Scales points into the box. The y axis is flipped so bigger values sit higher.
// A flat axis (all x or all y equal) is centred instead of dividing by zero.
export function fitPoints(points: Point[], box: Box): Point[] {
  if (points.length === 0) return [];
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const innerW = box.width - 2 * box.pad;
  const innerH = box.height - 2 * box.pad;
  const sx = (x: number) => (maxX === minX ? box.width / 2 : box.pad + ((x - minX) / (maxX - minX)) * innerW);
  const sy = (y: number) =>
    maxY === minY ? box.height / 2 : box.pad + (1 - (y - minY) / (maxY - minY)) * innerH;
  return points.map((p) => ({ x: round(sx(p.x)), y: round(sy(p.y)) }));
}

// SVG path: M to the first point, L to each later one. Empty input gives ''.
// One point gives a lone "M", so callers draw a dot for a single value instead.
export function linePath(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x} ${p.y}`).join(' ');
}
