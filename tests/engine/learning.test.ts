import { expect, test } from 'vitest';
import trained from '../../data/ai-weights.json';
import { computerOrders, everyone } from '../../engine/ai';
import { newCampaign } from '../../engine/setup';
import { finishTurn } from '../../engine/turn';
import type { Campaign, NationOrders } from '../../engine/types';
import { REGION } from '../../engine/world';

const commander = { ...trained.default, memory: 0.5 };

/** German men who will stand in a region once this month's orders are carried out. */
function planned(state: Campaign, region: string): number {
  const orders = computerOrders(state, 'germany', commander);
  return state.armies
    .filter((army) => army.nation === 'germany')
    .reduce((sum, army) => {
      const order = orders.armies[army.id];
      return sum + ((order && 'to' in order ? order.to : army.region) === region ? army.men : 0);
    }, 0);
}

// Metz and not Alsace, which often changes hands in the first month.
test('an opponent sends men where it has been struck before', () => {
  let more = 0;
  let less = 0;
  for (let seed = 1; seed <= 20; seed++) {
    let state = newCampaign({ seed, player: null });
    for (let month = 0; month < 2 + (seed % 3); month++) state = finishTurn(state, {});
    state.memory.germany.threat = {};
    const before = planned(state, 'metz');
    state.memory.germany.threat = { metz: 2.5 };
    const after = planned(state, 'metz');
    if (after > before) more++;
    if (after < before) less++;
  }
  expect(less).toBe(0);
  // Not always: sometimes nobody is within a month's march.
  expect(more).toBeGreaterThanOrEqual(10);
});

const TARGET = 'alsace';

/** A stubborn player: France throws itself at the same place, the same way, every month. */
function groundWon(seed: number, remembers: boolean): number {
  let state = newCampaign({ seed, player: 'france' });
  // Without its fort the place can fall, so the difference can be measured.
  state.regions[TARGET]!.fort = 0;
  let won = 0;
  for (let month = 0; month < 5; month++) {
    if (!remembers) for (const memory of Object.values(state.memory)) Object.assign(memory, { threat: {}, habits: {} });
    const player: NationOrders = { armies: {}, focus: 'balanced' };
    for (const army of state.armies)
      if (army.nation === 'france' && REGION[TARGET]!.neighbours.includes(army.region) && state.regions[TARGET]!.controller === 'germany')
        player.armies[army.id] = { kind: 'attack', to: TARGET, doctrine: 'assault', intensity: 2, reserve: 0 };
    state = finishTurn(state, { all: { ...everyone(state, { germany: commander }), france: player } });
    won += state.regions[TARGET]!.controller === 'france' ? 100 : state.regions[TARGET]!.ground;
  }
  return won;
}

test('repeating the same attack pays less against an opponent who remembers', () => {
  let remembering = 0;
  let forgetful = 0;
  for (let seed = 1; seed <= 25; seed++) {
    remembering += groundWon(seed, true);
    forgetful += groundWon(seed, false);
  }
  expect(remembering).toBeLessThan(forgetful * 0.9);
});
