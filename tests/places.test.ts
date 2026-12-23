import { expect, test } from 'vitest';
import places from '../data/places.json';

const all = Object.values(places).flat() as (string | number)[][];

test('every place has a name, a position on the globe and a rank', () => {
  for (const [name, lon, lat, rank] of all) {
    expect(name, String(name)).toBeTruthy();
    expect(Math.abs(lon as number)).toBeLessThanOrEqual(180);
    expect(Math.abs(lat as number)).toBeLessThanOrEqual(85);
    expect([1, 2, 3, 4]).toContain(rank);
  }
});

test('battles carry years of the war and appear once', () => {
  const names = places.battles.map(([name]) => name);
  expect(new Set(names).size).toBe(names.length);
  for (const [name, , , , years] of places.battles) expect(years, String(name)).toMatch(/^191[4-8](-1[5-8])?(, 191[4-8])?$/);
});
