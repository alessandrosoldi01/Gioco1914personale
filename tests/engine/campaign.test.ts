import { expect, test } from 'vitest';
import scenario from '../../data/scenario-1914.json';
import { newCampaign } from '../../engine/setup';
import { finishTurn, playTurn, resumeTurn } from '../../engine/turn';
import { estimate } from '../../engine/intel';
import { characterOf, computerOrders } from '../../engine/ai';
import { explainAdaptation } from '../../engine/memory';
import { score } from '../../engine/score';
import { supplyAt } from '../../engine/world';
import type { Campaign, NationOrders } from '../../engine/types';

const idle: NationOrders = { armies: {}, focus: 'balanced' };
const attack = (to: string) => ({ kind: 'attack', to, doctrine: 'assault', intensity: 2, reserve: 0 }) as const;
const army = (state: Campaign, id: string) => state.armies.find((one) => one.id === id);
/** A quiet world: nobody but the player does anything. */
const quiet = (state: Campaign, orders: NationOrders) => finishTurn(state, { all: { [state.player!]: orders } });

test('the campaign opens in August 1914 with Italy and Britain neutral', () => {
  const state = newCampaign({ seed: 1, player: 'italy' });
  expect(state.turn).toBe(0);
  expect(state.nations.italy.bloc).toBe('neutral');
  expect(state.nations.uk.bloc).toBe('neutral');
  expect(state.nations.germany.bloc).toBe('central');
});

test('a turn never changes the state it started from', () => {
  const state = newCampaign({ seed: 1, player: 'italy' });
  const before = structuredClone(state);
  finishTurn(state, { player: idle });
  expect(state).toEqual(before);
});

test('same save and same orders give the same month', () => {
  const state = newCampaign({ seed: 4, player: 'france' });
  expect(finishTurn(state, { player: idle })).toEqual(finishTurn(structuredClone(state), { player: idle }));
});

test('a month can be interrupted between two phases of a battle and resumed', () => {
  const state = newCampaign({ seed: 3, player: 'germany' });
  const orders: NationOrders = { ...idle, armies: { 'germany-1': attack('liege'), 'germany-2': attack('liege') } };
  const run = playTurn(state, { player: orders });
  let step = run.next();
  expect(step.done).toBe(false);
  step = run.next('press');
  const rest: ('steady')[] = [];
  while (!step.done) { rest.push('steady'); step = run.next('steady'); }
  const again = resumeTurn(JSON.parse(JSON.stringify(state)), { player: orders }, ['press']);
  let resumed = again.step;
  while (!resumed.done) resumed = again.run.next('steady');
  expect(resumed.value).toEqual(step.value);
});

test('attacking Belgium brings it into the war on the other side', () => {
  const state = newCampaign({ seed: 3, player: 'germany' });
  const next = quiet(state, { ...idle, armies: { 'germany-1': attack('liege'), 'germany-2': attack('liege') } });
  expect(next.nations.belgium.bloc).toBe('entente');
  expect(next.regions.liege!.controller).toBe('germany');
  expect(army(next, 'germany-1')!.region).toBe('liege');
});

test('Britain can tie its entry to Belgium', () => {
  const state = newCampaign({ seed: 3, player: 'uk' });
  const pledge: NationOrders = { ...idle, entry: { side: 'entente', when: 'belgium' } };
  const strike: NationOrders = { ...idle, armies: { 'germany-1': attack('liege') } };
  expect(finishTurn(state, { all: { uk: pledge } }).nations.uk.bloc).toBe('neutral');
  expect(finishTurn(state, { all: { uk: pledge, germany: strike } }).nations.uk.bloc).toBe('entente');
});

test('impossible orders are refused with a reason', () => {
  const state = newCampaign({ seed: 1, player: 'france' });
  expect(() => quiet(state, { ...idle, armies: { 'france-1': attack('berlin') } })).toThrow(/reach/);
  expect(() => quiet(state, { ...idle, armies: { 'germany-1': { kind: 'move', to: 'paris' } } })).toThrow(/command/);
  expect(() => quiet(state, { ...idle, armies: { 'france-1': { kind: 'move', to: 'metz' } } })).toThrow(/reach/);
});

test('digging in raises trenches, up to a limit', () => {
  let state = newCampaign({ seed: 1, player: 'france' });
  const dig: NationOrders = { ...idle, armies: { 'france-3': { kind: 'fortify', stance: 'line' } } };
  for (let i = 0; i < 3; i++) state = quiet(state, dig);
  // The autumn of 1914 is still a war of movement.
  expect(state.regions.verdun!.trench).toBe(1);
  for (let i = 0; i < 4; i++) state = quiet(state, dig);
  expect(state.regions.verdun!.trench).toBe(3);
});

test('supply fades the further an army goes into conquered land', () => {
  const state = newCampaign({ seed: 1, player: 'germany' });
  for (const id of ['liege', 'hainaut', 'lille']) state.regions[id]!.controller = 'germany';
  state.nations.belgium.bloc = 'entente';
  const [home, near, far] = ['aachen', 'liege', 'lille'].map((id) => supplyAt(state, id!, 'central'));
  expect(home).toBe(1);
  expect(near).toBeLessThan(1);
  expect(far).toBeLessThan(near!);
});

test('estimates always contain the truth and are never exact', () => {
  for (let seed = 0; seed < 200; seed++) {
    const state = newCampaign({ seed, player: 'france' });
    for (const region of ['metz', 'aachen', 'galicia']) {
      const men = state.armies.filter((one) => one.region === region).reduce((sum, one) => sum + one.men, 0);
      const band = estimate(state, 'france', region);
      expect(band.low).toBeLessThanOrEqual(men);
      expect(band.high).toBeGreaterThanOrEqual(men);
      expect(band.high).toBeGreaterThan(band.low);
    }
  }
});

test('the computer cannot use what it could not see', () => {
  const state = newCampaign({ seed: 5, player: 'france' });
  const hidden = structuredClone(state);
  for (const one of hidden.armies) if (one.nation === 'france') { one.cohesion = 0.2; one.preparation = 2; }
  hidden.nations.france = { ...hidden.nations.france, shells: 0, gold: 0, men: 0, morale: 20 };
  expect(computerOrders(hidden, 'germany')).toEqual(computerOrders(state, 'germany'));
});

test('opponents remember where they were struck, forget slowly and can say so', () => {
  let state = newCampaign({ seed: 2, player: 'france' });
  expect(explainAdaptation(state, 'germany')).toBeNull();
  for (let i = 0; i < 2; i++) state = quiet(state, { ...idle, armies: { 'france-1': attack('alsace') } });
  const memory = state.memory.germany.threat.alsace!;
  expect(memory).toBeGreaterThan(1);
  expect(explainAdaptation(state, 'germany')).toEqual({ id: 'expects-attack', region: 'alsace', from: 'france' });
  state = quiet(state, idle);
  expect(state.memory.germany.threat.alsace).toBeLessThan(memory);
});

test('a feint makes the enemy fear the wrong place without a battle', () => {
  const state = newCampaign({ seed: 2, player: 'france' });
  const next = quiet(state, { ...idle, armies: { 'france-1': { kind: 'feint', to: 'alsace' } } });
  expect(next.memory.germany.threat.alsace).toBeGreaterThan(0.5);
  expect(next.regions.alsace!.controller).toBe('germany');
  expect(next.nations.france.losses).toBe(0);
});

test('habits learnt in one campaign can open the next one', () => {
  const state = newCampaign({ seed: 2, player: 'france', habits: { assault: 3 } });
  expect(state.memory.germany.habits.france).toEqual({ assault: 3 });
  expect(newCampaign({ seed: 2, player: 'france' }).memory.germany.habits).toEqual({});
});

test('a nation whose morale collapses leaves the war', () => {
  const state = newCampaign({ seed: 2, player: 'france' });
  state.nations.france.morale = 5;
  const next = quiet(state, idle);
  expect(next.nations.france.fallen).toBe(true);
  expect(next.armies.some((one) => one.nation === 'france')).toBe(false);
  expect(score(next, 'france').verdict).toBe('defeat');
});

test('twelve months between computers end cleanly and never break the books', () => {
  for (const seed of [1, 2, 3]) {
    let state = newCampaign({ seed, player: null });
    while (!state.over) {
      state = finishTurn(state, {});
      for (const nation of Object.values(state.nations)) {
        for (const value of [nation.men, nation.gold, nation.shells, nation.morale]) expect(Number.isFinite(value)).toBe(true);
        expect(nation.shells).toBeGreaterThanOrEqual(0);
        expect(nation.men).toBeGreaterThanOrEqual(0);
      }
      for (const one of state.armies) expect(one.men).toBeGreaterThan(0);
    }
    expect(state.turn).toBe(12);
  }
});

test('neighbouring armies that are not attacking come to help the defence', () => {
  const state = newCampaign({ seed: 6, player: 'france' });
  const strike: NationOrders = { ...idle, armies: { 'france-1': attack('alsace'), 'france-2': attack('alsace') } };
  state.regions.alsace!.fort = 0;
  const alone = structuredClone(state);
  alone.armies = alone.armies.filter((one) => one.region !== 'metz');
  const attackLosses = (next: Campaign) => {
    const battle = next.news.find((item) => item.kind === 'battle');
    return battle?.kind === 'battle' ? battle.attackerLosses : 0;
  };
  const open = quiet(alone, strike);
  expect(open.regions.alsace!.controller).toBe('france');
  expect(attackLosses(quiet(state, strike))).toBeGreaterThan(attackLosses(open));
});

test('holding what was threatened counts, for a nation that fights for an ally', () => {
  const state = newCampaign({ seed: 6, player: 'uk' });
  state.nations.uk.bloc = 'entente';
  state.nations.belgium.bloc = 'entente';
  const saved = score(state, 'uk').points;
  for (const id of ['liege', 'brabant', 'flanders', 'hainaut', 'ardennes']) state.regions[id]!.controller = 'germany';
  expect(saved).toBeGreaterThan(50);
  expect(score(state, 'uk').points).toBeLessThan(40);
});

test('half won ground stays for the next blow and is lost if nobody comes back', () => {
  const state = newCampaign({ seed: 6, player: 'france' });
  state.regions.alsace!.ground = 40;
  const strike: NationOrders = { ...idle, armies: { 'france-1': attack('alsace'), 'france-2': attack('alsace') } };
  const first = (from: Campaign) => playTurn(from, { all: { france: strike } }).next().value as { battle: { progress: number } };
  const cold = structuredClone(state);
  cold.regions.alsace!.ground = 0;
  expect(first(state).battle.progress).toBeCloseTo(first(cold).battle.progress + 40);
  const rested = quiet(state, idle).regions.alsace!.ground;
  expect(rested).toBeLessThan(40);
  expect(rested).toBeGreaterThan(0);
});

test('the plains of the east are too wide for a continuous trench line', () => {
  let state = newCampaign({ seed: 1, player: 'russia' });
  for (let i = 0; i < 4; i++) state = quiet(state, { ...idle, armies: { 'russia-2': { kind: 'fortify', stance: 'line' } } });
  expect(state.regions.poland!.trench).toBe(1);
});

test('a war without offensives wears out the home front, unless there is nothing left to win', () => {
  const state = newCampaign({ seed: 1, player: 'france' });
  const waiting = quiet(state, idle).nations.france.morale;
  for (const id of ['metz', 'alsace']) state.regions[id]!.controller = 'france';
  expect(waiting).toBeLessThan(quiet(state, idle).nations.france.morale);
});

test('each nation is judged against its own situation', () => {
  for (const [nation, [victory, advantage, stalemate]] of Object.entries(scenario.bars)) {
    expect(victory, nation).toBeGreaterThan(advantage!);
    expect(advantage, nation).toBeGreaterThan(stalemate!);
  }
  const state = newCampaign({ seed: 1, player: 'france' });
  expect(score(state, 'france').verdict).not.toBe('victory');
});

test('an army cannot cross a continent in a month', () => {
  const state = newCampaign({ seed: 1, player: 'germany' });
  expect(() => quiet(state, { ...idle, armies: { 'germany-8': { kind: 'move', to: 'aachen' } } })).toThrow(/reach/);
  expect(army(quiet(state, { ...idle, armies: { 'germany-8': { kind: 'move', to: 'berlin' } } }), 'germany-8')!.region).toBe('berlin');
});

test('commanders differ a little from one campaign to the next, always the same way for a seed', () => {
  expect(characterOf(1, 'germany')).toEqual(characterOf(1, 'germany'));
  expect(characterOf(1, 'germany')).not.toEqual(characterOf(2, 'germany'));
});
