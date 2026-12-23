import type { RangeResponse, Source } from 'pmtiles';
import type { MapFile } from './files';

/** Files are kept in pieces, so an interrupted download resumes where it stopped. */
export const PIECE = 2 * 1024 * 1024;
const PARALLEL = 3;
const PIECES_IN_MEMORY = 8;

export interface PieceStorage {
  get(key: string): Promise<ArrayBuffer | undefined>;
  put(key: string, data: ArrayBuffer): Promise<void>;
  keys(): Promise<string[]>;
  remove(key: string): Promise<void>;
}

export type FetchRange = (file: MapFile, start: number, length: number, signal?: AbortSignal) => Promise<ArrayBuffer>;

const keyOf = (file: MapFile, piece: number) => `${file.name}@${file.version}#${piece}`;
const pieceCount = (file: MapFile) => Math.ceil(file.size / PIECE);
const pieceLength = (file: MapFile, piece: number) => Math.min(PIECE, file.size - piece * PIECE);

export function rangeFetcher(base: string): FetchRange {
  return async (file, start, length, signal) => {
    const response = await fetch(`${base}${file.name}?v=${file.version}`, {
      headers: { Range: `bytes=${start}-${start + length - 1}` },
      signal,
    });
    if (response.status !== 206) throw new Error(`${file.name}: unexpected status ${response.status}`);
    return response.arrayBuffer();
  };
}

/** A map archive read from the phone when its pieces are there, from the network otherwise. */
export class StoredSource implements Source {
  private recent = new Map<number, ArrayBuffer>();

  constructor(
    private file: MapFile,
    private storage: PieceStorage,
    private fetchRange: FetchRange,
  ) {}

  getKey() {
    return keyOf(this.file, 0);
  }

  async getBytes(offset: number, length: number, signal?: AbortSignal): Promise<RangeResponse> {
    const size = Math.min(length, this.file.size - offset);
    const first = Math.floor(offset / PIECE);
    const last = Math.floor((offset + size - 1) / PIECE);
    const out = new Uint8Array(size);
    for (let piece = first; piece <= last; piece++) {
      const data = await this.piece(piece);
      if (!data) return { data: await this.fetchRange(this.file, offset, size, signal) };
      const start = piece * PIECE;
      const from = Math.max(offset, start) - start;
      const to = Math.min(offset + size, start + data.byteLength) - start;
      out.set(new Uint8Array(data, from, to - from), start + from - offset);
    }
    return { data: out.buffer };
  }

  private async piece(index: number) {
    let data = this.recent.get(index);
    this.recent.delete(index);
    data ??= await this.storage.get(keyOf(this.file, index)).catch(() => undefined);
    if (!data) return undefined;
    this.recent.set(index, data);
    if (this.recent.size > PIECES_IN_MEMORY) this.recent.delete(this.recent.keys().next().value!);
    return data;
  }
}

/** Bytes of the current version already on the phone. */
export async function storedBytes(files: readonly MapFile[], storage: PieceStorage): Promise<number> {
  const have = new Set(await storage.keys());
  let bytes = 0;
  for (const file of files) {
    for (let i = 0; i < pieceCount(file); i++) if (have.has(keyOf(file, i))) bytes += pieceLength(file, i);
  }
  return bytes;
}

/** Fetch every missing piece, then drop pieces of older versions. */
export async function download(
  files: readonly MapFile[],
  storage: PieceStorage,
  fetchRange: FetchRange,
  onProgress: (bytes: number) => void,
): Promise<void> {
  const have = new Set(await storage.keys());
  const wanted = files.flatMap((file) => Array.from({ length: pieceCount(file) }, (_, piece) => ({ file, piece })));
  const missing = wanted.filter(({ file, piece }) => !have.has(keyOf(file, piece)));
  let bytes = await storedBytes(files, storage);
  onProgress(bytes);

  let stopped = false;
  const work = async () => {
    for (let job = missing.shift(); job && !stopped; job = missing.shift()) {
      const { file, piece } = job;
      const length = pieceLength(file, piece);
      const data = await fetchRange(file, piece * PIECE, length);
      if (data.byteLength !== length) throw new Error(`${file.name}: incomplete piece ${piece}`);
      await storage.put(keyOf(file, piece), data);
      bytes += length;
      onProgress(bytes);
    }
  };
  try {
    await Promise.all(Array.from({ length: PARALLEL }, work));
  } catch (error) {
    stopped = true;
    throw error;
  }

  const current = new Set(wanted.map(({ file, piece }) => keyOf(file, piece)));
  for (const key of have) if (!current.has(key)) await storage.remove(key);
}
