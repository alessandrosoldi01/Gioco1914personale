import type { AttackDoctrine, Battle, Cause, DefenceDoctrine, Intensity, Outcome } from './combat';

export type Bloc = 'entente' | 'central';
export type NationId = 'germany' | 'austria' | 'france' | 'uk' | 'russia' | 'serbia' | 'italy' | 'belgium';
export type Focus = 'balanced' | 'shells' | 'men';

export interface Nation {
  bloc: Bloc | 'neutral';
  /** Thousands of men ready to join the armies. */
  men: number;
  gold: number;
  /** Thousands of tons. */
  shells: number;
  morale: number;
  /** Thousands of men lost since the start. */
  losses: number;
  /** Left the war after a collapse. */
  fallen: boolean;
  blockade: boolean;
}

export interface Army {
  id: string;
  nation: NationId;
  number: number;
  region: string;
  men: number;
  cohesion: number;
  quality: number;
  preparation: number;
  stance: DefenceDoctrine;
}

export interface RegionState {
  controller: NationId;
  fort: number;
  trench: number;
  /** Ground already won by an attack that did not finish the job, 0 to 60. */
  ground: number;
  /** 0 untouched, 1 destroyed. */
  scars: number;
}

/** What a nation has seen the others do. Old observations fade every month. */
export interface Memory {
  threat: Record<string, number>;
  threatFrom: Record<string, NationId>;
  habits: Partial<Record<NationId, Partial<Record<AttackDoctrine, number>>>>;
}

export type ArmyOrder =
  | { kind: 'hold' | 'fortify'; stance: DefenceDoctrine }
  | { kind: 'prepare' }
  | { kind: 'move'; to: string }
  | { kind: 'feint'; to: string }
  | { kind: 'attack'; to: string; doctrine: AttackDoctrine; intensity: Intensity; reserve: number };

export interface NationOrders {
  /** Armies without an order hold their ground. */
  armies: Record<string, ArmyOrder>;
  focus: Focus;
  /** Raise a new army in the capital. */
  raise?: boolean;
  /** What this nation is ready to promise Italy, 0 to 3. */
  offer?: number;
  /** Britain only. */
  blockade?: boolean;
  /** Neutral nations only. */
  entry?: { side: Bloc; when: 'now' | 'belgium' };
}

export type News =
  | { kind: 'battle'; region: string; attacker: NationId; defender: NationId; outcome: Outcome; attackerLosses: number; defenderLosses: number; causes: Cause[]; /** Only for the battles of the player: enough to watch it again. */ replay?: Battle }
  | { kind: 'war'; nation: NationId; side: Bloc }
  | { kind: 'collapse'; nation: NationId }
  | { kind: 'capital'; nation: NationId }
  | { kind: 'encircled'; nation: NationId; region: string };

export interface Campaign {
  version: 1;
  seed: number;
  player: NationId | null;
  turn: number;
  over: boolean;
  nations: Record<NationId, Nation>;
  regions: Record<string, RegionState>;
  armies: Army[];
  memory: Record<NationId, Memory>;
  /** What each bloc has promised Italy so far. */
  offers: Record<Bloc, number>;
  /** What happened in the last month. */
  news: News[];
}

/** A battle of the player waiting for a choice between two phases. */
export interface PendingBattle {
  region: string;
  attacker: NationId;
  defender: NationId;
  battle: Battle;
}
