import type { Intervention } from '../../engine/combat';
import type { PendingBattle } from '../../engine/types';
import { text } from '../text';
import { key, nation, region, round } from './format';

interface Props {
  pending: PendingBattle;
  choose(move: Intervention): void;
  auto(): void;
}

/** A plain card between two phases: the spectacle comes with the next step. */
export function BattleCard({ pending, choose, auto }: Props) {
  const { battle } = pending;
  const moves: Intervention[] = ['steady', 'press', ...(battle.reserveUsed ? [] : ['commit' as const]), 'stop'];
  return (
    <section className="sheet tall">
      <h1>{text('battle_title', { region: region(pending.region) })}</h1>
      <div className="scroll" aria-live="polite">
        <p>{text('battle_against', { attacker: nation(pending.attacker), defender: nation(pending.defender) })}</p>
        <p>{text('battle_phase', { phase: battle.phase })}</p>
        <p>{text('battle_ground', { progress: round(battle.progress) })}</p>
        <progress max={100} value={battle.progress} />
        <p>{text('battle_losses', { own: round(battle.attackerLosses), enemy: round(battle.defenderLosses) })}</p>
      </div>
      <div className="choices two">
        {moves.map((move) => (
          <button key={move} className="choice" onClick={() => choose(move)}>
            {text(key(`move_${move}`))}
          </button>
        ))}
      </div>
      <button className="link wide" onClick={auto}>
        {text('auto')}
      </button>
    </section>
  );
}
