import balance from '../data/balance.json';
import type { AttackDoctrine } from './combat';
import type { Campaign, NationId } from './types';
import { NATIONS } from './world';

const { decay } = balance.memory;

/** Everyone on the other side sees where a blow falls and, if it was a real one, how it was made. */
export function observe(state: Campaign, by: NationId, region: string, weight: number, doctrine?: AttackDoctrine) {
  for (const nation of NATIONS) {
    if (nation === by || state.nations[nation].bloc === state.nations[by].bloc) continue;
    const memory = state.memory[nation];
    memory.threat[region] = (memory.threat[region] ?? 0) + weight;
    memory.threatFrom[region] = by;
    if (doctrine) {
      const habits = (memory.habits[by] ??= {});
      habits[doctrine] = (habits[doctrine] ?? 0) + 1;
    }
  }
}

/** Old observations fade, so changing style pays off after a few months. */
export function fade(state: Campaign) {
  for (const memory of Object.values(state.memory)) {
    for (const [region, value] of Object.entries(memory.threat)) {
      if (value * decay < 0.1) {
        delete memory.threat[region];
        delete memory.threatFrom[region];
      } else memory.threat[region] = value * decay;
    }
    for (const habits of Object.values(memory.habits))
      for (const doctrine of Object.keys(habits) as AttackDoctrine[]) habits[doctrine]! *= decay;
  }
}

/** How used a nation is to an enemy's way of attacking. */
export const habitOf = (state: Campaign, observer: NationId, enemy: NationId, doctrine: AttackDoctrine) =>
  state.memory[observer].habits[enemy]?.[doctrine] ?? 0;

export type Adaptation =
  | { id: 'expects-attack'; region: string; from: NationId }
  | { id: 'knows-doctrine'; doctrine: AttackDoctrine; from: NationId };

/** The one thing a nation has learnt that changes its behaviour most, ready to be put in a sentence. */
export function explainAdaptation(state: Campaign, nation: NationId): Adaptation | null {
  const memory = state.memory[nation];
  const [place] = Object.entries(memory.threat).sort((a, b) => b[1] - a[1]);
  if (place && place[1] >= 1) return { id: 'expects-attack', region: place[0], from: memory.threatFrom[place[0]]! };
  const [habit] = Object.entries(memory.habits)
    .flatMap(([from, habits]) => Object.entries(habits).map(([doctrine, value]) => ({ from, doctrine, value })))
    .sort((a, b) => b.value - a.value);
  if (habit && habit.value >= 1)
    return { id: 'knows-doctrine', doctrine: habit.doctrine as AttackDoctrine, from: habit.from as NationId };
  return null;
}
