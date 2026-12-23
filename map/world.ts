import { addProtocol, type GeoJSONSource, Map as MapLibre, setWorkerUrl, type CameraOptions } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { createBoard, type Board } from './board';
import { lowerPixelRatio, summarizeFrames, type FrameSummary } from './frames';
import { openLibrary } from './library';
import { pencilArrow } from './pencil';
import { createSkyLayer } from './sky';
import { createStyle, LABEL_FONT } from './style';

export const GLOBE: CameraOptions = { center: [14, 40], zoom: 1.12, pitch: 0, bearing: 0 };
/** Above Caporetto, facing Monte Nero. */
export const ISONZO: CameraOptions = { center: [13.608, 46.2475], zoom: 12.35, pitch: 72, bearing: 55 };

/** The climb of June 1915 from Caporetto to the summit of Monte Nero. */
const ATTACK: [number, number][] = [[13.61, 46.236], [13.627, 46.2435], [13.641, 46.2545], [13.6575, 46.265]];
const ATTACK_WIDTH_KM = 0.5;
const DRAWING_MS = 1600;
const SETTLE_MS = 2500;

const FLIGHT_MS = 9000;
const MAX_PIXEL_RATIO = 2;
/** Below this rate a flight lowers the drawing resolution for the next one. */
const SLOW_FPS = 40;

export interface FlightReport extends FrameSummary {
  /** Zoom level where the flight was slowest. */
  slowestZoom: number;
}

export interface World {
  /** The game drawn over the planet. */
  board: Board;
  travel(to: 'globe' | 'isonzo'): Promise<FlightReport | null>;
  pixelRatio(): number;
  storedBytes(): Promise<number>;
  download(progress: (bytes: number) => void): Promise<number>;
  destroy(): void;
}

export interface WorldEvents {
  ready(): void;
  failed(): void;
}

/** Labels are drawn from the page's own font, so it has to be there first. */
export const loadLabelFont = () => document.fonts.load(`24px "${LABEL_FONT}"`);

export function createWorld(container: HTMLElement, events: WorldEvents): World {
  const base = new URL('./maps/', document.baseURI).href;
  setWorkerUrl(workerUrl);
  const library = openLibrary(base);
  addProtocol('maps', library.protocol);

  let ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
  let state: 'starting' | 'ready' | 'failed' = 'starting';
  const map = new MapLibre({
    container,
    style: createStyle(base),
    ...GLOBE,
    maxPitch: 80,
    maxZoom: 13.5,
    minZoom: 0.8,
    pixelRatio: ratio,
    attributionControl: false,
    maxTileCacheSize: 60,
  });
  if (import.meta.env.DEV) Object.assign(window, { map }); // screenshots and debugging
  map.once('style.load', () => map.addLayer(createSkyLayer(`${base}sky.webp`), 'names-countries'));

  const showArrow = (progress: number) =>
    map.getSource<GeoJSONSource>('arrow')!.setData(pencilArrow(ATTACK, ATTACK_WIDTH_KM, progress));
  const drawArrow = () =>
    new Promise<void>((resolve) => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        showArrow(1);
        return resolve();
      }
      const start = performance.now();
      requestAnimationFrame(function step(now) {
        const progress = Math.min(1, Math.max(0, now - start) / DRAWING_MS);
        showArrow(progress);
        if (progress < 1) requestAnimationFrame(step);
        else resolve();
      });
    });

  map.once('idle', () => {
    if (state === 'failed') return;
    state = 'ready';
    events.ready();
  });
  map.on('error', ({ error }) => {
    console.warn(error);
    if (state !== 'starting') return;
    state = 'failed';
    events.failed();
  });

  return {
    board: createBoard(map, `${base}regions.json`),
    async travel(to) {
      const times: number[] = [];
      const zooms: number[] = [];
      let frame = requestAnimationFrame(function record(now) {
        times.push(now);
        zooms.push(map.getZoom());
        frame = requestAnimationFrame(record);
      });
      if (to === 'globe') showArrow(0);
      const arrived = map.once('moveend');
      map.flyTo({ ...(to === 'isonzo' ? ISONZO : GLOBE), duration: FLIGHT_MS, curve: 1.3 });
      await arrived;
      cancelAnimationFrame(frame);
      const summary = summarizeFrames(times);
      if (summary && summary.average < SLOW_FPS && ratio > 1) {
        ratio = lowerPixelRatio(ratio);
        map.setPixelRatio(ratio);
      }
      if (to === 'isonzo') {
        // The pencil starts once the fine relief is in place, but never keeps the player waiting.
        if (!map.loaded()) await Promise.race([map.once('idle'), new Promise((done) => setTimeout(done, SETTLE_MS))]);
        await drawArrow();
      }
      return summary && { ...summary, slowestZoom: zooms[summary.lowestFrame]! };
    },
    pixelRatio: () => ratio,
    storedBytes: library.storedBytes,
    download: library.download,
    destroy() {
      map.remove();
      library.close();
    },
  };
}
