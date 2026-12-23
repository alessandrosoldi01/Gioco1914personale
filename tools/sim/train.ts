/**
 * Trains the computer commanders by self-play: each round every nation tries variations of its
 * character on the same campaigns and keeps the one that does clearly better.
 * Usage: npm run train -- [rounds] [campaigns per trial]. Writes data/ai-weights.json.
 */
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import type { Weights } from '../../engine/ai';
import { score } from '../../engine/score';
import type { NationId } from '../../engine/types';
import { NATIONS } from '../../engine/world';
import { playCampaign } from './play';

const FILE = fileURLToPath(new URL('../../data/ai-weights.json', import.meta.url));
const SELF = fileURLToPath(import.meta.url);
const TRIALS = 9;
/** Limits that keep every commander sane and beatable. */
const LIMITS: Record<keyof Weights, [number, number]> = {
  odds: [0.95, 1.7], loss: [0, 1.5], exposure: [0, 1.5], neutral: [0, 15], memory: [0.35, 1], defend: [0.3, 2.5], home: [0.8, 3],
  mass: [0.1, 2.5], prepare: [0, 1.2], depth: [0.3, 3], reserve: [0, 0.3], intensity: [0, 1], shells: [0, 1.2], entry: [1.7, 3.2], beyond: [0.4, 0.85],
};
type All = Record<string, Weights>;
const load = () => JSON.parse(readFileSync(FILE, 'utf8')) as All;

function vary(weights: Weights, size: number): Weights {
  const next = { ...weights };
  for (const [key, [low, high]] of Object.entries(LIMITS) as [keyof Weights, [number, number]][]) {
    if (Math.random() < 0.55) continue;
    const step = (Math.random() + Math.random() + Math.random() - 1.5) * size * (high - low);
    next[key] = Math.round(Math.min(high, Math.max(low, next[key] + step)) * 1000) / 1000;
  }
  return next;
}

function trial(nation: NationId, round: number, campaigns: number) {
  const all = load();
  const at = (id: string) => all[id] ?? all.default!;
  const results = (own: Weights) =>
    Array.from({ length: campaigns }, (_, i) => {
      // Every third campaign is against untrained opponents, so nobody only learns one rival.
      const weights = Object.fromEntries(NATIONS.map((id) => [id, i % 3 === 0 ? all.default! : at(id)]));
      return score(playCampaign(round * 10_000 + i, { ...weights, [nation]: own }).final, nation).points;
    });
  const base = results(at(nation));
  let best = { weights: at(nation), gain: 0 };
  for (let i = 0; i < TRIALS; i++) {
    const weights = vary(at(nation), i < 5 ? 0.25 : 0.6);
    const gains = results(weights).map((value, k) => value - base[k]!);
    const mean = gains.reduce((sum, value) => sum + value, 0) / campaigns;
    const spread = Math.sqrt(gains.reduce((sum, value) => sum + (value - mean) ** 2, 0) / campaigns);
    if (mean > spread / Math.sqrt(campaigns) && mean > best.gain) best = { weights, gain: mean };
  }
  console.log(JSON.stringify(best));
}

async function main(rounds: number, campaigns: number) {
  const run = promisify(execFile);
  for (let round = 1; round <= rounds; round++) {
    const waiting = [...NATIONS];
    const found: All = {};
    const report: string[] = [];
    await Promise.all(
      Array.from({ length: 4 }, async () => {
        for (let nation = waiting.shift(); nation; nation = waiting.shift()) {
          const { stdout } = await run('npx', ['tsx', SELF, '--trial', nation, String(Date.now() % 100_000), String(campaigns)]);
          const best = JSON.parse(stdout) as { weights: Weights; gain: number };
          found[nation] = best.weights;
          report.push(`${nation} +${best.gain.toFixed(1)}`);
        }
      }),
    );
    const all = { ...load(), ...found };
    writeFileSync(FILE, `{\n${Object.entries(all).map(([id, weights]) => `  "${id}": ${JSON.stringify(weights)}`).join(',\n')}\n}\n`);
    console.log(`Round ${round}: ${report.join(', ')}`);
  }
}

const [mode, ...rest] = process.argv.slice(2);
if (mode === '--trial') trial(rest[0] as NationId, Number(rest[1]), Number(rest[2]));
else await main(Number(mode ?? 10), Number(rest[0] ?? 24));
