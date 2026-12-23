import balance from '../data/balance.json';
import data from '../data/regions.json';
import scenario from '../data/scenario-1914.json';
import type { Terrain } from './combat';
import type { Bloc, Campaign, NationId } from './types';

export interface Region {
  id: string;
  name: string;
  owner: NationId;
  lon: number;
  lat: number;
  terrain: Terrain;
  population: number;
  industry: number;
  fort: number;
  port: boolean;
  capital: boolean;
  /** Too wide for a continuous line of trenches. */
  vast: boolean;
  neighbours: string[];
}

export const REGIONS = data as Region[];
export const REGION: Record<string, Region> = Object.fromEntries(REGIONS.map((region) => [region.id, region]));
export const NATIONS = Object.keys(scenario.nations) as NationId[];

/** What a region is worth to whoever holds it. */
export const VALUE: Record<string, number> = Object.fromEntries(
  REGIONS.map((region) => [region.id, 1 + region.industry + Math.min(region.population / 2, 6) + (region.capital ? 10 : 0)]),
);

export const other = (bloc: Bloc): Bloc => (bloc === 'entente' ? 'central' : 'entente');
export const blocOf = (state: Campaign, region: string) => state.nations[state.regions[region]!.controller].bloc;
export const monthOf = (turn: number) => (balance.campaign.firstMonth + turn) % 12;

/** Steps from every reachable region to the nearest source, walking only where `open` allows. */
export function spread(sources: string[], open: (region: string) => boolean, limit = Infinity): Map<string, number> {
  const steps = new Map(sources.map((id) => [id, 0]));
  for (const [id, distance] of steps)
    if (distance < limit) for (const next of REGION[id]!.neighbours) if (!steps.has(next) && open(next)) steps.set(next, distance + 1);
  return steps;
}

/** Supply of a bloc everywhere it can reach: full at home, thinner with every conquered region crossed. */
export function supplyMap(state: Campaign, bloc: Bloc): Map<string, number> {
  const open = (id: string) => blocOf(state, id) === bloc;
  const home = REGIONS.filter((region) => open(region.id) && state.nations[region.owner].bloc === bloc).map((region) => region.id);
  const { supplyPerForeignRegion, supplyWorst } = balance.land;
  return new Map([...spread(home, open)].map(([id, steps]) => [id, Math.max(supplyWorst, 1 - steps * supplyPerForeignRegion)]));
}

export const supplyAt = (state: Campaign, region: string, bloc: Bloc) =>
  supplyMap(state, bloc).get(region) ?? balance.land.supplyWorst;

/** Where an army may go in a month: any region of its own side joined to it by friendly land or ports. */
export function reachable(state: Campaign, nation: NationId, from: string): Map<string, number> {
  const { bloc } = state.nations[nation];
  const open = (id: string) => (bloc === 'neutral' ? state.regions[id]!.controller === nation : blocOf(state, id) === bloc);
  return spread([from], open, balance.land.marchSteps);
}

/** How deep trenches can be: shallow in 1914 while armies still march, and on the endless eastern plains. */
export function trenchLimit(turn: number, region: string): number {
  const { trenchMax, trenchMaxVast, trenchMaxMovement, movementTurns } = balance.land;
  return Math.min(REGION[region]!.vast ? trenchMaxVast : trenchMax, turn < movementTurns ? trenchMaxMovement : trenchMax);
}

/** Belgium is the only neutral that can be attacked in this scenario. */
export function canAttack(state: Campaign, nation: NationId, region: string): boolean {
  const { bloc } = state.nations[nation];
  const target = blocOf(state, region);
  if (bloc === 'neutral') return false;
  return target === 'neutral' ? state.regions[region]!.controller === 'belgium' : target !== bloc;
}
