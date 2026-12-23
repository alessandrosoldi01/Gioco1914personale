import scenario from '../data/scenario-1914.json';
import type { Campaign, NationId } from './types';
import { NATIONS, REGION, REGIONS, VALUE } from './world';

export type Verdict = 'victory' | 'advantage' | 'stalemate' | 'defeat';

export interface Score {
  points: number;
  verdict: Verdict;
  parts: { id: 'conquered' | 'lost' | 'aims' | 'alliance' | 'morale' | 'human-cost' | 'peace'; value: number }[];
}

export const aimsOf = (nation: NationId) => scenario.aims[nation];

/** How the war went for a nation, with the reasons. 50 is where everyone starts. */
export function score(state: Campaign, nation: NationId): Score {
  const own = state.nations[nation];
  const side = (id: NationId) => own.bloc !== 'neutral' && state.nations[id].bloc === own.bloc;
  let conquered = 0;
  let lost = 0;
  let alliance = 0;
  for (const { id, owner } of REGIONS) {
    const { controller } = state.regions[id]!;
    if (controller === owner) continue;
    if (controller === nation) conquered += VALUE[id]!;
    else if (owner === nation) lost += VALUE[id]!;
    else if (side(controller)) alliance += VALUE[id]!;
    else if (side(owner)) alliance -= VALUE[id]!;
  }
  const held = aimsOf(nation).filter((id) => {
    const { controller } = state.regions[id]!;
    return controller === nation || side(controller);
  }).length;
  // Whoever fights to keep something starts half way: saving it is worth as much as winning it.
  const kept = aimsOf(nation).some((id) => side(REGION[id]!.owner)) ? 0.55 : 0;
  const start = scenario.armies.filter((army) => army.nation === nation).reduce((sum, army) => sum + army.men, 0);
  const armedPeace = own.bloc === 'neutral' ? 2 + 3 * Math.max(0, state.offers.central - 1) : 0;
  const parts: Score['parts'] = [
    { id: 'conquered', value: Math.min(30, conquered * 0.6) },
    { id: 'lost', value: -Math.min(45, lost * 0.9) },
    { id: 'aims', value: own.bloc === 'neutral' ? 0 : (held / aimsOf(nation).length - kept) * 20 },
    { id: 'alliance', value: Math.max(-12, Math.min(12, alliance * 0.15)) },
    { id: 'morale', value: (own.morale - scenario.nations[nation].morale) * 0.3 },
    { id: 'human-cost', value: -Math.min(12, (own.losses / start) * 8) },
    { id: 'peace', value: armedPeace },
  ];
  const points = own.fallen ? 0 : Math.max(0, Math.min(100, 50 + parts.reduce((sum, part) => sum + part.value, 0)));
  const [victory, advantage, stalemate] = scenario.bars[nation] as [number, number, number];
  const verdict = points >= victory ? 'victory' : points >= advantage ? 'advantage' : points >= stalemate ? 'stalemate' : 'defeat';
  return { points, verdict, parts: parts.filter((part) => part.value !== 0) };
}

export const allScores = (state: Campaign) => NATIONS.map((nation) => ({ nation, ...score(state, nation) }));
