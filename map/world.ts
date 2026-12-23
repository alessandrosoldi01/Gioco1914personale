import { addProtocol, Map as MapLibre, setWorkerUrl, type CameraOptions } from 'maplibre-gl';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { lowerPixelRatio, summarizeFrames, type FrameSummary } from './frames';
import { openLibrary } from './library';
import { createStyle } from './style';

export const GLOBE: CameraOptions = { center: [14, 40], zoom: 1.12, pitch: 0, bearing: 0 };
/** From Tolmino, looking up the Isonzo towards Monte Nero. */
export const ISONZO: CameraOptions = { center: [13.69, 46.215], zoom: 12.3, pitch: 74, bearing: -28 };

const FLIGHT_MS = 9000;
const MAX_PIXEL_RATIO = 2;
/** Below this rate a flight lowers the drawing resolution for the next one. */
const SLOW_FPS = 40;

export interface FlightReport extends FrameSummary {
  /** Zoom level where the flight was slowest. */
  slowestZoom: number;
}

export interface World {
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
    async travel(to) {
      const times: number[] = [];
      const zooms: number[] = [];
      let frame = requestAnimationFrame(function record(now) {
        times.push(now);
        zooms.push(map.getZoom());
        frame = requestAnimationFrame(record);
      });
      const arrived = map.once('moveend');
      map.flyTo({ ...(to === 'isonzo' ? ISONZO : GLOBE), duration: FLIGHT_MS, curve: 1.3 });
      await arrived;
      cancelAnimationFrame(frame);
      const summary = summarizeFrames(times);
      if (summary && summary.average < SLOW_FPS && ratio > 1) {
        ratio = lowerPixelRatio(ratio);
        map.setPixelRatio(ratio);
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
