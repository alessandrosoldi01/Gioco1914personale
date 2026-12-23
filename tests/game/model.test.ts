import { expect, test } from 'vitest';
import balance from '../../data/balance.json';
import { newCampaign } from '../../engine/setup';
import { finishTurn, recruitsOf } from '../../engine/turn';
import type { News } from '../../engine/types';
import { attention, emptyOrders, headlines, setEntry, setOrder, targets } from '../../ui/game/model';

test('a French army on the frontier can march or attack, only where the rules allow', () => {
  const state = newCampaign({ seed: 1, player: 'france' });
  const found = targets(state, emptyOrders(), 'france-1');
  expect(found.attack).toContain('alsace');
  expect(found.attack).not.toContain('nancy');
  expect(found.move).toContain('paris');
  expect(found.move).not.toContain('nancy');
  expect(found.move).not.toContain('alsace');
});

test('neutral Italy can attack only once the player has chosen a side', () => {
  const state = newCampaign({ seed: 1, player: 'italy' });
  expect(targets(state, emptyOrders(), 'italy-2').attack).toEqual([]);
  const joined = setEntry(emptyOrders(), 'entente');
  expect(targets(state, joined, 'italy-2').attack).toContain('gorizia');
});

test('changing side or staying neutral cancels the orders that depended on it', () => {
  const ordered = setOrder(setEntry(emptyOrders(), 'entente'), 'italy-2', { kind: 'prepare' });
  expect(setEntry(ordered, null).armies).toEqual({});
  expect(setOrder(ordered, 'italy-2', null).armies).toEqual({});
});

test('the morning report keeps five news items, the player first', () => {
  const battle = (attacker: 'france' | 'russia', defender: 'germany' | 'austria'): News => ({
    kind: 'battle', region: 'metz', attacker, defender, outcome: 'stalled', attackerLosses: 1, defenderLosses: 1, causes: [],
  });
  const news: News[] = [...Array(6).fill(battle('russia', 'austria')), battle('france', 'germany'), { kind: 'war', nation: 'belgium', side: 'entente' }];
  const top = headlines(news, 'france');
  expect(top).toHaveLength(5);
  expect(top[0]).toEqual(battle('france', 'germany'));
  expect(top[1]!.kind).toBe('war');
});

test('what needs attention is listed by urgency', () => {
  const state = newCampaign({ seed: 1, player: 'france' });
  state.nations.france.shells = 0;
  state.nations.france.morale = 20;
  const list = attention(state, emptyOrders());
  expect(list[0]!.id).toBe('morale');
  expect(list.map((item) => item.id)).toContain('shells');
});

test('a new army can be raised even when replacements empty the reserves', () => {
  const state = newCampaign({ seed: 1, player: 'france' });
  Object.assign(state.nations.france, { men: 0, gold: 200, shells: 100 });
  expect(recruitsOf(state, 'france', 'balanced')).toBeGreaterThan(balance.economy.raise.men);
  const after = finishTurn(state, { player: { ...emptyOrders(), raise: true } });
  const count = (one: typeof state) => one.armies.filter((army) => army.nation === 'france').length;
  expect(count(after)).toBe(count(state) + 1);
});
