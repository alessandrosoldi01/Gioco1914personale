import { explainAdaptation } from '../../engine/memory';
import { score } from '../../engine/score';
import type { Campaign } from '../../engine/types';
import { NATIONS } from '../../engine/world';
import { text } from '../text';
import { cause, date, key, nation, news, region, round } from './format';
import { headlines } from './model';

/** The opponent whose lesson concerns the player, if any has learnt one. */
function lesson(state: Campaign): string | null {
  const player = state.player!;
  for (const id of NATIONS) {
    if (id === player || state.nations[id].bloc === state.nations[player].bloc) continue;
    const found = explainAdaptation(state, id);
    if (!found || found.from !== player) continue;
    return found.id === 'expects-attack'
      ? text('learnt_expects-attack', { nation: nation(id), region: region(found.region) })
      : text('learnt_knows-doctrine', { nation: nation(id), doctrine: text(key(`doctrine_${found.doctrine}`)).toLowerCase() });
  }
  return null;
}

export function Report({ state, onRead, onWatch }: { state: Campaign; onRead: () => void; onWatch: (region: string) => void }) {
  const player = state.player!;
  const items = headlines(state.news, player);
  const learnt = lesson(state);
  return (
    <section className="sheet tall">
      <h1>{text('report')}</h1>
      <div className="scroll">
        {items.length === 0 && <p>{text('report_quiet')}</p>}
        {items.map((item, index) => (
          <article className="news" key={index}>
            <p>{news(item)}</p>
            {item.kind === 'battle' && (item.attacker === player || item.defender === player) && (
              <>
                <p className="minor">
                  {text('battle_losses', {
                    own: round(item.attacker === player ? item.attackerLosses : item.defenderLosses),
                    enemy: round(item.attacker === player ? item.defenderLosses : item.attackerLosses),
                  })}
                </p>
                <p className="minor">
                  {text('why')}: {item.causes.map(cause).join(', ')}.
                </p>
                {item.replay && (
                  <button className="link" onClick={() => onWatch(item.region)}>
                    {text('watch')}
                  </button>
                )}
              </>
            )}
          </article>
        ))}
        {learnt && <p className="news">{learnt}</p>}
      </div>
      <button className="order" onClick={onRead}>
        {text('read')}
      </button>
    </section>
  );
}

export function Ending({ state, onDone }: { state: Campaign; onDone: () => void }) {
  const result = score(state, state.player!);
  return (
    <section className="sheet tall">
      <h1>
        {text('over')}: {text(key(`verdict_${result.verdict}`))}
      </h1>
      <div className="scroll">
        <p>
          {nation(state.player!)}, {date(state.turn - 1)}. {text('points', { points: round(result.points) })}
        </p>
        <dl className="score">
          {result.parts.map((part) => (
            <div key={part.id}>
              <dt>{text(key(`score_${part.id}`))}</dt>
              <dd>
                {part.value > 0 ? '+' : ''}
                {round(part.value)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <button className="order" onClick={onDone}>
        {text('new_game')}
      </button>
    </section>
  );
}
