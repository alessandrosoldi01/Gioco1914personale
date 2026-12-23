import { useEffect, useMemo, useRef, useState } from 'react';
import balance from '../../data/balance.json';
import type { BattleLook, BattleScene } from '../../battle/scene';
import { effectiveDefence, intervene, type Battle, type Intervention, type Moment } from '../../engine/combat';
import type { Campaign, PendingBattle } from '../../engine/types';
import { text } from '../text';
import { cause, key, nation, region, round } from './format';

interface Props {
  pending: PendingBattle;
  state: Campaign;
  /** Missing when a past battle is shown again: then nothing can be decided. */
  choose?(move: Intervention): void;
  /** Leaves the scene and takes the outcome. */
  skip(): void;
}

function lookOf({ region: id, attacker, defender, battle: { setup } }: PendingBattle, state: Campaign): BattleLook {
  return {
    seed: setup.seed + [...setup.key].reduce((sum, letter) => sum * 31 + letter.charCodeAt(0), 7),
    terrain: setup.terrain,
    month: setup.month,
    year: balance.campaign.firstYear + (setup.month < balance.campaign.firstMonth ? 1 : 0),
    trench: setup.trench,
    fort: setup.fort,
    scars: state.regions[id]!.scars,
    attacker,
    defender,
    men: { attacker: setup.attacker.men, defender: setup.defender.men },
    doctrine: setup.attacker.doctrine,
    defence: effectiveDefence(setup.defender),
    intensity: setup.attacker.intensity,
    reserve: setup.attacker.reserve,
    view: attacker === state.player ? 'attacker' : 'defender',
  };
}

const blend = (a: Moment, b: Moment, t: number): Moment => ({
  progress: a.progress + (b.progress - a.progress) * t,
  attackerLosses: a.attackerLosses + (b.attackerLosses - a.attackerLosses) * t,
  defenderLosses: a.defenderLosses + (b.defenderLosses - a.defenderLosses) * t,
  reserveUsed: b.reserveUsed,
});

/**
 * The battle in one continuous take. The rules decide phase by phase; the orders given
 * meanwhile count from the next phase, and nothing ever stops to ask.
 */
export function BattleView({ pending, state, choose, skip }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useRef<BattleScene | null>(null);
  const order = useRef<Intervention>('steady');
  const first = useRef({ pending, choose }).current;
  const [given, setGiven] = useState<Intervention>('steady');
  const [battle, setBattle] = useState<Battle>(pending.battle);
  const [now, setNow] = useState<Moment>(() => first.pending.battle.history.at(choose ? -2 : 0)!);
  const [finished, setFinished] = useState(false);
  const [failed, setFailed] = useState(false);
  const look = useMemo(() => lookOf(first.pending, state), [first, state]);
  // The last choice is handed over only when the player has seen how it ends.
  const last = useRef<Intervention>('steady');

  useEffect(() => {
    let open = true;
    const run = async () => {
      const { createBattleScene } = await import('../../battle/scene');
      if (!open) return;
      const live = (scene.current = createBattleScene(canvas.current!, look));
      const show = (one: Battle, index: number) => {
        const [before, after] = [one.history[index - 1]!, one.history[index]!];
        let told = -1;
        return live.play(before, after, (t) => {
          if (!open || (t - told < 0.03 && t < 1)) return;
          told = t;
          setNow(blend(before, after, t));
        });
      };
      let current = first.pending.battle;
      if (!first.choose) {
        for (let i = 1; i < current.history.length && open; i++) await show(current, i);
      } else {
        await show(current, current.history.length - 1);
        while (open && !current.over) {
          const move = order.current;
          order.current = 'steady';
          setGiven('steady');
          last.current = move;
          const next = intervene(current, move);
          if (!next.over) chooser.current?.(move);
          current = next;
          setBattle(next);
          if (move !== 'stop') await show(next, next.history.length - 1);
        }
      }
      if (open) setFinished(true);
    };
    run().catch((error: unknown) => {
      console.warn(error);
      if (open) setFailed(true);
    });
    return () => {
      open = false;
      scene.current?.destroy();
      scene.current = null;
    };
  }, [first, look]);

  const chooser = useRef(choose);
  chooser.current = choose;

  const give = (move: Intervention) => {
    order.current = move;
    setGiven(move);
    if (move === 'commit') scene.current?.commit();
    if (move === 'stop') scene.current?.withdraw();
  };

  const attacking = pending.attacker === state.player;
  const [mine, theirs] = attacking ? [now.attackerLosses, now.defenderLosses] : [now.defenderLosses, now.attackerLosses];
  const reserves = battle.setup.attacker.reserve > 0 && !battle.reserveUsed;
  const moves: Intervention[] = ['press', ...(reserves ? ['commit' as const] : []), 'stop'];
  const locked = battle.over || given === 'stop' || failed;
  return (
    <section className="battle" aria-label={text('battle_title', { region: region(pending.region) })}>
      <canvas ref={canvas} role="img" aria-label={text('battle_sides', { attacker: nation(pending.attacker), defender: nation(pending.defender) })} />
      <header>
        <div>
          <h1>{region(pending.region)}</h1>
          {!finished && (
            <button className="link" onClick={() => (choose && battle.over ? choose(last.current) : skip())}>
              {text(choose ? 'skip_battle' : 'back')}
            </button>
          )}
        </div>
        <p>{text('battle_sides', { attacker: nation(pending.attacker), defender: nation(pending.defender) })}</p>
        <label>
          {text('battle_ground')}
          <progress max={100} value={now.progress} />
        </label>
        <p>
          {text('battle_lost')}: <strong>{round(mine)}</strong> {text('you')}, <strong>{round(theirs)}</strong> {text('them')}
        </p>
      </header>
      {finished || failed ? (
        <footer>
          {failed ? (
            <p role="alert">{text('error_graphics')}</p>
          ) : (
            <>
              <h2 className="status">{text(key(`outcome_${battle.outcome!}`))}</h2>
              <p className="minor">
                {text('why')}: {battle.causes.map(cause).join(', ')}.
              </p>
            </>
          )}
          <button className="order" onClick={() => (choose && !failed ? choose(last.current) : skip())}>
            {text('forward')}
          </button>
        </footer>
      ) : choose ? (
        <footer>
          <div className={moves.length === 3 ? 'choices' : 'choices two'}>
            {moves.map((move) => (
              <button key={move} className="choice" aria-pressed={given === move} disabled={locked} onClick={() => give(move)}>
                {text(key(`move_${move}`))}
              </button>
            ))}
          </div>
        </footer>
      ) : null}
    </section>
  );
}
