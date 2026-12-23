/// <reference lib="webworker" />
import { PMTiles } from 'pmtiles';
import { MAP_FILES } from './files';
import { openPieceStorage } from './indexed-db';
import type { Answer, Question } from './messages';
import { createRelief } from './relief';
import { download, rangeFetcher, storedBytes, StoredSource } from './store';

/** Reads, prepares and downloads map data away from the thread that draws. */
declare const self: DedicatedWorkerGlobalScope;

const storage = openPieceStorage();
const fetchRange = rangeFetcher(self.name); // the worker is named after the maps folder
const archives = new Map(
  MAP_FILES.map((file) => [file.name, new PMTiles(new StoredSource(file, storage, fetchRange))]),
);
const cancelled = new Set<number>();

const read = async (archive: string, z: number, x: number, y: number) =>
  (await archives.get(`${archive}.pmtiles`)!.getZxy(z, x, y))?.data;
const relief = createRelief((z, x, y) => read(z >= 8 ? 'relief-isonzo' : 'relief', z, x, y));

async function answer(question: Question): Promise<ArrayBuffer | ImageBitmap | number> {
  switch (question.kind) {
    case 'tile': {
      const { archive, z, x, y } = question;
      if (archive === 'heights') return relief(z, x, y);
      return (await read(archive, z, x, y)) ?? createImageBitmap(new ImageData(1, 1));
    }
    case 'stored':
      return storedBytes(MAP_FILES, storage);
    case 'download':
      await download(MAP_FILES, storage, fetchRange, (bytes) => send({ id: question.id, progress: bytes }));
      return storedBytes(MAP_FILES, storage);
  }
}

function send(message: Answer, transfer: Transferable[] = []) {
  self.postMessage(message, transfer);
}

self.onmessage = async ({ data }: MessageEvent<Question | { cancel: number }>) => {
  if ('cancel' in data) {
    cancelled.add(data.cancel);
    return;
  }
  // Let a cancellation already in the queue arrive before starting the work.
  await new Promise((resolve) => setTimeout(resolve));
  if (cancelled.delete(data.id)) return;
  try {
    const value = await answer(data);
    if (cancelled.delete(data.id)) return;
    send({ id: data.id, value }, typeof value === 'number' ? [] : [value]);
  } catch (error) {
    cancelled.delete(data.id);
    send({ id: data.id, error: String(error) });
  }
};
