import { expect, test } from 'vitest';
import { battleOdds, forecast, intervene, startBattle, type BattleSetup } from '../../engine/combat';

const base: BattleSetup = {
  seed: 7, key: 'test', terrain: 'plain', month: 7, fort: 0, trench: 0,
  attacker: { men: 300, reserve: 0, cohesion: 1, quality: 1, supply: 1, shells: 80, doctrine: 'assault', preparation: 0, intensity: 2, habit: 0 },
  defender: { men: 300, cohesion: 1, quality: 1, supply: 1, shells: 80, doctrine: 'line' },
};
const attacker = (change: Partial<BattleSetup['attacker']>): BattleSetup => ({ ...base, attacker: { ...base.attacker, ...change } });
const defender = (change: Partial<BattleSetup['defender']>): BattleSetup => ({ ...base, defender: { ...base.defender, ...change } });
function play(setup: BattleSetup, moves: ('steady' | 'press' | 'commit' | 'stop')[] = ['steady', 'steady']) {
  let battle = startBattle(setup);
  for (const move of moves) battle = intervene(battle, move);
  return battle;
}

test('equal armies on open ground do not break through', () => {
  expect(play(base).outcome).not.toBe('taken');
});

test('a well supplied attack at two to one takes the ground', () => {
  expect(play(defender({ men: 120 })).outcome).toBe('taken');
});

test('ground, forts, trenches and winter all help the defender', () => {
  const odds = battleOdds(base);
  for (const change of [{ terrain: 'hills' }, { terrain: 'mountain' }, { fort: 2 }, { trench: 2 }, { month: 0 }] as const)
    expect(battleOdds({ ...base, ...change }), JSON.stringify(change)).toBeLessThan(odds);
});

test('preparation, shells and cohesion help the attacker', () => {
  expect(battleOdds(attacker({ preparation: 2 }))).toBeGreaterThan(battleOdds(base));
  expect(battleOdds(attacker({ shells: 2 }))).toBeLessThan(battleOdds(base));
  expect(battleOdds(attacker({ cohesion: 0.5 }))).toBeLessThan(battleOdds(base));
});

test('a repeated tactic loses its edge', () => {
  expect(battleOdds(attacker({ habit: 3 }))).toBeLessThan(battleOdds(base));
});

test('each doctrine has a place where it is the best and one where it is not', () => {
  const best = (setup: BattleSetup) =>
    (['assault', 'barrage', 'mountain'] as const)
      .map((doctrine) => ({ doctrine, odds: battleOdds({ ...setup, attacker: { ...setup.attacker, doctrine } }) }))
      .sort((a, b) => b.odds - a.odds)[0]!.doctrine;
  expect(best(base)).toBe('barrage');
  expect(best(attacker({ shells: 25 }))).toBe('assault');
  const mountain: BattleSetup = { ...base, terrain: 'mountain' };
  expect(best({ ...mountain, defender: { ...base.defender, doctrine: 'depth' } })).toBe('mountain');
  expect(best({ ...mountain, attacker: { ...base.attacker, shells: 40 } })).toBe('mountain');
  // Even in the mountains, plenty of shells against a rigid line can be the better choice.
  expect(best(mountain)).toBe('barrage');
});

test('men beyond what the ground can hold add little', () => {
  const gain = battleOdds(attacker({ men: 800 })) / battleOdds(attacker({ men: 420 }));
  expect(gain).toBeLessThan(1.3);
});

test('defence in depth needs men to work', () => {
  expect(battleOdds(defender({ doctrine: 'depth' }))).toBeLessThan(battleOdds(base));
  expect(battleOdds(defender({ men: 60, doctrine: 'depth' }))).toBe(battleOdds(defender({ men: 60 })));
});

test('same seed and same choices give the same battle', () => {
  expect(play(base, ['press', 'steady'])).toEqual(play(base, ['press', 'steady']));
});

test('chance alone never turns a hopeless attack into a victory', () => {
  for (let seed = 0; seed < 500; seed++) expect(play({ ...defender({ men: 420 }), seed, trench: 2, fort: 1 }).outcome).not.toBe('taken');
});

test('pressing on gains ground and costs men, stopping saves them', () => {
  const steady = play(base);
  const press = play(base, ['press', 'press']);
  const stop = play(base, ['stop']);
  expect(press.progress).toBeGreaterThan(steady.progress);
  expect(press.attackerLosses).toBeGreaterThan(steady.attackerLosses);
  expect(stop.over).toBe(true);
  expect(stop.attackerLosses).toBeLessThan(steady.attackerLosses);
});

test('reserves weaken the first blow and can be committed once', () => {
  const held = startBattle(attacker({ reserve: 0.3 }));
  expect(held.progress).toBeLessThan(startBattle(base).progress);
  const committed = intervene(held, 'commit');
  expect(committed.progress).toBeGreaterThan(intervene(held, 'steady').progress);
  expect(committed.reserveUsed).toBe(true);
  expect(() => intervene(committed, 'commit')).toThrow();
});

test('losses never exceed the men involved and are always paid', () => {
  for (const men of [5, 60, 300, 1500]) {
    const battle = play({ ...attacker({ men }), defender: { ...base.defender, men } }, ['press', 'press']);
    expect(battle.attackerLosses).toBeGreaterThan(0);
    expect(battle.attackerLosses).toBeLessThan(men);
    expect(battle.defenderLosses).toBeLessThan(men);
  }
});

test('the result names its three main causes, strongest first', () => {
  const { causes } = play({ ...base, terrain: 'mountain', month: 0, fort: 3 });
  expect(causes).toHaveLength(3);
  expect(causes.every((cause) => cause.value < 1)).toBe(true);
  expect(causes[0]!.id).toBe('winter');
});

test('the forecast is a band that contains almost every real result', () => {
  const rank = { repulsed: 0, stalled: 1, limited: 2, taken: 3 };
  const setup = defender({ men: 240 });
  const band = forecast(setup, 240, 240);
  let inside = 0;
  for (let seed = 0; seed < 400; seed++) {
    const { outcome } = play({ ...setup, seed });
    if (rank[outcome!] >= rank[band.worst] && rank[outcome!] <= rank[band.best]) inside++;
  }
  expect(inside).toBeGreaterThanOrEqual(390);
  expect(rank[forecast(setup, 100, 420).best]).toBeGreaterThan(rank[forecast(setup, 100, 420).worst]);
});
