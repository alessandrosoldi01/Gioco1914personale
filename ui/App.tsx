import { useEffect, useRef, useState } from 'react';
import { createWorld, loadLabelFont, type FlightReport, type World } from '../map/world';
import { Credits } from './Credits';
import { MapDownload } from './MapDownload';
import { text } from './text';

type Place = 'globe' | 'isonzo';
type Status = 'loading' | 'ready' | 'offline' | 'unsupported';

export function App() {
  const container = useRef<HTMLDivElement>(null);
  const world = useRef<World | null>(null);
  const [status, setStatus] = useState<Status>('loading');
  const [place, setPlace] = useState<Place>('globe');
  const [moving, setMoving] = useState(false);
  const [frames, setFrames] = useState<FlightReport | null>(null);
  const [creditsOpen, setCreditsOpen] = useState(false);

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

  const travel = async () => {
    const to: Place = place === 'globe' ? 'isonzo' : 'globe';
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
      {status === 'offline' || status === 'unsupported' ? (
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
          <button className="order" disabled={status !== 'ready' || moving} onClick={() => void travel()}>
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
