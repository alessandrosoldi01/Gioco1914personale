import { expect, test } from 'vitest';
import { pencilArrow } from '../map/pencil';

const path: [number, number][] = [[13.58, 46.25], [13.62, 46.26], [13.66, 46.27]];
const lines = (progress: number) => pencilArrow(path, 0.6, progress).features[0]?.geometry.coordinates ?? [];

test('nothing is drawn before the start', () => {
  expect(lines(0)).toEqual([]);
});

test('the shaft grows towards the target, then the head appears', () => {
  const end = (p: number) => lines(p)[0]!.at(-1)![0]!;
  expect(end(0.3)).toBeLessThan(end(0.6));
  expect(lines(0.7)).toHaveLength(6);
  expect(lines(1)).toHaveLength(14);
});

test('the head points at the target', () => {
  const [tip] = lines(1)[6]!;
  expect(tip![0]).toBeCloseTo(13.66, 4);
  expect(tip![1]).toBeCloseTo(46.27, 4);
});

test('the same order is always drawn the same way', () => {
  expect(lines(1)).toEqual(lines(1));
});
