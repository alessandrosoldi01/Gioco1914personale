import type { Feature, FeatureCollection, LineString, Polygon } from 'geojson';

type Point = [x: number, y: number];

const KM_PER_DEGREE = 111.32;
const SAMPLES = 60;
/** Repeatable irregularity: the same arrow is drawn the same way every time. */
const wobble = (seed: number, t: number) =>
  Math.sin(t * 7.1 + seed * 2.7) * 0.6 + Math.sin(t * 17.3 + seed * 5.3) * 0.4;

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

const distance = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function normalAt(spine: Point[], i: number): Point {
  const a = spine[Math.max(0, i - 1)]!;
  const b = spine[Math.min(spine.length - 1, i + 1)]!;
  const length = distance(a, b) || 1;
  return [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
}

/**
 * A staff-map attack arrow: one body, broad at the start line and tapering to the neck,
 * with a solid head. `path` is in degrees, `width` in km, `progress` runs 0..1.
 * Returns the filled shape and its outline, which the map draws a little darker.
 */
export function pencilArrow(path: Point[], width: number, progress: number): FeatureCollection<Polygon | LineString> {
  if (progress <= 0) return { type: 'FeatureCollection', features: [] };
  const lat0 = path[0]![1];
  const kx = KM_PER_DEGREE * Math.cos((lat0 * Math.PI) / 180);
  const spine = curve(path.map(([x, y]) => [x * kx, y * KM_PER_DEGREE]), SAMPLES);

  // The whole arrow advances: the head is always at the front of what is drawn.
  const front = Math.max(4, Math.round(progress * SAMPLES));
  const headLength = Math.min(width * 1.5, distance(spine[0]!, spine[front]!) * 0.6);
  let neck = front;
  while (neck > 1 && distance(spine[neck]!, spine[front]!) < headLength) neck--;

  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i <= neck; i++) {
    const t = i / SAMPLES;
    const half = (width / 2) * (1 - 0.5 * t);
    const n = normalAt(spine, i);
    const p = spine[i]!;
    const l = half * (1 + 0.07 * wobble(1, t));
    const r = half * (1 + 0.07 * wobble(2, t));
    left.push([p[0] + n[0] * l, p[1] + n[1] * l]);
    right.push([p[0] - n[0] * r, p[1] - n[1] * r]);
  }
  const base = spine[neck]!;
  const tip = spine[front]!;
  const length = distance(base, tip) || 1;
  const across: Point = [-(tip[1] - base[1]) / length, (tip[0] - base[0]) / length];
  const wing = width * 0.62;
  const outline: Point[] = [
    ...left,
    [base[0] + across[0] * wing, base[1] + across[1] * wing],
    tip,
    [base[0] - across[0] * wing, base[1] - across[1] * wing],
    ...right.reverse(),
  ];
  outline.push(outline[0]!);
  const ring = outline.map(([x, y]): Point => [x / kx, y / KM_PER_DEGREE]);
  const feature = <T extends Polygon | LineString>(geometry: T): Feature<T> => ({
    type: 'Feature',
    properties: {},
    geometry,
  });
  return {
    type: 'FeatureCollection',
    features: [
      feature({ type: 'Polygon', coordinates: [ring] }),
      feature({ type: 'LineString', coordinates: ring }),
    ],
  };
}
