import balance from '../data/balance.json';
import trained from '../data/ai-weights.json';
import { battleOdds, shellsNeeded, type AttackDoctrine, type BattleSetup } from './combat';
import { estimate, garrisonOf } from './intel';
import { clamp, roll } from './rng';
import { aimsOf } from './score';
import { nationData } from './setup';
import type { Army, Bloc, Campaign, NationId, NationOrders } from './types';
import { blocOf, canAttack, monthOf, NATIONS, other, reachable, REGION, REGIONS, supplyMap, trenchLimit, VALUE } from './world';

/** The character of a commander. Found by training, see docs/COMBAT.md. */
export type Weights = typeof trained.default;

export const weightsOf = (nation: NationId): Weights =>
  (trained as Partial<Record<NationId, Weights>>)[nation] ?? trained.default;

/** Each campaign has its own commanders: the trained character, a little different every time. */
export function characterOf(seed: number, nation: NationId, trainedWeights = weightsOf(nation)): Weights {
  const entries = Object.entries(trainedWeights).map(([key, value]) => {
    const drift = 1 + (roll(seed, `character:${nation}:${key}`) * 2 - 1) * balance.ai.variety;
    return [key, value * (key === 'odds' ? 1 + (drift - 1) * 0.4 : drift)];
  });
  return Object.fromEntries(entries) as Weights;
}

const DOCTRINES: AttackDoctrine[] = ['assault', 'barrage', 'mountain'];
const menOf = (armies: Army[]) => armies.reduce((sum, army) => sum + army.men, 0);

/** How the land war is going, from public facts: above 0 the Entente is gaining. */
export function balanceOfWar(state: Campaign): number {
  let gained = 0;
  for (const { id, owner } of REGIONS) {
    const now = blocOf(state, id);
    const then = state.nations[owner].bloc;
    if (now !== then) gained += (now === 'entente' ? 1 : now === 'central' ? -1 : 0) * VALUE[id]!;
  }
  return clamp(gained / 40, -1.5, 1.5);
}

/**
 * Orders of a computer nation. It reads its own side exactly and the enemy only through
 * `estimate`, public events and the map: the same things the player sees.
 */
export function computerOrders(state: Campaign, nation: NationId, w: Weights = characterOf(state.seed, nation)): NationOrders {
  const own = state.nations[nation];
  const orders: NationOrders = { armies: {}, focus: 'balanced' };
  if (own.fallen) return orders;
  const mine = state.armies.filter((army) => army.nation === nation);
  orders.focus = own.shells < menOf(mine) * 0.1 * (0.5 + w.shells) ? 'shells' : own.men < 60 ? 'men' : 'balanced';
  orders.raise = own.men > balance.economy.raise.men * 1.4 && own.gold > balance.economy.raise.gold * 1.5;
  if (nation === 'uk') orders.blockade = true;

  if (own.bloc === 'neutral') {
    for (const army of mine) orders.armies[army.id] = { kind: 'fortify', stance: 'line' };
    if (nation === 'uk') {
      const losing = -balanceOfWar(state);
      orders.entry = { side: 'entente', when: losing > w.entry * 0.15 ? 'now' : 'belgium' };
      
    }
    if (nation === 'italy') {
      const tide = balanceOfWar(state) * 1.2;
      const wish = (side: Bloc) => state.offers[side] + (side === 'entente' ? tide + 0.4 : -tide) + state.turn * 0.08;
      const side: Bloc = wish('entente') >= wish('central') ? 'entente' : 'central';
      if (wish(side) > w.entry) orders.entry = { side, when: 'now' };
    }
    return orders;
  }

  const bloc = own.bloc;
  // A side that feels in trouble promises more.
  const trouble = balanceOfWar(state) * (bloc === 'entente' ? -1 : 1);
  if (state.nations.italy.bloc === 'neutral')
    orders.offer = nation === 'austria' ? (trouble > 0.6 ? 1 : 0) : clamp(Math.round(1 + trouble * 1.5 + state.turn * 0.12), 0, 3);

  const supply = supplyMap(state, bloc);
  const seen = new Map<string, number>();
  const enemyMen = (id: string) => {
    if (!seen.has(id)) seen.set(id, estimate(state, nation, id).mid);
    return seen.get(id)!;
  };
  /** Who would really be met there, counting the help of the neighbours. */
  const resistance = (id: string) =>
    enemyMen(id) + REGION[id]!.neighbours.reduce((sum, next) => (blocOf(state, next) === blocOf(state, id) ? sum + (enemyMen(next) - garrisonOf(state, next)) * balance.combat.support : sum), 0);
  const hostile = (id: string) => blocOf(state, id) === other(bloc);
  const allies = state.armies.filter((army) => state.nations[army.nation].bloc === bloc);
  const threat = (id: string) => {
    let men = 0;
    for (const next of REGION[id]!.neighbours) if (hostile(next)) men += enemyMen(next);
    return men * (1 + w.memory * (state.memory[nation].threat[id] ?? 0));
  };

  // How attractive each target is, counting what lies behind it.
  const worth = new Map<string, number>();
  const targets = REGIONS.filter(({ id }) => canAttack(state, nation, id)).map(({ id }) => id);
  for (const id of targets) worth.set(id, (VALUE[id]! + (aimsOf(nation).includes(id) ? 6 : 0)) * (state.nations[REGION[id]!.owner].bloc === bloc ? 1.5 : 1));
  for (let step = 0; step < 3; step++)
    for (const id of targets)
      for (const next of REGION[id]!.neighbours)
        if (worth.has(next)) worth.set(id, Math.max(worth.get(id)!, worth.get(next)! * w.beyond));

  const month = monthOf(state.turn);
  const free = new Set(mine);
  const plan = new Map(allies.map((army) => [army.id, army.region]));
  const present = (id: string) => allies.reduce((sum, army) => (plan.get(army.id) === id ? sum + army.men : sum), 0);

  /** Odds asked before attacking: less where the job is half done. */
  const asked = (target: string) => w.odds * (1 - state.regions[target]!.ground / 220);
  const consider = (target: string) => {
    const region = REGION[target]!;
    const near = [...free].filter((army) => region.neighbours.includes(army.region)).sort((a, b) => b.men - a.men);
    const force: Army[] = [];
    let best: { odds: number; doctrine: AttackDoctrine } | null = null;
    for (const army of near) {
      force.push(army);
      const men = menOf(force);
      const average = (pick: (one: Army) => number) => force.reduce((sum, one) => sum + pick(one) * one.men, 0) / men;
      best = null;
      for (const doctrine of DOCTRINES) {
        const setup: BattleSetup = {
          seed: 0, key: '', terrain: region.terrain, month, fort: state.regions[target]!.fort, trench: state.regions[target]!.trench,
          attacker: {
            men, cohesion: average((one) => one.cohesion), quality: average((one) => one.quality),
            supply: average((one) => supply.get(one.region) ?? balance.land.supplyWorst),
            shells: Math.min(own.shells * 0.7, shellsNeeded(men, doctrine)), doctrine,
            preparation: average((one) => one.preparation), intensity: 2, reserve: 0,
            habit: state.memory[nationAt(state, target)].habits[nation]?.[doctrine] ?? 0,
          },
          defender: { men: resistance(target), cohesion: 0.9, quality: nationData(nationAt(state, target)).quality, supply: 1, shells: 1e3, doctrine: 'line' },
        };
        const odds = battleOdds(setup);
        if (!best || odds > best.odds) best = { odds, doctrine };
      }
      if (best!.odds >= asked(target)) break;
    }
    if (!best) return null;
    const exposed = [...new Set(force.map((army) => army.region))].reduce((sum, id) => {
      const left = present(id) - menOf(force.filter((army) => army.region === id));
      const danger = threat(id) - (hostile(target) ? enemyMen(target) : 0);
      return sum + (danger > left * 1.5 ? VALUE[id]! * Math.min(1, danger / 300) : 0);
    }, 0);
    const chance = clamp((best.odds + state.regions[target]!.ground / 100 - 0.8) / 0.6, 0, 1);
    const neutral = blocOf(state, target) === 'neutral' ? w.neutral : 0;
    const utility = worth.get(target)! * chance - (menOf(force) / 100) * w.loss - exposed * w.exposure - neutral;
    return { target, force, ...best, utility };
  };

  const attacked = new Set<string>();
  for (;;) {
    const options = targets.filter((id) => !attacked.has(id)).map(consider).filter((option) => option !== null);
    const [choice] = options.filter((option) => option.odds >= asked(option.target) && option.utility > 0).sort((a, b) => b.utility - a.utility);
    if (!choice) break;
    attacked.add(choice.target);
    const intensity = choice.odds > w.odds * 1.3 ? 2 : w.intensity > 0.6 ? 3 : w.intensity < 0.25 ? 1 : 2;
    for (const army of choice.force) {
      free.delete(army);
      plan.set(army.id, choice.target);
      orders.armies[army.id] = { kind: 'attack', to: choice.target, doctrine: choice.doctrine, intensity, reserve: clamp(w.reserve, 0, 0.3) };
    }
  }

  // The others go where they are needed most, to defend or to prepare the next blow.
  const front = REGIONS.filter(({ id, neighbours }) => blocOf(state, id) === bloc && neighbours.some((next) => canAttack(state, nation, next)));
  const need = (id: string) => {
    const region = REGION[id]!;
    const pull = Math.max(0, ...region.neighbours.filter((next) => worth.has(next)).map((next) => worth.get(next)!));
    const home = region.owner === nation ? w.home : 1;
    return threat(id) * w.defend * home * (0.5 + VALUE[id]! / 16) + pull * 10 * w.mass;
  };
  const needs = new Map(front.map(({ id }) => [id, need(id)]));
  for (const army of [...free].sort((a, b) => b.men - a.men)) {
    const reach = reachable(state, nation, army.region);
    const gain = (id: string) => {
      const men = present(id) - (plan.get(army.id) === id ? army.men : 0);
      return needs.get(id)! / (men + army.men * 0.5 + 40) - (reach.get(id) ?? 0) * 0.04;
    };
    const stay = needs.has(army.region) ? gain(army.region) * 1.25 + 0.1 : 0;
    const [best] = [...needs.keys()].filter((id) => reach.has(id)).sort((a, b) => gain(b) - gain(a));
    if (best && best !== army.region && gain(best) > stay) {
      plan.set(army.id, best);
      orders.armies[army.id] = { kind: 'move', to: best };
      continue;
    }
    const danger = threat(army.region);
    const habits = Object.values(state.memory[nation].habits).reduce((sum, seenBefore) => sum + (seenBefore.barrage ?? 0) + (seenBefore.assault ?? 0) * 0.5, 0);
    const stance = habits > w.depth ? 'depth' : 'line';
    const quietEnough = danger < present(army.region) * (0.8 + w.prepare);
    orders.armies[army.id] =
      quietEnough && army.preparation < 2 && w.prepare > 0.15 ? { kind: 'prepare' } : { kind: state.regions[army.region]!.trench < trenchLimit(state.turn, army.region) ? 'fortify' : 'hold', stance };
  }
  return orders;
}

const nationAt = (state: Campaign, region: string) => state.regions[region]!.controller;

export const everyone = (state: Campaign, weights?: Partial<Record<NationId, Weights>>) =>
  Object.fromEntries(
    NATIONS.filter((nation) => nation !== state.player).map((nation) => [nation, computerOrders(state, nation, characterOf(state.seed, nation, weights?.[nation]))]),
  ) as Partial<Record<NationId, NationOrders>>;
