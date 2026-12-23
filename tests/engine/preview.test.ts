import { expect, test } from 'vitest';
import { previewAttack } from '../../engine/preview';
import { newCampaign } from '../../engine/setup';
import { playTurn } from '../../engine/turn';
import type { NationOrders } from '../../engine/types';

const orders: NationOrders = {
  focus: 'balanced',
  armies: Object.fromEntries(['france-1', 'france-2'].map((id) => [id, { kind: 'attack', to: 'alsace', doctrine: 'assault', intensity: 2, reserve: 0.15 }])),
};
const rank = { repulsed: 0, stalled: 1, limited: 2, taken: 3 };

test('a preview counts every army sent against the same region', () => {
  const state = newCampaign({ seed: 1, player: 'france' });
  const preview = previewAttack(state, orders, 'alsace')!;
  expect(preview.men).toBeCloseTo(456);
  expect(preview.enemyLow).toBeLessThan(preview.enemyHigh);
  expect(rank[preview.worst]).toBeLessThanOrEqual(rank[preview.best]);
  expect(previewAttack(state, orders, 'metz')).toBeNull();
});

test('a preview cannot see what the player cannot see', () => {
  const state = newCampaign({ seed: 1, player: 'france' });
  const hidden = structuredClone(state);
  for (const army of hidden.armies) if (army.nation === 'germany') army.cohesion = 0.2;
  hidden.nations.germany.shells = 0;
  expect(previewAttack(hidden, orders, 'alsace')).toEqual(previewAttack(state, orders, 'alsace'));
});

test('the real battle usually falls inside the preview', () => {
  let inside = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const state = newCampaign({ seed, player: 'france' });
    const preview = previewAttack(state, orders, 'alsace')!;
    const run = playTurn(state, { all: { france: orders } });
    let step = run.next();
    while (!step.done) step = run.next(step.value.battle.reserveUsed ? 'steady' : 'commit');
    const battle = step.value.news.find((item) => item.kind === 'battle')!;
    if (battle.kind === 'battle' && rank[battle.outcome] >= rank[preview.worst] && rank[battle.outcome] <= rank[preview.best]) inside++;
  }
  expect(inside).toBeGreaterThanOrEqual(85);
});
