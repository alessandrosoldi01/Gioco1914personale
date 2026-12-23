/** Where things are on the battlefield, and how the numbers of the rules become men on it. */
import type { Moment } from '../engine/combat';
import { mix } from './random';

/** The attack runs towards negative z. */
export const START = 23;
export const LINES = [4, -13, -30] as const;
export const REAR = -52;

/** Depth of the front for the ground gained, 0 to 100: each third is one defensive line. */
export function frontAt(progress: number): number {
  const stops = [START, ...LINES];
  const place = (Math.min(100, Math.max(0, progress)) / 100) * 3;
  const index = Math.min(2, Math.floor(place));
  return mix(stops[index]!, stops[index + 1]!, place - index);
}

/** Trenches turn every few metres, so that one shell cannot sweep a whole stretch. */
export function bend(x: number): number {
  const wave = Math.abs((((x / 11) % 1) + 1) % 1 - 0.5) * 4 - 1;
  return Math.min(1, Math.max(-1, wave * 2.2)) * 1.1;
}

/** Men in the scene fall more often than in the whole army: these are the first lines. */
const FIRST_LINE = 2.4;

/** Figures that fall in a phase, given the men each side brought and the figures drawn. */
export function fallen(before: Moment, after: Moment, men: { attacker: number; defender: number }, figures: { attacker: number; defender: number }) {
  const share = (lost: number, total: number, drawn: number) => Math.round(Math.min(0.3, (lost / Math.max(total, 1)) * FIRST_LINE) * drawn);
  return {
    attacker: share(after.attackerLosses - before.attackerLosses, men.attacker, figures.attacker),
    defender: share(after.defenderLosses - before.defenderLosses, men.defender, figures.defender),
  };
}

/** Figures on the field for an army: a corps is a handful, half a million men fill the trenches. */
export const figuresFor = (thousands: number, most: number) => Math.round(Math.min(most, Math.max(most * 0.4, (thousands / 350) * most)));
