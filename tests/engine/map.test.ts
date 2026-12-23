import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import regions from '../../data/regions.json';

const { features } = JSON.parse(readFileSync('public/maps/regions.json', 'utf8')) as {
  features: { properties: { id?: string; a?: string; b?: string } }[];
};

test('every region is drawn on the map', () => {
  expect(features.flatMap(({ properties }) => properties.id ?? []).sort()).toEqual(regions.map(({ id }) => id).sort());
});

test('armies can only pass where the map shows two regions touching, or by sea from Britain', () => {
  const touching = new Set(features.flatMap(({ properties: { a, b } }) => (a && b ? [`${a}-${b}`, `${b}-${a}`] : [])));
  const wrong = regions.flatMap(({ id, neighbours }) => neighbours.filter((next) => !touching.has(`${id}-${next}`) && id !== 'england' && next !== 'england').map((next) => `${id}-${next}`));
  expect(wrong).toEqual([]);
});
