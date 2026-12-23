import scenario from '../data/scenario-1914.json';
import type { AttackDoctrine } from './combat';
import type { Army, Campaign, Memory, Nation, NationId } from './types';
import { NATIONS, REGIONS } from './world';

export const nationData = (nation: NationId) => scenario.nations[nation];

export interface CampaignOptions {
  seed: number;
  /** Null lets the computer play everyone. */
  player: NationId | null;
  /** How the player used to attack in earlier campaigns, if they want opponents to know. */
  habits?: Partial<Record<AttackDoctrine, number>>;
}

export function newCampaign({ seed, player, habits }: CampaignOptions): Campaign {
  const each = <T>(make: (nation: NationId) => T) =>
    Object.fromEntries(NATIONS.map((nation) => [nation, make(nation)])) as Record<NationId, T>;
  return {
    version: 1,
    seed,
    player,
    turn: 0,
    over: false,
    nations: each((id): Nation => {
      const { bloc, men, gold, shells, morale } = nationData(id);
      return { bloc: bloc as Nation['bloc'], men, gold, shells, morale, losses: 0, fallen: false, blockade: false };
    }),
    regions: Object.fromEntries(
      REGIONS.map(({ id, owner, fort }) => [id, { controller: owner, fort, trench: 0, ground: 0, scars: 0 }]),
    ),
    armies: scenario.armies.map((army): Army => {
      const nation = army.nation as NationId;
      return { ...army, nation, cohesion: 1, quality: nationData(nation).quality, preparation: army.preparation ?? 0, stance: 'line' };
    }),
    memory: each((id): Memory => ({
      threat: {},
      threatFrom: {},
      habits: player && habits && id !== player ? { [player]: { ...habits } } : {},
    })),
    offers: { entente: 0, central: 0 },
    news: [],
  };
}
