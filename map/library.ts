import type { AddProtocolAction } from 'maplibre-gl';
import { MAP_FILES } from './files';
import type { Answer, Question } from './messages';
import MapWorker from './worker?worker';

type Ask = Question extends infer Q ? (Q extends Question ? Omit<Q, 'id'> : never) : never;

interface Pending {
  resolve(value: never): void;
  reject(error: Error): void;
  progress?(bytes: number): void;
}

export const LIBRARY_BYTES = MAP_FILES.reduce((sum, file) => sum + file.size, 0);

/** The drawing side of the map worker. */
export function openLibrary(base: string) {
  const worker = new MapWorker({ name: base });
  const pending = new Map<number, Pending>();
  let next = 0;

  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    const entry = pending.get(data.id);
    if (!entry) return;
    if ('progress' in data) return entry.progress?.(data.progress);
    pending.delete(data.id);
    if ('error' in data) entry.reject(new Error(data.error));
    else entry.resolve(data.value as never);
  };
  worker.onerror = () => {
    for (const { reject } of pending.values()) reject(new Error('Map worker failed'));
    pending.clear();
  };

  function ask<T>(question: Ask, signal?: AbortSignal, progress?: (bytes: number) => void): Promise<T> {
    const id = next++;
    return new Promise<T>((resolve, reject) => {
      pending.set(id, { resolve, reject, progress });
      worker.postMessage({ ...question, id });
      signal?.addEventListener('abort', () => {
        if (!pending.delete(id)) return;
        worker.postMessage({ cancel: id });
        reject(new DOMException('Aborted', 'AbortError'));
      });
    });
  }

  const protocol: AddProtocolAction = async ({ url }, { signal }) => {
    const [archive, z, x, y] = url.replace('maps://', '').split('/') as [string, string, string, string];
    const data = await ask<ArrayBuffer | ImageBitmap>({ kind: 'tile', archive, z: +z, x: +x, y: +y }, signal);
    return { data };
  };

  return {
    protocol,
    storedBytes: () => ask<number>({ kind: 'stored' }),
    async download(progress: (bytes: number) => void) {
      // Ask Safari not to evict the maps; a refusal is not an error.
      await navigator.storage?.persist?.().catch(() => false);
      return ask<number>({ kind: 'download' }, undefined, progress);
    },
    close: () => worker.terminate(),
  };
}

export type Library = ReturnType<typeof openLibrary>;
