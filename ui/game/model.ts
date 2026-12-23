/** What the screens need to know, without any screen: orders, targets, news, urgencies. */
import balance from '../../data/balance.json';
import type { ArmyOrder, Bloc, Campaign, NationId, NationOrders, News } from '../../engine/types';
import { blocOf, canAttack, reachable, REGION, VALUE } from '../../engine/world';

export const emptyOrders = (): NationOrders => ({ armies: {}, focus: 'balanced' });

export function setOrder(orders: NationOrders, army: string, order: ArmyOrder | null): NationOrders {
  const armies = { ...orders.armies };
  if (order) armies[army] = order;
  else delete armies[army];
  return { ...orders, armies };
}

/** Choosing or leaving a side changes where armies may go, so their orders start over. */
export function setEntry(orders: NationOrders, side: Bloc | null): NationOrders {
  const { entry: _, ...rest } = orders;
  return { ...rest, armies: {}, ...(side ? { entry: { side, when: 'now' as const } } : {}) };
}

/** The campaign as it will stand once this month's declarations are made. */
function declared(state: Campaign, nation: NationId, orders: NationOrders): Campaign {
  if (orders.entry?.when !== 'now' || state.nations[nation].bloc !== 'neutral') return state;
  return { ...state, nations: { ...state.nations, [nation]: { ...state.nations[nation], bloc: orders.entry.side } } };
}

export function targets(state: Campaign, orders: NationOrders, armyId: string): { move: string[]; attack: string[] } {
  const army = state.armies.find((one) => one.id === armyId)!;
  const after = declared(state, army.nation, orders);
  return {
    move: [...reachable(after, army.nation, army.region).keys()].filter((id) => id !== army.region),
    attack: REGION[army.region]!.neighbours.filter((id) => canAttack(after, army.nation, id)),
  };
}

const WEIGHT: Record<News['kind'], number> = { war: 4, collapse: 4, capital: 3, encircled: 2, battle: 1 };

/** At most five items: what involves the player first, then what changes the war. */
export function headlines(news: News[], player: NationId): News[] {
  const mine = (item: News) =>
    item.kind === 'battle' ? item.attacker === player || item.defender === player : item.nation === player;
  const score = (item: News) => (mine(item) ? 10 : 0) + WEIGHT[item.kind];
  return [...news].sort((a, b) => score(b) - score(a)).slice(0, 5);
}

export type Urgency =
  | { id: 'morale' | 'shells' | 'men' | 'gold' }
  | { id: 'threatened' | 'tired'; region: string };

/** What a commander should look at first. */
export function attention(state: Campaign, orders: NationOrders): Urgency[] {
  const player = state.player!;
  const nation = state.nations[player];
  const after = declared(state, player, orders);
  const mine = state.armies.filter((army) => army.nation === player);
  const list: Urgency[] = [];
  if (nation.morale < 35) list.push({ id: 'morale' });
  if (after.nations[player].bloc !== 'neutral') {
    const threatened = Object.entries(state.regions)
      .filter(
        ([id, region]) =>
          region.controller === player &&
          !mine.some((army) => army.region === id) &&
          REGION[id]!.neighbours.some((next) => blocOf(after, next) !== 'neutral' && blocOf(after, next) !== after.nations[player].bloc),
      )
      .sort(([a], [b]) => VALUE[b]! - VALUE[a]!);
    if (threatened[0]) list.push({ id: 'threatened', region: threatened[0][0] });
  }
  if (nation.shells < mine.reduce((sum, army) => sum + army.men, 0) * 0.05) list.push({ id: 'shells' });
  const tired = mine.filter((army) => army.cohesion < 0.5).sort((a, b) => a.cohesion - b.cohesion)[0];
  if (tired) list.push({ id: 'tired', region: tired.region });
  if (nation.gold < 20) list.push({ id: 'gold' });
  // Replacements empty the reserves every month: it matters once the armies are thin too.
  const strength = mine.reduce((sum, army) => sum + army.men, 0) / Math.max(mine.length, 1);
  if (nation.men < 20 && strength < balance.economy.armyFull * 0.4) list.push({ id: 'men' });
  return list;
}
