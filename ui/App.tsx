import { useEffect, useRef, useState } from 'react';
import { newCampaign } from '../engine/setup';
import type { NationId } from '../engine/types';
import { clearSave, loadSave, type Save, writeSave } from '../platform/save';
import { createWorld, loadLabelFont, type FlightReport, type World } from '../map/world';
import { Credits } from './Credits';
import { MapDownload } from './MapDownload';
import { text, type TextKey } from './text';
import { Game } from './game/Game';
import { date, nation } from './game/format';
import { emptyOrders } from './game/model';

type Place = 'globe' | 'isonzo';
type Screen = 'home' | 'choose' | 'game';
const PLAYABLE: NationId[] = ['germany', 'italy', 'france', 'uk'];
type Status = 'loading' | 'ready' | 'offline' | 'unsupported';

export function App() {
  const container = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [place, setPlace] = useState<Place>('globe');
  const [moving, setMoving] = useState(false);
  const [frames, setFrames] = useState<FlightReport | null>(null);
  const [creditsOpen, setCreditsOpen] = useState(false);
  const [screen, setScreen] = useState<Screen>('home');
  const [saved, setSaved] = useState<Save | null>(null);
  const [replacing, setReplacing] = useState(false);

  useEffect(() => {
    if (screen !== 'home') return;
    setReplacing(false);
    loadSave().then(setSaved, () => setSaved(null));
  }, [screen]);

  const start = async (player: NationId) => {
    const game: Save = { version: 1, campaign: newCampaign({ seed: Date.now() % 2147483647, player }), orders: emptyOrders(), moves: null, report: false };
    void navigator.storage?.persist?.();
    // Without storage the game still plays; the game screen says that it cannot save.
    await writeSave(game).catch(console.warn);
    setSaved(game);
    setScreen('game');
  };

  useEffect(() => {
    let closed = false;
    void loadLabelFont()
      .catch(() => undefined) // a missing font only changes the lettering
      .then(() => {
        if (closed) return;
        try {
          world.current = createWorld(container.current!, {
            ready: () => setStatus('ready'),
            failed: () => setStatus('offline'),
          });
        } catch {
          setStatus('unsupported');
        }
      });
    return () => {
      closed = true;
      world.current?.destroy();
    };
  }, []);

  const fly = async (to: Place) => {
    setMoving(true);
    setPlace(to);
    const summary = await world.current!.travel(to);
    setFrames(summary);
    setMoving(false);
  };

  const action = moving
    ? text(place === 'isonzo' ? 'descending' : 'rising')
    : text(place === 'globe' ? 'descend' : 'rise');

  return (
    <>
      <div ref={container} className="map" />
      {screen === 'game' && saved && world.current ? (
        <Game
          board={world.current.board}
          initial={saved}
          onExit={() => {
            setScreen('home');
            void fly('globe');
          }}
          onNew={() => {
            void clearSave().then(() => setSaved(null));
            setScreen('choose');
          }}
        />
      ) : screen === 'choose' ? (
        <section className="sheet tall">
          <header>
            <h1>{text('choose')}</h1>
            <button className="link" onClick={() => setScreen('home')}>
              {text('back')}
            </button>
          </header>
          <div className="scroll">
            {PLAYABLE.map((id) => (
              <button className="row" key={id} onClick={() => void start(id)}>
                <strong>{nation(id)}</strong>
                <span>{text(`pitch_${id}` as TextKey)}</span>
              </button>
            ))}
          </div>
        </section>
      ) : status === 'offline' || status === 'unsupported' ? (
        <section className="sheet" role="alert">
          <h1>{text('error_title')}</h1>
          <p>{text(status === 'offline' ? 'error_body' : 'error_graphics')}</p>
          {status === 'offline' && (
            <button className="order" onClick={() => location.reload()}>
              {text('retry')}
            </button>
          )}
        </section>
      ) : (
        <section className="sheet">
          <h1 aria-live="polite">
            {status === 'loading' ? text('loading') : text(place === 'globe' ? 'where_globe' : 'where_isonzo')}
          </h1>
          {saved && !saved.campaign.over && (
            <button className="order" disabled={status !== 'ready' || moving} onClick={() => setScreen('game')}>
              {text('continue_game', { nation: nation(saved.campaign.player!), date: date(saved.campaign.turn) })}
            </button>
          )}
          <button
            className={saved && !saved.campaign.over ? 'choice wide' : 'order'}
            disabled={status !== 'ready' || moving}
            onClick={() => (saved && !saved.campaign.over && !replacing ? setReplacing(true) : setScreen('choose'))}
          >
            {text('new_game')}
          </button>
          {replacing && <p role="alert">{text('new_replaces')}</p>}
          <button className="link" disabled={status !== 'ready' || moving} onClick={() => void fly(place === 'globe' ? 'isonzo' : 'globe')}>
            {action}
          </button>
          <MapDownload world={status === 'ready' ? world.current : null} />
          <div className="foot">
            <p aria-live="polite">
              <strong>{text('fluidity')}</strong>{' '}
              {frames
                ? text('fluidity_result', { average: Math.round(frames.average), lowest: Math.round(frames.lowest) })
                : text('fluidity_empty')}
              {frames && (
                <span>
                  {text('fluidity_detail', {
                    pause: Math.round(frames.longestPause),
                    zoom: frames.slowestZoom.toFixed(1).replace('.', ','),
                    ratio: String(world.current?.pixelRatio() ?? 1).replace('.', ','),
                  })}
                </span>
              )}
            </p>
            <button className="link" onClick={() => setCreditsOpen(true)}>
              {text('credits')}
            </button>
          </div>
        </section>
      )}
      {creditsOpen && <Credits onClose={() => setCreditsOpen(false)} />}
    </>
  );
}
