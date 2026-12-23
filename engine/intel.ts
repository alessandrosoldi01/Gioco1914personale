import balance from '../data/balance.json';
import { roll } from './rng';
import type { Campaign, NationId } from './types';
import { blocOf, REGION } from './world';

export interface Estimate {
  low: number;
  mid: number;
  high: number;
  near: boolean;
}

/** Men of the garrison, known to all: forts cannot be hidden. */
export const garrisonOf = (state: Campaign, region: string) =>
  balance.combat.garrison + balance.combat.garrisonPerFort * state.regions[region]!.fort;

/** Enemy men in a region as a nation sees them. The band always contains the truth. */
export function estimate(state: Campaign, viewer: NationId, region: string): Estimate {
  const { bloc } = state.nations[viewer];
  const near = REGION[region]!.neighbours.some((next) =>
    bloc === 'neutral' ? state.regions[next]!.controller === viewer : blocOf(state, next) === bloc,
  );
  const error = near ? balance.intel.near : balance.intel.far;
  const men = state.armies.reduce((sum, army) => (army.region === region ? sum + army.men : sum), 0);
  const garrison = garrisonOf(state, region);
  const drift = (roll(state.seed, `intel:${viewer}:${region}:${state.turn}`) * 2 - 1) * error * 0.8;
  const mid = men * (1 + drift) + garrison;
  return { low: men === 0 ? 0 : (mid - garrison) / (1 + error), mid, high: mid / (1 - error), near };
}
