import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import type { MapFile } from '../map/files';
import { openPieceStorage } from '../map/indexed-db';
import { download, PIECE, storedBytes, StoredSource, type FetchRange, type PieceStorage } from '../map/store';

const content = new Uint8Array(PIECE * 3 + 777).map((_, i) => (i * 31 + (i >> 12)) & 255);
const file: MapFile = { name: 'a.pmtiles', size: content.length, version: 'v1' };

function memory(): PieceStorage {
  const map = new Map<string, ArrayBuffer>();
  return {
    get: async (k) => map.get(k),
    put: async (k, d) => void map.set(k, d),
    keys: async () => [...map.keys()],
    remove: async (k) => void map.delete(k),
  };
}

function network(failAfter = Infinity) {
  const calls: number[] = [];
  const fetchRange: FetchRange = async (_, start, length) => {
    if (calls.length >= failAfter) throw new Error('offline');
    calls.push(start);
    return content.slice(start, start + length).buffer;
  };
  return { calls, fetchRange };
}

test('a completed download answers any range without the network', async () => {
  const storage = memory();
  await download([file], storage, network().fetchRange, () => {});
  const source = new StoredSource(file, storage, network(0).fetchRange);
  for (const [offset, length] of [[0, 100], [PIECE - 5, 10], [PIECE - 1, PIECE + 2], [content.length - 3, 50]] as const) {
    const { data } = await source.getBytes(offset, length);
    expect(Buffer.from(data).equals(Buffer.from(content.slice(offset, offset + length)))).toBe(true);
  }
});

test('an interrupted download resumes with only the missing pieces', async () => {
  const storage = memory();
  await expect(download([file], storage, network(2).fetchRange, () => {})).rejects.toThrow('offline');
  expect(await storedBytes([file], storage)).toBe(PIECE * 2);
  const second = network();
  const progress: number[] = [];
  await download([file], storage, second.fetchRange, (b) => progress.push(b));
  expect(second.calls).toHaveLength(2);
  expect(progress[0]).toBe(PIECE * 2);
  expect(progress.at(-1)).toBe(file.size);
});

test('ranges not yet on the phone come from the network', async () => {
  const { calls, fetchRange } = network();
  const { data } = await new StoredSource(file, memory(), fetchRange).getBytes(10, 20);
  expect([...new Uint8Array(data)]).toEqual([...content.slice(10, 30)]);
  expect(calls).toEqual([10]);
});

test('a truncated answer is refused, never stored', async () => {
  const storage = memory();
  const short: FetchRange = async () => new ArrayBuffer(5);
  await expect(download([file], storage, short, () => {})).rejects.toThrow('incomplete');
  expect(await storage.keys()).toEqual([]);
});

test('a new version replaces the old one', async () => {
  const storage = memory();
  await download([file], storage, network().fetchRange, () => {});
  const next = { ...file, version: 'v2' };
  expect(await storedBytes([next], storage)).toBe(0);
  await download([next], storage, network().fetchRange, () => {});
  expect((await storage.keys()).every((k) => k.includes('@v2#'))).toBe(true);
});

test('IndexedDB storage keeps, lists and removes pieces', async () => {
  const storage = openPieceStorage();
  await storage.put('x', new Uint8Array([1, 2]).buffer);
  expect([...new Uint8Array((await storage.get('x'))!)]).toEqual([1, 2]);
  expect(await storage.keys()).toEqual(['x']);
  await storage.remove('x');
  expect(await storage.get('x')).toBeUndefined();
});
