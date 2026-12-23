import type { Cause } from '../../engine/combat';
import type { Campaign, NationId, News } from '../../engine/types';
import { monthOf, REGION } from '../../engine/world';
import balance from '../../data/balance.json';
import { text, type TextKey } from '../text';

/** Tints of the period map, shared with the borders. */
export const COLOR: Record<NationId, string> = {
  germany: '#5b6b78', austria: '#c9a23c', france: '#4f78b8', uk: '#b8566a',
  russia: '#7d9a6a', serbia: '#8d5a8f', italy: '#5f8f5a', belgium: '#c07a3a',
};

export const key = (value: string) => value as TextKey;
export const nation = (id: NationId) => text(key(`nation_${id}`));
export const region = (id: string) => REGION[id]!.name;
export const round = (value: number) => Math.round(value);

export function date(turn: number): string {
  const { firstMonth, firstYear } = balance.campaign;
  return `${text(key(`month_${monthOf(turn)}`))} ${firstYear + Math.floor((firstMonth + turn) / 12)}`;
}

export function news(item: News): string {
  switch (item.kind) {
    case 'battle':
      return text('news_battle', { region: region(item.region), attacker: nation(item.attacker), defender: nation(item.defender), outcome: text(key(`outcome_${item.outcome}`)) });
    case 'war':
      return text('news_war', { nation: nation(item.nation), side: text(key(`side_${item.side}`)) });
    case 'encircled':
      return text('news_encircled', { nation: nation(item.nation), region: region(item.region) });
    default:
      return text(key(`news_${item.kind}`), { nation: nation(item.nation) });
  }
}

export const cause = ({ id, value }: Cause) =>
  `${text(key(`cause_${id}`))} (${text(value >= 1 ? 'cause_for' : 'cause_against')})`;

export const armiesOf = (state: Campaign, id: NationId) => state.armies.filter((army) => army.nation === id);
