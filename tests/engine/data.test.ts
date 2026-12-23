import { expect, test } from 'vitest';
import regions from '../../data/regions.json';
import scenario from '../../data/scenario-1914.json';
import balance from '../../data/balance.json';

const ids = new Set(regions.map((region) => region.id));

test('regions are unique, linked both ways and all reachable', () => {
  expect(ids.size).toBe(regions.length);
  const byId = new Map(regions.map((region) => [region.id, region]));
  for (const region of regions)
    for (const next of region.neighbours) expect(byId.get(next)?.neighbours, `${region.id}-${next}`).toContain(region.id);
  const seen = new Set(['paris']);
  for (const id of seen) byId.get(id)!.neighbours.forEach((next) => seen.add(next));
  expect(seen.size).toBe(regions.length);
});

test('every region belongs to a nation of the scenario and has sane values', () => {
  for (const region of regions) {
    expect(Object.keys(scenario.nations)).toContain(region.owner);
    expect(['plain', 'hills', 'mountain']).toContain(region.terrain);
    expect(region.fort).toBeLessThanOrEqual(3);
    expect(region.industry).toBeLessThanOrEqual(10);
  }
});

test('armies start at home, each with its own name', () => {
  const owner = new Map(regions.map((region) => [region.id, region.owner]));
  expect(new Set(scenario.armies.map((army) => army.id)).size).toBe(scenario.armies.length);
  for (const army of scenario.armies) expect(owner.get(army.region), army.id).toBe(army.nation);
  for (const aims of Object.values(scenario.aims)) for (const aim of aims) expect(ids).toContain(aim);
});

test('every balance value is a finite number', () => {
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'object' && value) for (const [key, inner] of Object.entries(value)) walk(inner, `${path}.${key}`);
    else expect(Number.isFinite(value), path).toBe(true);
  };
  walk(balance, 'balance');
});
