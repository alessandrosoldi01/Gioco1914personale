import balance from '../data/balance.json';
import { forecast, shellsNeeded, type Outcome } from './combat';
import { estimate, garrisonOf } from './intel';
import { habitOf } from './memory';
import { nationData } from './setup';
import type { Army, ArmyOrder, Bloc, Campaign, NationId, NationOrders } from './types';
import { blocOf, monthOf, REGION, supplyMap } from './world';

export interface AttackPreview {
  men: number;
  enemyLow: number;
  enemyHigh: number;
  worst: Outcome;
  best: Outcome;
}

/**
 * What the player may expect from the attacks ordered against a region, from what they can know:
 * their own armies exactly, the enemy only through estimates.
 */
export function previewAttack(state: Campaign, orders: NationOrders, target: string): AttackPreview | null {
  const attacks = Object.entries(orders.armies).flatMap(([id, order]) => {
    const army = state.armies.find((one) => one.id === id);
    return army && order.kind === 'attack' && order.to === target ? [{ army, order }] : [];
  });
  if (attacks.length === 0) return null;
  const nation: NationId = attacks[0]!.army.nation;
  const bloc = (orders.entry?.side ?? state.nations[nation].bloc) as Bloc;
  const force = attacks.map(({ army }) => army);
  const men = force.reduce((sum, army) => sum + army.men, 0);
  const average = (pick: (army: Army) => number) => force.reduce((sum, army) => sum + pick(army) * army.men, 0) / men;
  const lead = attacks.reduce((best, one) => (one.army.men > best.army.men ? one : best));
  const order = lead.order as Extract<ArmyOrder, { kind: 'attack' }>;

  // The garrison plus the help the neighbours can send, at the two ends of the estimate.
  const holder = state.regions[target]!.controller;
  const here = estimate(state, nation, target);
  let low = Math.max(here.low, 0) + garrisonOf(state, target);
  let high = here.high;
  for (const next of REGION[target]!.neighbours) {
    if (blocOf(state, next) !== blocOf(state, target)) continue;
    const near = estimate(state, nation, next);
    high += Math.max(0, near.high - garrisonOf(state, next)) * balance.combat.support;
  }

  const supply = supplyMap(state, bloc);
  const wanted = attacks.reduce((sum, one) => sum + shellsNeeded(one.army.men, (one.order as typeof order).doctrine), 0);
  const { worst, best } = forecast(
    {
      seed: 0,
      key: '',
      terrain: REGION[target]!.terrain,
      month: monthOf(state.turn),
      fort: state.regions[target]!.fort,
      trench: Math.round(state.regions[target]!.trench),
      ground: state.regions[target]!.ground,
      attacker: {
        men,
        cohesion: average((army) => army.cohesion),
        quality: average((army) => army.quality),
        supply: average((army) => supply.get(army.region) ?? balance.land.supplyWorst),
        shells: Math.min(wanted, state.nations[nation].shells * 0.7),
        doctrine: order.doctrine,
        preparation: average((army) => army.preparation),
        intensity: order.intensity,
        reserve: order.reserve,
        habit: habitOf(state, holder, nation, order.doctrine),
      },
      defender: { men: here.mid, cohesion: 0.9, quality: nationData(holder).quality, supply: 1, shells: 1e3, doctrine: 'line' },
    },
    low,
    high,
  );
  return { men, enemyLow: low, enemyHigh: high, worst, best };
}
