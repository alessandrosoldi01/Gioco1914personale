import type { Weights } from '../../engine/ai';
import { newCampaign } from '../../engine/setup';
import { finishTurn } from '../../engine/turn';
import type { Campaign, NationId, News } from '../../engine/types';

export interface Played {
  final: Campaign;
  news: { turn: number; item: News }[];
  slowestTurn: number;
}

/** One whole campaign between computers. */
export function playCampaign(seed: number, weights?: Partial<Record<NationId, Weights>>): Played {
  let state = newCampaign({ seed, player: null });
  const news: Played['news'] = [];
  let slowestTurn = 0;
  while (!state.over) {
    const { turn } = state;
    const before = performance.now();
    state = finishTurn(state, { weights });
    slowestTurn = Math.max(slowestTurn, performance.now() - before);
    news.push(...state.news.map((item) => ({ turn, item })));
  }
  return { final: state, news, slowestTurn };
}
