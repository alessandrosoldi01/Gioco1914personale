import { expect, test } from 'vitest';
import { lowerPixelRatio, summarizeFrames } from '../map/frames';

const steady = (count: number, step: number, from = 0) => Array.from({ length: count }, (_, i) => from + i * step);

test('a steady 60 fps flight reads 60 throughout', () => {
  const s = summarizeFrames(steady(601, 1000 / 60))!;
  expect(s.average).toBeCloseTo(60, 5);
  expect(s.lowest).toBeCloseTo(60, 5);
});

test('a slow stretch lowers the minimum, not only the average', () => {
  const fast = steady(301, 10);
  const slow = steady(20, 50, 3050);
  const s = summarizeFrames([...fast, ...slow, ...steady(300, 10, 4010)])!;
  expect(s.lowest).toBeCloseTo(20, 0);
  expect(s.average).toBeGreaterThan(80);
  expect(s.lowestFrame).toBeGreaterThan(301);
  expect(s.lowestFrame).toBeLessThanOrEqual(321);
  expect(s.longestPause).toBe(50);
});

test('one long freeze counts as a very low rate', () => {
  const s = summarizeFrames([...steady(100, 10), ...steady(100, 10, 1990)])!;
  expect(s.longestPause).toBe(1000);
  expect(s.lowest).toBeLessThan(2);
});

test('too few frames give no verdict', () => {
  expect(summarizeFrames([])).toBeNull();
  expect(summarizeFrames([0, 16])).toBeNull();
});

test('pixel ratio steps down to 1 and stops', () => {
  expect(lowerPixelRatio(2)).toBe(1.5);
  expect(lowerPixelRatio(1.5)).toBe(1);
  expect(lowerPixelRatio(1)).toBe(1);
});
