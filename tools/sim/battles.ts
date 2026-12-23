/** Fights thousands of single battles to find tactics that always or never pay. Usage: npm run sim:battles */
import { battleOdds, forecast, intervene, startBattle, type AttackDoctrine, type BattleSetup, type Outcome, type Terrain } from '../../engine/combat';
import { roll } from '../../engine/rng';

const COUNT = 20_000;
const DOCTRINES: AttackDoctrine[] = ['assault', 'barrage', 'mountain'];
const TERRAINS: Terrain[] = ['plain', 'hills', 'mountain'];
const RANK: Record<Outcome, number> = { repulsed: 0, stalled: 1, limited: 2, taken: 3 };

const best = new Map<string, number>();
const outcomes = new Map<string, number>();
let inside = 0;
let attackerLosses = 0;
let defenderLosses = 0;
for (let i = 0; i < COUNT; i++) {
  const r = (key: string) => roll(i, key);
  const terrain = TERRAINS[i % 3]!;
  const setup: BattleSetup = {
    seed: i, key: 'sim', terrain, month: Math.floor(r('month') * 12), fort: Math.floor(r('fort') * 3), trench: Math.floor(r('trench') * 4),
    attacker: { men: 150 + r('a') * 450, cohesion: 0.6 + r('ac') * 0.4, quality: 1, supply: 0.7 + r('as') * 0.3, shells: 10 + r('sh') * 110, doctrine: DOCTRINES[Math.floor(r('d') * 3)]!, preparation: Math.floor(r('p') * 3), intensity: 2, reserve: 0.15, habit: r('h') * 3 },
    defender: { men: 60 + r('b') * 300, cohesion: 0.6 + r('bc') * 0.4, quality: 1, supply: 1, shells: 60, doctrine: r('s') > 0.5 ? 'line' : 'depth' },
  };
  const winner = DOCTRINES.map((doctrine) => ({ doctrine, odds: battleOdds({ ...setup, attacker: { ...setup.attacker, doctrine } }) })).sort((a, b) => b.odds - a.odds)[0]!;
  best.set(`${terrain} ${winner.doctrine}`, (best.get(`${terrain} ${winner.doctrine}`) ?? 0) + 1);
  let battle = startBattle(setup);
  while (!battle.over) battle = intervene(battle, battle.reserveUsed ? 'steady' : 'commit');
  const band = forecast(setup, setup.defender.men, setup.defender.men);
  if (RANK[battle.outcome!] >= RANK[band.worst] && RANK[battle.outcome!] <= RANK[band.best]) inside++;
  outcomes.set(battle.outcome!, (outcomes.get(battle.outcome!) ?? 0) + 1);
  attackerLosses += battle.attackerLosses / setup.attacker.men / COUNT;
  defenderLosses += battle.defenderLosses / setup.defender.men / COUNT;
}
const show = (map: Map<string, number>, whole: number) => [...map].sort().map(([key, value]) => `${key} ${((100 * value) / whole).toFixed(0)}%`).join(', ');
console.log(`${COUNT} battles. Outcomes: ${show(outcomes, COUNT)}`);
console.log(`Best doctrine by ground: ${show(best, COUNT / 3)}`);
console.log(`Average losses: attacker ${(100 * attackerLosses).toFixed(1)}%, defender ${(100 * defenderLosses).toFixed(1)}%`);
console.log(`Result inside the forecast shown to the player: ${((100 * inside) / COUNT).toFixed(1)}%`);
