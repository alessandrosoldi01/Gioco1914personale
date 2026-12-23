import { expect, test } from 'vitest';
import { lighting } from '../map/sky';

test('the sun lights the side facing the viewer, from the upper left', () => {
  const { sun, eye } = lighting(0, 0, 5);
  expect(Math.hypot(...sun)).toBeCloseTo(1, 6);
  expect(eye[0]).toBeCloseTo(5, 6);
  expect(sun[0]).toBeGreaterThan(0); // towards the viewer
  expect(sun[1]).toBeLessThan(0); // west
  expect(sun[2]).toBeGreaterThan(0); // north
});
