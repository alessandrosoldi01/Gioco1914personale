import type { Feature, FeatureCollection, MultiLineString } from 'geojson';

type Point = [x: number, y: number];

const KM_PER_DEGREE = 111.32;
/** Offsets of the overlapping strokes that make one thick pencil line, in half widths. */
const STROKES = [-0.72, -0.44, -0.16, 0.14, 0.42, 0.7];

/** Repeatable irregularity: the same arrow is drawn the same way every time. */
const wobble = (seed: number, t: number) =>
  Math.sin(t * 9.1 + seed * 2.7) * 0.6 + Math.sin(t * 23.7 + seed * 5.3) * 0.4;

/** Catmull-Rom curve through the points, evenly sampled by parameter. */
function curve(points: Point[], steps: number): Point[] {
  const at = (i: number) => points[Math.min(points.length - 1, Math.max(0, i))]!;
  return Array.from({ length: steps + 1 }, (_, s) => {
    const t = (s / steps) * (points.length - 1);
    const i = Math.min(points.length - 2, Math.floor(t));
    const f = t - i;
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const axis = (k: 0 | 1) =>
      0.5 *
      (2 * b[k] +
        (c[k] - a[k]) * f +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f +
        (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f);
    return [axis(0), axis(1)];
  });
}

/**
 * A staff-map attack arrow as pencil strokes. `path` is in degrees, `width` in km.
 * `progress` runs 0..1: the shaft grows first, the head closes it.
 */
export function pencilArrow(path: Point[], width: number, progress: number): FeatureCollection<MultiLineString> {
  const lat0 = path[0]![1];
  const kx = KM_PER_DEGREE * Math.cos((lat0 * Math.PI) / 180);
  const spine = curve(path.map(([x, y]) => [x * kx, y * KM_PER_DEGREE]), 60);
  const normal = (i: number): Point => {
    const a = spine[Math.max(0, i - 1)]!;
    const b = spine[Math.min(spine.length - 1, i + 1)]!;
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
  };
  const degrees = ([x, y]: Point): Point => [x / kx, y / KM_PER_DEGREE];

  const shaft = Math.min(1, progress / 0.8);
  const head = Math.max(0, (progress - 0.8) / 0.2);
  const drawn = Math.floor(shaft * (spine.length - 1));
  const lines: Point[][] = [];
  if (drawn > 0) {
    STROKES.forEach((offset, seed) => {
      lines.push(
        spine.slice(0, drawn + 1).map((p, i) => {
          const t = i / (spine.length - 1);
          const half = (width / 2) * (1 - 0.45 * t); // wide at the start line, narrow at the point
          const side = half * (offset + 0.13 * wobble(seed, t));
          const n = normal(i);
          return degrees([p[0] + n[0] * side, p[1] + n[1] * side]);
        }),
      );
    });
  }
  if (head > 0) {
    const tip = spine[spine.length - 1]!;
    const n = normal(spine.length - 1);
    const back: Point = [-n[1], n[0]]; // from the tip towards the start
    const size = width * 1.3;
    for (const side of [1, -1]) {
      for (let stroke = 0; stroke < 4; stroke++) {
        const reach = size * head * (1 - 0.05 * stroke);
        const shift = stroke * width * 0.13;
        const start: Point = [tip[0] + back[0] * shift, tip[1] + back[1] * shift];
        const end: Point = [
          start[0] + back[0] * reach + n[0] * side * reach * 0.8,
          start[1] + back[1] * reach + n[1] * side * reach * 0.8,
        ];
        lines.push([degrees(start), degrees(end)]);
      }
    }
  }
  const feature: Feature<MultiLineString> = {
    type: 'Feature',
    properties: {},
    geometry: { type: 'MultiLineString', coordinates: lines },
  };
  return { type: 'FeatureCollection', features: lines.length ? [feature] : [] };
}
