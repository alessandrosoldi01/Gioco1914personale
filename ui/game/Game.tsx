import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import balance from '../../data/balance.json';
import type { Intervention } from '../../engine/combat';
import { estimate, garrisonOf } from '../../engine/intel';
import { computerMove, resumeTurn } from '../../engine/turn';
import type { Campaign, NationId } from '../../engine/types';
import { blocOf, REGION, REGIONS } from '../../engine/world';
import { portraits } from '../../battle/portraits';
import type { Board, BoardMarker, BoardView } from '../../map/board';
import { writeSave, type Save } from '../../platform/save';
import { text } from '../text';
import { BattleView } from './BattleView';
import { COLOR, date, key, region, round } from './format';
import { emptyOrders, targets } from './model';
import { Panel, type Selection } from './Panel';
import { Ending, Report } from './Report';

const THEATRE: Partial<Record<NationId, { center: [number, number]; zoom: number }>> = {
  germany: { center: [7.4, 50], zoom: 5.2 },
  france: { center: [5.2, 49], zoom: 5.7 },
  uk: { center: [2.8, 50.6], zoom: 5.2 },
  italy: { center: [11.8, 45.8], zoom: 5.9 },
};

const NAMES = Object.fromEntries(REGIONS.map(({ id, name }) => [id, name]));
/** Share of the window that an open panel hides, see `.dock .tall`. */
const PANEL_SHARE = 0.48;

/** Months from the start of the campaign to January 1915. */
const NEW_YEAR = 12 - balance.campaign.firstMonth;

function markersOf(state: Campaign, bloc: string): BoardMarker[] {
  const player = state.player!;
  const markers: BoardMarker[] = [];
  for (const { id } of REGIONS) {
    const here = state.armies.filter((army) => army.region === id);
    if (here.length === 0) continue;
    const add = (side: BoardMarker['side'], men: number, nation: NationId) =>
      markers.push({
        image: portraits.get(nation, men, side === 'own' || side === 'ally', state.turn >= NEW_YEAR),
        region: id,
        side,
        label: side === 'enemy' || side === 'neutral' ? `~${round(men / 10) * 10}` : String(round(men)),
        title: text(key(`marker_${side}`), { men: round(men), region: region(id) }),
      });
    const sum = (list: typeof here) => list.reduce((total, army) => total + army.men, 0);
    const mine = here.filter((army) => army.nation === player);
    const friends = here.filter((army) => army.nation !== player && bloc !== 'neutral' && state.nations[army.nation].bloc === bloc);
    if (mine.length) add('own', sum(mine), player);
    if (friends.length) add('ally', sum(friends), friends[0]!.nation);
    const strangers = here.length > mine.length + friends.length;
    if (strangers) add(bloc === 'neutral' || blocOf(state, id) === 'neutral' ? 'neutral' : 'enemy', estimate(state, player, id).mid - garrisonOf(state, id), here.find((army) => !mine.includes(army) && !friends.includes(army))!.nation);
  }
  return markers;
}

export function Game({ board, initial, onExit, onNew }: { board: Board; initial: Save; onExit(): void; onNew(): void }) {
  const [save, setSave] = useState(initial);
  const [selection, setSelection] = useState<Selection>({ view: 'overview' });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [watching, setWatching] = useState<string | null>(null);
  const [unmapped, setUnmapped] = useState(false);
  const { campaign: state, orders, moves } = save;
  const player = state.player!;

  const update = useCallback((next: Save) => {
    setSave(next);
    writeSave(next).then(
      () => setFailed(false),
      () => setFailed(true),
    );
  }, []);

  // The month replays from its start with the choices made so far: same save, same battle.
  const turn = useMemo(() => (moves ? resumeTurn(state, { player: orders }, moves) : null), [state, orders, moves]);
  useEffect(() => {
    if (turn?.step.done)
      update({ version: 1, campaign: turn.step.value, orders: { ...emptyOrders(), focus: orders.focus }, moves: null, report: true });
  }, [turn, orders.focus, update]);

  const step = turn && !turn.step.done ? turn.step.value : null;

  // The tap handler is registered once on the map, so it reads the latest state from a ref.
  const tapped = useRef<(id: string | null) => void>(() => undefined);
  tapped.current = (id) => {
    if (moves || save.report || state.over) return;
    if (!id) return setSelection({ view: 'overview' });
    if (selection.view === 'army' && selection.picking) {
      const found = targets(state, orders, selection.army);
      const list = selection.picking === 'move' ? found.move : found.attack;
      if (!list.includes(id)) return;
      const order =
        selection.picking === 'attack'
          ? ({ kind: 'attack', to: id, doctrine: REGION[id]!.terrain === 'mountain' ? 'mountain' : 'assault', intensity: 2, reserve: 0.15 } as const)
          : ({ kind: selection.picking, to: id } as const);
      update({ ...save, orders: { ...orders, armies: { ...orders.armies, [selection.army]: order } } });
      return setSelection({ view: 'army', army: selection.army });
    }
    setSelection({ view: 'region', region: id });
  };

  useEffect(() => {
    const place = THEATRE[player]!;
    let open = true;
    board.open(place.center, place.zoom, (id) => tapped.current(id)).then(
      () => open && setReady(true),
      () => open && setUnmapped(true),
    );
    return () => {
      open = false;
      board.close();
    };
  }, [board, player]);

  const view = useMemo((): BoardView => {
    const bloc = orders.entry?.when === 'now' && state.nations[player].bloc === 'neutral' ? orders.entry.side : state.nations[player].bloc;
    const army = selection.view === 'army' ? state.armies.find((one) => one.id === selection.army) : undefined;
    const found = army && selection.view === 'army' && selection.picking ? targets(state, orders, army.id) : null;
    const picking = selection.view === 'army' ? selection.picking : undefined;
    return {
      fills: Object.fromEntries(Object.entries(state.regions).map(([id, info]) => [id, COLOR[info.controller]])),
      selected: selection.view === 'region' ? selection.region : (army?.region ?? null),
      move: found && picking === 'move' ? found.move : [],
      attack: found && picking !== 'move' ? found.attack : [],
      arrows: Object.entries(orders.armies).flatMap(([id, order]) => {
        const from = state.armies.find((one) => one.id === id)?.region;
        return from && 'to' in order ? [{ from, to: order.to, kind: order.kind }] : [];
      }),
      names: NAMES,
      markers: markersOf(state, bloc),
      front: (a, b) => {
        const [one, two] = [blocOf(state, a), blocOf(state, b)];
        return one !== 'neutral' && two !== 'neutral' && one !== two;
      },
    };
  }, [state, orders, selection, player]);

  const focused = step ? step.region : view.selected;
  useEffect(() => {
    if (ready) board.show(view);
  }, [board, ready, view]);
  useEffect(() => {
    if (ready && focused) board.focus(focused, window.innerHeight * (PANEL_SHARE - 0.16));
  }, [board, ready, focused]);

  const shown = state.news.find((item) => item.kind === 'battle' && item.region === watching);
  const replay = shown?.kind === 'battle' && shown.replay ? { ...shown, battle: shown.replay } : null;
  const own = state.nations[player];
  const month = state.over ? state.turn - 1 : state.turn;

  const autoBattle = () => {
    const { run, step: first } = resumeTurn(state, { player: orders }, moves!);
    const taken = [...moves!];
    let next = first;
    while (!next.done && next.value.region === step!.region) {
      const move: Intervention = computerMove(next.value.battle);
      taken.push(move);
      next = run.next(move);
    }
    update({ ...save, moves: taken });
  };

  return (
    <>
      <header className="status-band">
        <div className="when">
          <strong>{date(month)}</strong>
          <span>{text('turn_of', { turn: month + 1, total: balance.campaign.turns })}</span>
          <button className="link" onClick={onExit}>
            {text('exit')}
          </button>
        </div>
        <dl>
          {(['men', 'shells', 'gold', 'morale'] as const).map((id) => (
            <div key={id}>
              <dt>{text(key(`res_${id}`))}</dt>
              <dd>{round(own[id])}</dd>
            </div>
          ))}
        </dl>
        {failed && <p role="alert">{text('save_failed')}</p>}
        {unmapped && (
          <p role="alert">
            {text('regions_failed')}{' '}
            <button className="link" onClick={() => location.reload()}>
              {text('retry')}
            </button>
          </p>
        )}
      </header>
      {replay && <BattleView pending={replay} state={state} skip={() => setWatching(null)} />}
      <div className="dock">
        {step ? (
          <BattleView key={step.region} pending={step} state={state} choose={(move) => update({ ...save, moves: [...moves!, move] })} skip={autoBattle} />
        ) : save.report ? (
          <Report state={state} onRead={() => update({ ...save, report: false })} onWatch={setWatching} />
        ) : state.over ? (
          <Ending state={state} onDone={onNew} />
        ) : (
          <Panel
            state={state}
            orders={orders}
            selection={selection}
            select={setSelection}
            change={(next) => update({ ...save, orders: next })}
            endMonth={() => {
              setSelection({ view: 'overview' });
              update({ ...save, moves: [] });
            }}
          />
        )}
      </div>
    </>
  );
}
