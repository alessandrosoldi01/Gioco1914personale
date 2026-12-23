import balance from '../data/balance.json';
import { clamp, roll } from './rng';

const rules = balance.combat;

export type Terrain = 'plain' | 'hills' | 'mountain';
export type AttackDoctrine = 'assault' | 'barrage' | 'mountain';
export type DefenceDoctrine = 'line' | 'depth';
export type Intensity = 1 | 2 | 3;
export type Intervention = 'steady' | 'press' | 'commit' | 'stop';
export type Outcome = 'repulsed' | 'stalled' | 'limited' | 'taken';

interface Side {
  /** Thousands of men. */
  men: number;
  cohesion: number;
  /** Training and equipment, 1 is the average of 1914. */
  quality: number;
  supply: number;
  shells: number;
}

export interface BattleSetup {
  seed: number;
  key: string;
  terrain: Terrain;
  /** 0 is January. */
  month: number;
  fort: number;
  trench: number;
  /** Ground won in the previous month, see RegionState. */
  ground?: number;
  attacker: Side & {
    doctrine: AttackDoctrine;
    /** Months spent preparing, 0 to 2. */
    preparation: number;
    intensity: Intensity;
    /** Share of the men held back, 0 to 0.3. */
    reserve: number;
    /** How used the defender is to this doctrine. */
    habit: number;
  };
  defender: Side & { doctrine: DefenceDoctrine };
}

/** One reason of a result: above 1 it helped the attacker, below 1 the defender. */
export interface Cause {
  id: 'numbers' | 'shells' | 'cohesion' | 'quality' | 'supply' | 'terrain' | 'winter' | 'fort' | 'trench' | 'preparation' | 'doctrine' | 'habit' | 'chance';
  value: number;
}

/** How things stood at the end of a phase; the first entry is the eve of the battle. */
export interface Moment {
  progress: number;
  attackerLosses: number;
  defenderLosses: number;
  reserveUsed: boolean;
}

export interface Battle {
  setup: BattleSetup;
  phase: number;
  /** Ground gained, 100 takes the region. */
  progress: number;
  attackerLosses: number;
  defenderLosses: number;
  reserveUsed: boolean;
  over: boolean;
  outcome: Outcome | null;
  causes: Cause[];
  history: Moment[];
}

const PHASES = 3;
const isWinter = (month: number) => month >= 10 || month <= 2;

/** Men who can really fight: what exceeds the width of the ground counts little. */
function fighting(men: number, terrain: Terrain): number {
  const width = rules.frontage[terrain];
  return Math.max(1, Math.min(men, width) + Math.max(0, men - width) * rules.crowdValue);
}

function shellFactor(shells: number, need: number): number {
  return rules.shellsWorst + (rules.shellsBest - rules.shellsWorst) * clamp(shells / Math.max(need, 0.01), 0, 1);
}

/** How the defenders really fight: depth needs enough men to give ground and come back. */
export const effectiveDefence = (defender: BattleSetup['defender']): DefenceDoctrine =>
  defender.men < rules.depthMinimumMen ? 'line' : defender.doctrine;

/** Shells, in thousands of tons, that an attack uses up. */
export const shellsNeeded = (men: number, doctrine: AttackDoctrine) => men * rules.shellNeed[doctrine];

/** The whole formula: the odds are the product of these numbers. */
export function battleFactors(setup: BattleSetup, committed = false): Cause[] {
  const { attacker: a, defender: d, terrain } = setup;
  const engaged = committed ? a.men * (1 + a.reserve * (rules.reserveFresh - 1)) : a.men * (1 - a.reserve);
  const mountainTroops = a.doctrine === 'mountain' && terrain === 'mountain' ? rules.mountainOnMountain : 1;
  return [
    { id: 'numbers', value: (fighting(engaged, terrain) / fighting(d.men, terrain)) ** rules.numbersPower },
    {
      id: 'shells',
      value: shellFactor(a.shells, shellsNeeded(a.men, a.doctrine)) / shellFactor(d.shells, shellsNeeded(d.men, 'assault')),
    },
    { id: 'cohesion', value: (a.cohesion / d.cohesion) ** rules.cohesionPower },
    { id: 'quality', value: (a.quality / d.quality) ** rules.qualityPower },
    { id: 'supply', value: (a.supply / d.supply) ** rules.supplyPower },
    { id: 'terrain', value: rules.terrain[terrain] },
    { id: 'winter', value: isWinter(setup.month) ? rules.winter[terrain] : 1 },
    { id: 'fort', value: 1 / (1 + rules.fort * setup.fort) },
    { id: 'trench', value: 1 / (1 + rules.trench * setup.trench) },
    { id: 'preparation', value: 1 + rules.preparation * a.preparation },
    { id: 'doctrine', value: rules.doctrine[a.doctrine][effectiveDefence(d)] * mountainTroops },
    { id: 'habit', value: 1 - rules.habit * Math.min(a.habit, rules.habitMax) },
  ];
}

export const battleOdds = (setup: BattleSetup, committed = false) =>
  battleFactors(setup, committed).reduce((odds, factor) => odds * factor.value, 1);

function phaseGain(setup: BattleSetup, odds: number, phase: number): number {
  const gaveGround = phase === 0 && effectiveDefence(setup.defender) === 'depth' ? rules.depthGivesGround : 0;
  const pace = rules.intensity[setup.attacker.intensity].gain;
  return clamp((odds - rules.gainOffset) * rules.gainPerPhase * pace, -8, 60) + gaveGround;
}

const outcomeOf = (progress: number): Outcome =>
  progress >= 100 ? 'taken' : progress >= rules.limitedAt ? 'limited' : progress >= rules.stalledAt ? 'stalled' : 'repulsed';

function fight(battle: Battle, move: Intervention): Battle {
  const { setup, phase } = battle;
  const reserveUsed = battle.reserveUsed || move === 'commit';
  const chance = 1 + (roll(setup.seed, `${setup.key}:${phase}`) * 2 - 1) * rules.chance;
  const factors = battleFactors(setup, reserveUsed);
  const odds = factors.reduce((product, factor) => product * factor.value, chance);
  const press = move === 'press' ? rules.press : { gain: 1, loss: 1 };
  const intensity = rules.intensity[setup.attacker.intensity].loss * press.loss;
  const gain = phaseGain(setup, odds, phase);

  const engaged = setup.attacker.men * (reserveUsed ? 1 : 1 - setup.attacker.reserve);
  const share = (rate: number) => Math.min(rate, 0.2);
  const progress = Math.max(0, battle.progress + (gain > 0 ? gain * press.gain : gain));
  const over = phase + 1 >= PHASES || progress >= 100;
  const strongest = [...factors, { id: 'chance' as const, value: chance }]
    .sort((x, y) => Math.abs(Math.log(y.value)) - Math.abs(Math.log(x.value)))
    .slice(0, 3);
  const attackerLosses = battle.attackerLosses + engaged * share(rules.attackerLoss * intensity * odds ** -rules.lossPower);
  const defenderLosses =
    battle.defenderLosses + setup.defender.men * share(rules.defenderLoss * intensity * odds ** rules.lossPower);
  return {
    setup,
    phase: phase + 1,
    progress,
    attackerLosses,
    defenderLosses,
    reserveUsed,
    over,
    outcome: over ? outcomeOf(progress) : null,
    causes: strongest,
    history: [...battle.history, { progress, attackerLosses, defenderLosses, reserveUsed }],
  };
}

/** Opens the battle and fights the first of its three phases. */
export function startBattle(setup: BattleSetup): Battle {
  const reserveUsed = setup.attacker.reserve === 0;
  const eve: Moment = { progress: setup.ground ?? 0, attackerLosses: 0, defenderLosses: 0, reserveUsed };
  return fight(
    { setup, phase: 0, ...eve, over: false, outcome: null, causes: [], history: [eve] },
    'steady',
  );
}

/** What the attacker does between two phases. Stopping ends the battle there. */
export function intervene(battle: Battle, move: Intervention): Battle {
  if (battle.over) return battle;
  if (move === 'stop') return { ...battle, over: true, outcome: outcomeOf(battle.progress) };
  if (move === 'commit' && battle.reserveUsed) throw new Error('Reserves already committed');
  return fight(battle, move);
}

/** Honest expectation from an estimate of the enemy: a band, never a single answer. */
export function forecast(setup: BattleSetup, enemyLow: number, enemyHigh: number): { worst: Outcome; best: Outcome } {
  const result = (men: number, chance: number) => {
    const seen = { ...setup, defender: { ...setup.defender, men } };
    let progress = setup.ground ?? 0;
    for (let phase = 0; phase < PHASES && progress < 100; phase++)
      progress = Math.max(0, progress + phaseGain(seen, battleOdds(seen, setup.attacker.reserve === 0 || phase > 0) * chance, phase));
    return outcomeOf(progress);
  };
  // Three rolls rarely all go the same way: 0.7 of the extreme covers nearly every battle.
  const swing = rules.chance * 0.7;
  return { worst: result(enemyHigh, 1 - swing), best: result(enemyLow, 1 + swing) };
}
