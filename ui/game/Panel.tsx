import { useState } from 'react';
import balance from '../../data/balance.json';
import { garrisonOf, estimate } from '../../engine/intel';
import { previewAttack } from '../../engine/preview';
import { recruitsOf } from '../../engine/turn';
import type { Army, ArmyOrder, Bloc, Campaign, NationOrders } from '../../engine/types';
import { blocOf, REGION } from '../../engine/world';
import { text } from '../text';
import { armiesOf, key, nation, region, round } from './format';
import { attention, setEntry, setOrder, targets, type Urgency } from './model';

export type Selection =
  | { view: 'overview' }
  | { view: 'region'; region: string }
  | { view: 'army'; army: string; picking?: 'move' | 'attack' | 'feint' }
  | { view: 'armies' }
  | { view: 'government' };

interface Props {
  state: Campaign;
  orders: NationOrders;
  selection: Selection;
  select(next: Selection): void;
  change(orders: NationOrders): void;
  endMonth(): void;
}

export function orderText(order: ArmyOrder | undefined): string {
  if (!order) return text('order_none');
  if (order.kind === 'move' || order.kind === 'attack' || order.kind === 'feint')
    return text(key(`doing_${order.kind}`), { region: region(order.to) });
  return text(key(`order_${order.kind}`));
}

function Segmented<T extends string | number>(props: { label: string; value: T | null; options: [T, string][]; pick(value: T): void }) {
  return (
    <fieldset>
      <legend>{props.label}</legend>
      <div className="choices">
        {props.options.map(([value, label]) => (
          <button key={value} className="choice" aria-pressed={props.value === value} onClick={() => props.pick(value)}>
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function ArmyRow({ state, army, orders, select }: { army: Army } & Pick<Props, 'state' | 'orders' | 'select'>) {
  return (
    <button className="row" onClick={() => select({ view: 'army', army: army.id })}>
      <strong>
        {text('army', { number: army.number })}, {region(army.region)}
      </strong>
      <span>{text('army_line', { men: round(army.men), order: orderText(orders.armies[army.id]).toLowerCase() })}</span>
      {state.regions[army.region]!.controller !== army.nation && <span>{nation(state.regions[army.region]!.controller)}</span>}
    </button>
  );
}

function Overview({ state, orders, select, endMonth }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [urgent, setUrgent] = useState<Urgency[] | null>(null);
  const mine = armiesOf(state, state.player!);
  const idle = mine.filter((army) => !orders.armies[army.id]).length;
  const attend = () => setUrgent(urgent ? null : attention(state, orders));
  return (
    <>
      <div className="tools">
        <button className="link" onClick={attend}>
          {text('attention')}
        </button>
        <button className="link" onClick={() => select({ view: 'armies' })}>
          {text('armies')}
        </button>
        <button className="link" onClick={() => select({ view: 'government' })}>
          {text('government')}
        </button>
      </div>
      {urgent && (
        <div className="news">
          {urgent.length === 0 && <p>{text('all_quiet')}</p>}
          {urgent.map((item) =>
            'region' in item ? (
              <button className="link" key={item.id} onClick={() => select({ view: 'region', region: item.region })}>
                {text(key(`urgent_${item.id}`), { region: region(item.region) })}
              </button>
            ) : (
              <p key={item.id}>{text(key(`urgent_${item.id}`))}</p>
            ),
          )}
        </div>
      )}
      {confirming && idle > 0 && <p className="minor">{text('end_idle', { n: idle })}</p>}
      <button className="order" onClick={() => (confirming ? endMonth() : setConfirming(true))}>
        {text(confirming ? 'end_confirm' : 'end_month')}
      </button>
    </>
  );
}

function RegionInfo({ state, orders, select, id }: Props & { id: string }) {
  const player = state.player!;
  const info = state.regions[id]!;
  const here = state.armies.filter((army) => army.region === id);
  const mine = here.filter((army) => army.nation === player);
  const bloc = orders.entry?.side ?? state.nations[player].bloc;
  const enemy = bloc !== 'neutral' && blocOf(state, id) !== bloc && blocOf(state, id) !== 'neutral';
  const seen = enemy ? estimate(state, player, id) : null;
  const allies = here.filter((army) => army.nation !== player && state.nations[army.nation].bloc === bloc).reduce((sum, army) => sum + army.men, 0);
  return (
    <div className="scroll">
      <p>
        {text(key(`terrain_${REGION[id]!.terrain}`))}. {info.trench >= 1 ? text('trench', { n: Math.floor(info.trench) }) : text('no_trench')}.{' '}
        {info.fort > 0 && `${text('fort', { n: info.fort })}.`}
      </p>
      <p>{text('held_by', { nation: nation(info.controller) })}</p>
      {seen &&
        (seen.low > 0 ? (
          <p>{text('enemy_seen', { low: round(seen.low), high: round(seen.high - garrisonOf(state, id)) })}</p>
        ) : (
          <p>{text('enemy_none')}</p>
        ))}
      {allies > 0 && <p>{text('ally_here', { men: round(allies) })}</p>}
      {mine.map((army) => (
        <ArmyRow key={army.id} state={state} army={army} orders={orders} select={select} />
      ))}
      {mine.length === 0 && !seen && <p className="minor">{text('region_empty')}</p>}
    </div>
  );
}

function ArmyOrders({ state, orders, select, change, id, picking }: Props & { id: string; picking?: 'move' | 'attack' | 'feint' }) {
  const army = state.armies.find((one) => one.id === id)!;
  const order = orders.armies[id];
  const found = targets(state, orders, id);
  const set = (next: ArmyOrder | null) => change(setOrder(orders, id, next));
  const stance = order?.kind === 'hold' || order?.kind === 'fortify' ? order.stance : army.stance;

  if (picking) {
    const list = picking === 'move' ? found.move : found.attack;
    return (
      <div className="scroll">
        <p>{list.length ? text(key(`pick_${picking}`)) : text('no_target')}</p>
        <div className="choices two">
          {list.map((to) => (
            <button
              key={to}
              className="choice"
              onClick={() => {
                set(picking === 'attack' ? { kind: 'attack', to, doctrine: REGION[to]!.terrain === 'mountain' ? 'mountain' : 'assault', intensity: 2, reserve: 0.15 } : { kind: picking, to });
                select({ view: 'army', army: id });
              }}
            >
              {region(to)}
            </button>
          ))}
        </div>
      </div>
    );
  }

  const preview = order?.kind === 'attack' ? previewAttack(state, orders, order.to) : null;
  const kinds = ['hold', 'fortify', 'prepare', 'move', 'attack', 'feint'] as const;
  return (
    <div className="scroll">
      <p>{text('army_detail', { men: round(army.men), cohesion: round(army.cohesion * 100), preparation: army.preparation })}</p>
      <div className="choices">
        {kinds.map((kind) => (
          <button
            key={kind}
            className="choice"
            aria-pressed={order?.kind === kind}
            disabled={(kind === 'attack' || kind === 'feint') && found.attack.length === 0}
            onClick={() => {
              if (kind === 'move' || kind === 'attack' || kind === 'feint') select({ view: 'army', army: id, picking: kind });
              else set(kind === 'prepare' ? { kind } : { kind, stance });
            }}
          >
            {text(key(`order_${kind}`))}
          </button>
        ))}
      </div>
      {order && <p className="status">{orderText(order)}</p>}
      {(order?.kind === 'hold' || order?.kind === 'fortify') && (
        <Segmented label={text('stance')} value={order.stance} options={[['line', text('stance_line')], ['depth', text('stance_depth')]]} pick={(value) => set({ ...order, stance: value })} />
      )}
      {order?.kind === 'attack' && (
        <>
          {preview && (
            <div className="news" aria-live="polite">
              <p>
                <strong>
                  {preview.worst === preview.best
                    ? text('preview_one', { worst: text(key(`outcome_${preview.worst}`)) })
                    : text('preview', { worst: text(key(`outcome_${preview.worst}`)), best: text(key(`outcome_${preview.best}`)) })}
                </strong>
              </p>
              <p className="minor">{text('preview_detail', { men: round(preview.men), low: round(preview.enemyLow), high: round(preview.enemyHigh) })}</p>
            </div>
          )}
          <Segmented label={text('doctrine')} value={order.doctrine} options={(['assault', 'barrage', 'mountain'] as const).map((d) => [d, text(key(`doctrine_${d}`))])} pick={(doctrine) => set({ ...order, doctrine })} />
          <p className="minor">{text(key(`doctrine_${order.doctrine}_hint`))}</p>
          <Segmented label={text('intensity')} value={order.intensity} options={([1, 2, 3] as const).map((i) => [i, text(key(`intensity_${i}`))])} pick={(intensity) => set({ ...order, intensity })} />
          <button className="choice wide" aria-pressed={order.reserve > 0} onClick={() => set({ ...order, reserve: order.reserve > 0 ? 0 : 0.15 })}>
            {text('reserve')}
          </button>
          <p className="minor">{text('reserve_hint')}</p>
        </>
      )}
      {order && (
        <button className="link" onClick={() => set(null)}>
          {text('order_cancel')}
        </button>
      )}
    </div>
  );
}

function Government({ state, orders, change }: Props) {
  const player = state.player!;
  const own = state.nations[player];
  const { raise } = balance.economy;
  const bloc = orders.entry?.side ?? own.bloc;
  const entry = orders.entry ? (orders.entry.when === 'belgium' ? 'belgium' : orders.entry.side) : 'none';
  const recruits = recruitsOf(state, player, orders.focus);
  const canRaise = own.men + recruits >= raise.men && own.gold >= raise.gold && own.shells >= raise.shells;
  return (
    <div className="scroll">
      {own.bloc === 'neutral' && (
        <>
          <Segmented
            label={text('entry')}
            value={entry}
            options={[
              ['none', text('entry_none')],
              ['entente', text('entry_entente')],
              ...(player === 'uk' ? ([['belgium', text('entry_belgium')]] as [string, string][]) : ([['central', text('entry_central')]] as [string, string][])),
            ]}
            pick={(value) =>
              change(
                value === 'belgium'
                  ? { ...setEntry(orders, null), entry: { side: 'entente', when: 'belgium' } }
                  : setEntry(orders, value === 'none' ? null : (value as Bloc)),
              )
            }
          />
          {player === 'italy' && (
            <p className="minor">
              {text('entry_offers', { entente: text(key(`offer_${state.offers.entente}`)).toLowerCase(), central: text(key(`offer_${state.offers.central}`)).toLowerCase() })}
            </p>
          )}
        </>
      )}
      <Segmented label={text('focus')} value={orders.focus} options={(['balanced', 'shells', 'men'] as const).map((f) => [f, text(key(`focus_${f}`))])} pick={(focus) => change({ ...orders, focus })} />
      <p className="minor">{text('recruits', { men: round(recruits) })}</p>
      <button className="choice wide" disabled={!canRaise} aria-pressed={!!orders.raise} onClick={() => change({ ...orders, raise: !orders.raise })}>
        {text('raise')}
      </button>
      <p className="minor">{text('raise_cost', { men: raise.men, gold: raise.gold, shells: raise.shells })}</p>
      {player === 'uk' && bloc !== 'neutral' && (
        <button className="choice wide" aria-pressed={orders.blockade ?? own.blockade} onClick={() => change({ ...orders, blockade: !(orders.blockade ?? own.blockade) })}>
          {text('blockade')}
        </button>
      )}
      {player !== 'italy' && bloc !== 'neutral' && state.nations.italy.bloc === 'neutral' && (
        <Segmented label={text('offer')} value={orders.offer ?? state.offers[bloc as Bloc]} options={[0, 1, 2, 3].map((n) => [n, text(key(`offer_${n}`))])} pick={(offer) => change({ ...orders, offer })} />
      )}
    </div>
  );
}

export function Panel(props: Props) {
  const { selection, select, state } = props;
  const army = selection.view === 'army' ? state.armies.find((one) => one.id === selection.army) : undefined;
  const title =
    selection.view === 'region'
      ? region(selection.region)
      : army
        ? `${text('army', { number: army.number })}, ${region(army.region)}`
        : selection.view === 'government'
          ? text('government')
          : selection.view === 'armies'
            ? text('your_armies')
            : null;
  return (
    <section className={title ? 'sheet game tall' : 'sheet game'}>
      {title && (
        <header>
          <h1>{title}</h1>
          <button
            className="link"
            onClick={() => select(selection.view === 'army' && selection.picking ? { view: 'army', army: selection.army } : { view: 'overview' })}
          >
            {text('back')}
          </button>
        </header>
      )}
      {selection.view === 'region' ? (
        <RegionInfo {...props} id={selection.region} />
      ) : army && selection.view === 'army' ? (
        <ArmyOrders {...props} id={army.id} picking={selection.picking} />
      ) : selection.view === 'armies' ? (
        <div className="scroll">
          {armiesOf(state, state.player!).map((one) => (
            <ArmyRow key={one.id} {...props} army={one} />
          ))}
        </div>
      ) : selection.view === 'government' ? (
        <Government {...props} />
      ) : (
        <Overview {...props} />
      )}
    </section>
  );
}
