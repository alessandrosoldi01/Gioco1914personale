import { expect, test } from 'vitest';
import { bend, fallen, figuresFor, frontAt, LINES, START } from '../battle/plan';
import { randomFrom } from '../battle/random';
import { intervene, startBattle } from '../engine/combat';
import { newCampaign } from '../engine/setup';
import { finishTurn } from '../engine/turn';

const moment = (progress: number, attackerLosses = 0, defenderLosses = 0) => ({ progress, attackerLosses, defenderLosses, reserveUsed: false });

test('the front on the field follows the ground gained, one line for each third', () => {
  expect(frontAt(0)).toBe(START);
  expect(frontAt(100)).toBe(LINES[2]);
  expect(frontAt(100 / 3)).toBeCloseTo(LINES[0]);
  for (let p = 1; p <= 100; p++) expect(frontAt(p)).toBeLessThan(frontAt(p - 1));
});

test('more losses in the rules mean more figures that fall, never the whole line', () => {
  const men = { attacker: 400, defender: 200 };
  const drawn = { attacker: 90, defender: 60 };
  const light = fallen(moment(0), moment(20, 8, 4), men, drawn);
  const heavy = fallen(moment(0), moment(20, 40, 20), men, drawn);
  expect(heavy.attacker).toBeGreaterThan(light.attacker);
  expect(heavy.defender).toBeGreaterThan(light.defender);
  expect(fallen(moment(0), moment(20, 400, 200), men, drawn).attacker).toBeLessThan(drawn.attacker / 2);
});

test('scenery helpers stay in range', () => {
  for (let x = -40; x < 40; x += 0.3) expect(Math.abs(bend(x))).toBeLessThanOrEqual(1.1);
  expect(figuresFor(30, 90)).toBe(36);
  expect(figuresFor(900, 90)).toBe(90);
  const [a, b] = [randomFrom(7), randomFrom(7)];
  for (let i = 0; i < 50; i++) expect(a()).toBe(b());
});

test('a battle remembers every phase, and the month keeps the battles of the player to watch again', () => {
  const orders = { focus: 'balanced' as const, armies: { 'france-1': { kind: 'attack' as const, to: 'alsace', doctrine: 'assault' as const, intensity: 2 as const, reserve: 0.15 } } };
  const after = finishTurn(newCampaign({ seed: 3, player: 'france' }), { player: orders });
  const own = after.news.find((item) => item.kind === 'battle' && item.region === 'alsace');
  if (own?.kind !== 'battle' || !own.replay) throw new Error('no battle to watch');
  expect(own.replay.history).toHaveLength(own.replay.phase + 1);
  expect(own.replay.history.at(-1)!.attackerLosses).toBe(own.attackerLosses);
  for (const item of after.news)
    if (item.kind === 'battle' && item.attacker !== 'france' && item.defender !== 'france') expect(item.replay).toBeUndefined();

  // What the scene computes by itself is what the rules decide.
  let shown = startBattle(own.replay.setup);
  expect(shown.history[1]).toEqual(own.replay.history[1]);
  shown = intervene(shown, 'stop');
  expect(shown.over).toBe(true);
});
