import balance from '../data/balance.json';
import { everyone, type Weights } from './ai';
import { intervene, shellsNeeded, startBattle, type Battle, type Intervention } from './combat';
import { garrisonOf } from './intel';
import { fade, habitOf, observe } from './memory';
import { clamp, roll } from './rng';
import { aimsOf } from './score';
import { nationData } from './setup';
import type { Focus, Army, ArmyOrder, Bloc, Campaign, NationId, NationOrders, PendingBattle } from './types';
import { blocOf, canAttack, monthOf, NATIONS, other, reachable, REGION, REGIONS, supplyMap, trenchLimit, VALUE } from './world';

export interface TurnInput {
  /** The player's orders: the computer decides for all the others. */
  player?: NationOrders;
  /** Orders for everyone; nations left out do nothing. For tests and tools. */
  all?: Partial<Record<NationId, NationOrders>>;
  weights?: Partial<Record<NationId, Weights>>;
}

type Run = Generator<PendingBattle, Campaign, Intervention>;
type AttackOrder = Extract<ArmyOrder, { kind: 'attack' }>;
interface Attack { army: Army; order: AttackOrder }

const land = balance.land;
const money = balance.economy;
const IDLE: ArmyOrder = { kind: 'hold', stance: 'line' };
const total = (armies: Army[]) => armies.reduce((sum, army) => sum + army.men, 0);
const average = (armies: Army[], pick: (army: Army) => number) =>
  armies.reduce((sum, army) => sum + pick(army) * army.men, 0) / Math.max(total(armies), 1e-6);
const largest = (armies: Army[]) => armies.reduce((best, army) => (army.men > best.men ? army : best));

function joinWar(state: Campaign, nation: NationId, side: Bloc) {
  state.nations[nation].bloc = side;
  state.news.push({ kind: 'war', nation, side });
}

function checkOrder(state: Campaign, nation: NationId, id: string, order: ArmyOrder) {
  const army = state.armies.find((one) => one.id === id);
  if (!army || army.nation !== nation) throw new Error(`${nation} does not command ${id}`);
  if ((order.kind === 'attack' || order.kind === 'feint') && !(REGION[army.region]!.neighbours.includes(order.to) && canAttack(state, nation, order.to)))
    throw new Error(`${id} cannot reach ${order.to}`);
}

/** How the computer handles its own attack between two phases. */
export function computerMove(battle: Battle): Intervention {
  const pace = (battle.progress - (battle.setup.ground ?? 0)) / battle.phase;
  if (pace < 9) return 'stop';
  if (!battle.reserveUsed && battle.phase === 2) return 'commit';
  const missing = 100 - battle.progress;
  return battle.phase === 2 && missing > pace && missing < pace * 1.3 ? 'press' : 'steady';
}

/**
 * Plays one month. It pauses with `yield` at every choice the player has in their own attacks;
 * the caller answers with `next(choice)`. The given state is never changed.
 */
export function* playTurn(start: Campaign, input: TurnInput): Run {
  if (start.over) throw new Error('The campaign is over');
  const state = structuredClone(start);
  state.news = [];
  const orders: Partial<Record<NationId, NationOrders>> = input.all ?? {
    ...everyone(state, input.weights),
    ...(state.player && input.player ? { [state.player]: input.player } : {}),
  };

  // 1. Declarations: they decide who may march through whom.
  for (const nation of NATIONS) {
    const order = orders[nation];
    if (!order) continue;
    if (order.offer !== undefined && state.nations[nation].bloc !== 'neutral') {
      const side = state.nations[nation].bloc as Bloc;
      state.offers[side] = clamp(Math.max(state.offers[side], order.offer), 0, 3);
    }
    if (order.entry?.when === 'now' && state.nations[nation].bloc === 'neutral') joinWar(state, nation, order.entry.side);
    if (order.blockade !== undefined) state.nations[nation].blockade = order.blockade;
  }
  const orderOf = (army: Army): ArmyOrder => orders[army.nation]?.armies[army.id] ?? IDLE;
  for (const nation of NATIONS)
    for (const [id, order] of Object.entries(orders[nation]?.armies ?? {}))
      checkOrder(state, nation, id, order);

  const attacks = new Map<string, Attack[]>();
  for (const army of state.armies) {
    const order = orderOf(army);
    if (order.kind === 'attack') attacks.set(order.to, [...(attacks.get(order.to) ?? []), { army, order }]);
  }
  for (const [target, group] of attacks) {
    const owner = state.regions[target]!.controller;
    if (state.nations[owner].bloc !== 'neutral') continue;
    joinWar(state, owner, other(state.nations[group[0]!.army.nation].bloc as Bloc));
    for (const nation of NATIONS) {
      const entry = orders[nation]?.entry;
      if (entry?.when === 'belgium' && state.nations[nation].bloc === 'neutral') joinWar(state, nation, entry.side);
    }
  }

  // 2. Marches and trains.
  const moved = new Set<string>();
  const destinations = state.armies.flatMap((army) => {
    const order = orderOf(army);
    if (order.kind !== 'move') return [];
    // Checked here because a declaration of war opens new roads.
    if (!reachable(state, army.nation, army.region).has(order.to)) throw new Error(`${army.id} cannot reach ${order.to}`);
    return [{ army, to: order.to }];
  });
  for (const { army, to } of destinations) {
    if (army.region === to) continue;
    army.region = to;
    army.preparation = 0;
    moved.add(army.id);
  }
  for (const army of state.armies) {
    const order = orderOf(army);
    if (order.kind === 'hold' || order.kind === 'fortify') army.stance = order.stance;
    if (order.kind === 'feint') observe(state, army.nation, order.to, balance.memory.feint);
  }

  // 3. Battles, best prepared first.
  const month = monthOf(state.turn);
  const supply = { entente: supplyMap(state, 'entente'), central: supplyMap(state, 'central') };
  const supplyFor = (army: Army) => supply[state.nations[army.nation].bloc as Bloc].get(army.region) ?? land.supplyWorst;
  /** Share of the shells asked for that each nation can really fire. */
  const fill = new Map<NationId, number>();
  for (const nation of NATIONS) {
    const asked = [...attacks.values()].flat().filter(({ army }) => army.nation === nation).reduce((sum, { army, order }) => sum + shellsNeeded(army.men, order.doctrine), 0);
    fill.set(nation, asked > 0 ? Math.min(1, (state.nations[nation].shells * 0.7) / asked) : 1);
  }
  const queue = [...attacks].sort(([a, first], [b, second]) => {
    const drive = (id: string, group: Attack[]) => average(group.map(({ army }) => army), (army) => army.preparation) + roll(state.seed, `start:${state.turn}:${id}`);
    return drive(b, second) - drive(a, first);
  });
  const struck = new Set<string>();
  const fought = new Set<string>();

  for (const [target, group] of queue) {
    const region = state.regions[target]!;
    const bloc = state.nations[group[0]!.army.nation].bloc as Bloc;
    // Someone may have lost the starting line, or the target may already be taken.
    const able = group.filter(({ army }) => state.armies.includes(army) && REGION[target]!.neighbours.includes(army.region));
    if (able.length === 0 || blocOf(state, target) === bloc) continue;
    const force = able.map(({ army }) => army);
    const lead = able.reduce((best, one) => (one.army.men > best.army.men ? one : best));
    const defenders = state.armies.filter((army) => army.region === target && state.nations[army.nation].bloc !== bloc);
    const garrison = garrisonOf(state, target);
    // Neighbours who are not attacking send help by rail.
    const helpers = state.armies.filter(
      (army) => REGION[target]!.neighbours.includes(army.region) && blocOf(state, target) === state.nations[army.nation].bloc && orderOf(army).kind !== 'attack',
    );
    // Armies busy attacking elsewhere are caught off balance.
    const weight = (army: Army) => (army.region !== target ? balance.combat.support : orderOf(army).kind === 'attack' ? 0.6 : 1);
    const defending = [...defenders, ...helpers].reduce((sum, army) => sum + army.men * weight(army), 0);
    const holder = defenders.length ? largest(defenders).nation : region.controller;
    const asked = able.reduce((sum, { army, order }) => sum + shellsNeeded(army.men, order.doctrine) * fill.get(army.nation)!, 0);
    const holderShells = Math.min(state.nations[holder].shells, shellsNeeded(defending + garrison, 'assault'));

    let battle = startBattle({
      seed: state.seed,
      key: `${state.turn}:${target}`,
      terrain: REGION[target]!.terrain,
      month,
      fort: region.fort,
      trench: Math.round(region.trench),
      ground: region.ground,
      attacker: {
        men: total(force),
        cohesion: average(force, (army) => army.cohesion),
        quality: average(force, (army) => army.quality),
        supply: average(force, supplyFor),
        shells: asked,
        doctrine: lead.order.doctrine,
        preparation: average(force, (army) => army.preparation),
        intensity: lead.order.intensity,
        reserve: clamp(lead.order.reserve, 0, 0.3),
        habit: habitOf(state, holder, lead.army.nation, lead.order.doctrine),
      },
      defender: {
        men: defending + garrison,
        cohesion: defenders.length ? average(defenders, (army) => army.cohesion) : 0.9,
        quality: defenders.length ? average(defenders, (army) => army.quality) : nationData(holder).quality * 0.9,
        supply: defenders.length ? average(defenders, supplyFor) : 1,
        shells: holderShells,
        doctrine: defenders.length ? largest(defenders).stance : 'line',
      },
    });
    const ownBattle = lead.army.nation === state.player;
    while (!battle.over)
      battle = intervene(battle, ownBattle ? yield { region: target, attacker: lead.army.nation, defender: holder, battle } : computerMove(battle));

    observe(state, lead.army.nation, target, 1, lead.order.doctrine);
    for (const { army, order } of able) {
      const nation = state.nations[army.nation];
      nation.shells = Math.max(0, nation.shells - (shellsNeeded(army.men, order.doctrine) * fill.get(army.nation)! * battle.phase) / 3);
      struck.add(army.id);
    }
    state.nations[holder].shells = Math.max(0, state.nations[holder].shells - holderShells * 0.6);

    const taken = battle.outcome === 'taken';
    const pay = (armies: Army[], losses: number, share: number, weigh = (_: Army) => 1) => {
      for (const army of armies) {
        const part = Math.min(army.men * 0.9, (losses * army.men * weigh(army)) / Math.max(share, 1e-6));
        army.cohesion = clamp(army.cohesion - (part / army.men) * land.cohesionPerLossShare, 0.2, 1);
        army.men -= part;
        const nation = state.nations[army.nation];
        nation.losses += part;
        nation.morale -= (part / nationData(army.nation).recruits) * balance.morale.perLossShare * 0.1;
      }
    };
    pay(force, battle.attackerLosses, total(force));
    pay([...defenders, ...helpers], battle.defenderLosses, defending + garrison, weight);
    if (battle.outcome === 'repulsed') for (const army of force) army.cohesion = clamp(army.cohesion - land.cohesionRepulsed, 0.2, 1);
    for (const army of force) army.preparation = 0;
    region.scars = clamp(region.scars + land.devastation * (battle.phase / 3), 0, 1);
    if (battle.outcome === 'limited') region.trench = Math.max(0, region.trench - 1);
    region.ground = taken ? 0 : Math.min(land.groundMax, battle.progress * land.groundKept);
    fought.add(target);
    state.news.push({
      kind: 'battle', region: target, attacker: lead.army.nation, defender: holder, outcome: battle.outcome!,
      attackerLosses: battle.attackerLosses, defenderLosses: battle.defenderLosses, causes: battle.causes,
      ...(state.player && [lead.army.nation, holder].includes(state.player) ? { replay: battle } : {}),
    });
    state.nations[taken ? lead.army.nation : holder].morale += balance.morale.victory;
    if (taken) occupy(state, target, lead.army.nation, force, defenders);
  }

  // 4. Those who did not fight dig, prepare and rest.
  for (const army of state.armies) {
    const order = orderOf(army);
    const region = state.regions[army.region]!;
    if (order.kind === 'prepare' && !moved.has(army.id)) army.preparation = Math.min(2, army.preparation + 1);
    const dig = order.kind === 'fortify' ? land.trenchFortify : order.kind === 'attack' || moved.has(army.id) ? 0 : land.trenchHold;
    // Several armies dig together, not one after the other.
    const goal = Math.min(trenchLimit(state.turn, army.region), (start.regions[army.region]!.controller === region.controller ? start.regions[army.region]!.trench : 0) + dig);
    region.trench = Math.max(region.trench, goal);
    if (!struck.has(army.id)) army.cohesion = Math.min(1, army.cohesion + land.cohesionRecovery);
  }

  for (const [id, region] of Object.entries(state.regions)) if (!fought.has(id)) region.ground = Math.max(0, region.ground - land.groundLost);

  // At home nobody understands a war without offensives while there is still something to win.
  for (const nation of NATIONS) {
    const own = state.nations[nation];
    const satisfied = aimsOf(nation).every((id) => blocOf(state, id) === own.bloc);
    if (own.bloc !== 'neutral' && !satisfied && !state.news.some((item) => item.kind === 'battle' && item.attacker === nation))
      own.morale -= balance.morale.idleMonth;
  }

  endMonth(state, orders);
  return state;
}

function occupy(state: Campaign, target: string, by: NationId, force: Army[], defenders: Army[]) {
  const region = state.regions[target]!;
  const { owner, capital } = REGION[target]!;
  const loser = region.controller;
  const winners = state.nations[by].bloc;
  region.controller = state.nations[owner].bloc === winners && !state.nations[owner].fallen ? owner : by;
  region.trench = 0;
  region.fort = Math.max(0, region.fort - 2);
  state.nations[loser].morale -= VALUE[target]! * balance.morale.perRegionValue;
  if (capital && owner === loser) {
    state.nations[loser].morale -= balance.morale.capitalLost;
    state.news.push({ kind: 'capital', nation: loser });
  }
  const refuge = REGION[target]!.neighbours
    .filter((id) => blocOf(state, id) === state.nations[loser].bloc)
    .sort((a, b) => total(state.armies.filter((army) => army.region === b)) - total(state.armies.filter((army) => army.region === a)))[0];
  for (const army of defenders) {
    if (refuge) {
      const lost = army.men * land.retreatLoss;
      army.men -= lost;
      state.nations[army.nation].losses += lost;
      army.region = refuge;
      army.preparation = 0;
    } else {
      state.nations[army.nation].losses += army.men * land.encircledLoss;
      state.nations[army.nation].men += army.men * (1 - land.encircledLoss);
      state.armies.splice(state.armies.indexOf(army), 1);
      state.news.push({ kind: 'encircled', nation: army.nation, region: target });
    }
  }
  for (const army of force) army.region = target;
}

/** Men, in thousands, that join at the end of the month: fewer when home regions are lost. */
export function recruitsOf(state: Campaign, id: NationId, focus: Focus): number {
  const home = REGIONS.filter((region) => region.owner === id);
  const people = (list: typeof home) => list.reduce((sum, region) => sum + region.population, 0);
  const held = people(home.filter((region) => state.regions[region.id]!.controller === id));
  return nationData(id).recruits * balance.economy.focus[focus].men * (0.3 + 0.7 * (held / people(home)));
}

function endMonth(state: Campaign, orders: Partial<Record<NationId, NationOrders>>) {
  const supply = { entente: supplyMap(state, 'entente'), central: supplyMap(state, 'central') };
  for (const id of NATIONS) {
    const nation = state.nations[id];
    if (nation.fallen) continue;
    const order = orders[id];
    const focus = money.focus[order?.focus ?? 'balanced'];
    const data = nationData(id);
    let industry = 0;
    let people = 0;
    for (const region of REGIONS) {
      if (state.regions[region.id]!.controller !== id) continue;
      // Conquered factories and people work badly for the new master.
      const share = (region.owner === id ? 1 : 0.4) * (1 - state.regions[region.id]!.scars * 0.5);
      industry += region.industry * share;
      if (region.owner === id) people += region.population;
    }
    const armies = state.armies.filter((army) => army.nation === id);
    nation.shells += industry * data.output * money.shellsPerIndustry * focus.shells;
    nation.gold += (industry * data.output * money.goldPerIndustry + people * money.goldPerMillion) * focus.gold - total(armies) * money.goldPerThousandMen * (nation.bloc === 'neutral' ? 0.6 : 1);
    nation.men += recruitsOf(state, id, order?.focus ?? 'balanced');

    if (order?.raise && state.regions[data.capital]!.controller === id && nation.men >= money.raise.men && nation.gold >= money.raise.gold && nation.shells >= money.raise.shells) {
      nation.men -= money.raise.men;
      nation.gold -= money.raise.gold;
      nation.shells -= money.raise.shells;
      const number = Math.max(0, ...armies.map((army) => army.number)) + 1;
      const fresh: Army = { id: `${id}-${number}`, nation: id, number, region: data.capital, men: money.raise.men, cohesion: 0.8, quality: data.quality * 0.92, preparation: 0, stance: 'line' };
      while (state.armies.some((army) => army.id === fresh.id)) fresh.id = `${id}-${++fresh.number}`;
      state.armies.push(fresh);
    }
    // Replacements go to the emptiest armies that trains can still reach.
    for (const army of armies.sort((a, b) => a.men - b.men)) {
      const line = nation.bloc === 'neutral' ? 1 : (supply[nation.bloc].get(army.region) ?? 0);
      const sent = clamp(Math.min(money.armyFull - army.men, 70 * line), 0, nation.men);
      if (sent <= 0) continue;
      const before = army.men;
      army.men += sent;
      army.quality = (army.quality * before + data.quality * 0.95 * sent) / army.men;
      nation.men -= sent;
    }
    nation.morale += balance.morale.recovery * (nation.morale < data.morale ? 1 : 0);
    if (nation.gold < 0) {
      nation.gold = 0;
      nation.morale -= balance.morale.debt;
    }
    if (nation.bloc === 'central' && Object.values(state.nations).some((one) => one.blockade && one.bloc === 'entente' && !one.fallen))
      nation.morale -= balance.morale.blockadePerTurn;
    nation.morale = clamp(nation.morale, 0, 100);
    if (nation.morale < balance.morale.collapseAt) {
      nation.fallen = true;
      state.armies = state.armies.filter((army) => army.nation !== id);
      state.news.push({ kind: 'collapse', nation: id });
    }
  }
  fade(state);
  state.turn++;
  state.over = state.turn >= balance.campaign.turns || (state.player !== null && state.nations[state.player].fallen);
}

/** Plays a whole month without stopping, handling the player's battles like the computer would. */
export function finishTurn(state: Campaign, input: TurnInput): Campaign {
  const run = playTurn(state, input);
  let step = run.next();
  while (!step.done) step = run.next(computerMove(step.value.battle));
  return step.value;
}

/** Continues a month saved half way: the same orders and the choices already made give the same battle. */
export function resumeTurn(state: Campaign, input: TurnInput, moves: Intervention[]) {
  const run = playTurn(state, input);
  let step = run.next();
  for (const move of moves) step = run.next(move);
  return { run, step };
}
