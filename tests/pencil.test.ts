import type { Polygon } from 'geojson';
import { expect, test } from 'vitest';
import { pencilArrow } from '../map/pencil';

const path: [number, number][] = [[13.58, 46.25], [13.62, 46.26], [13.66, 46.27]];
const shape = (progress: number) =>
  (pencilArrow(path, 0.6, progress).features[0]?.geometry as Polygon | undefined)?.coordinates[0] ?? [];
const reach = (progress: number) => Math.max(...shape(progress).map((p) => p[0]!));

test('nothing is drawn before the start', () => {
  expect(pencilArrow(path, 0.6, 0).features).toEqual([]);
});

test('the arrow advances and its point ends on the target', () => {
  expect(reach(0.3)).toBeLessThan(reach(0.6));
  expect(reach(0.6)).toBeLessThan(reach(1));
  const near = shape(1).some(([x, y]) => Math.abs(x! - 13.66) < 1e-4 && Math.abs(y! - 46.27) < 1e-4);
  expect(near).toBe(true);
});

test('the shape is closed at every moment', () => {
  for (const progress of [0.01, 0.2, 0.5, 1]) expect(shape(progress).at(-1)).toEqual(shape(progress)[0]);
});

test('the same order is always drawn the same way', () => {
  expect(shape(1)).toEqual(shape(1));
});
