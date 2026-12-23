/** Plays many campaigns and reports what is out of balance. Usage: npm run sim -- [campaigns] [first seed] */
import { allScores } from '../../engine/score';
import { NATIONS } from '../../engine/world';
import { playCampaign } from './play';

const count = Number(process.argv[2] ?? 200);
const first = Number(process.argv[3] ?? 1);
const tally = (map: Map<string, number>, key: string, by = 1) => map.set(key, (map.get(key) ?? 0) + by);
const percent = (part: number, whole: number) => `${Math.round((100 * part) / Math.max(whole, 1))}%`;

const verdicts = new Map<string, number>();
const all = new Map<string, number[]>();
const points = new Map<string, number>();
const outcomes = new Map<string, number>();
const taken = new Map<string, number>();
const places = new Map<string, number>();
const entries = new Map<string, number>();
const fallen = new Map<string, number>();
const byMonth = new Map<string, number>();
let battles = 0;
let slowest = 0;
let losses = 0;
for (let seed = first; seed < first + count; seed++) {
  const { final, news, slowestTurn } = playCampaign(seed);
  slowest = Math.max(slowest, slowestTurn);
  for (const { nation, verdict, points: value } of allScores(final)) {
    tally(verdicts, `${nation}:${verdict}`);
    tally(points, nation, value / count);
    all.set(nation, [...(all.get(nation) ?? []), value]);
    losses += final.nations[nation].losses / count;
  }
  for (const nation of ['uk', 'italy'] as const) if (final.nations[nation].bloc === 'neutral') tally(entries, `${nation} neutral`);
  for (const [id, region] of Object.entries(final.regions))
    if (['paris', 'verdun', 'lille', 'brabant', 'metz', 'gorizia', 'trentino', 'belgrade', 'galicia', 'prussia', 'poland', 'berlin', 'vienna', 'venice'].includes(id)) tally(taken, `${id}:${region.controller}`);
  for (const { turn, item } of news) {
    if (item.kind === 'battle') {
      battles++;
      tally(outcomes, item.outcome);
      tally(places, item.region);
      tally(byMonth, String(turn).padStart(2, '0'));
    } else if (item.kind === 'war') tally(entries, `${item.nation} ${item.side} ${item.nation === 'belgium' ? '' : `t${turn}`}`);
    else if (item.kind === 'collapse') tally(fallen, item.nation);
  }
}

const list = (map: Map<string, number>, whole: number, top = 99) =>
  [...map].sort((a, b) => b[1] - a[1]).slice(0, top).map(([key, value]) => `${key} ${percent(value, whole)}`).join(', ');
console.log(`${count} campaigns, ${(battles / count).toFixed(1)} battles each, ${Math.round(losses)} thousand lost each, slowest month ${slowest.toFixed(0)} ms`);
for (const nation of NATIONS)
  console.log(
    nation.padEnd(8), points.get(nation)!.toFixed(0).padStart(3),
    ['victory', 'advantage', 'stalemate', 'defeat'].map((verdict) => `${verdict} ${percent(verdicts.get(`${nation}:${verdict}`) ?? 0, count)}`).join('  '),
    // Points that beat 20%, 50% and 80% of the computers: the source of "bars" in the scenario.
    '| 80/50/20:', [0.8, 0.5, 0.2].map((share) => all.get(nation)!.sort((a, b) => a - b)[Math.floor(share * count)]!.toFixed(0)).join('/'),
  );
console.log('Outcomes:', list(outcomes, battles));
console.log('Per month:', [...byMonth].sort().map(([, value]) => (value / count).toFixed(1)).join(' '));
console.log('Entries:', list(entries, count));
console.log('Collapses:', list(fallen, count) || 'none');
console.log('Held at the end:', [...taken].sort().map(([key, value]) => `${key} ${percent(value, count)}`).join(', '));
console.log('Most fought:', list(places, count, 14));
