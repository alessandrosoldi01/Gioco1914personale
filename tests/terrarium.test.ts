import { expect, test } from 'vitest';
import { decode, decodeAll, encodeInto, enlarge } from '../map/terrarium';

test('heights survive encoding', () => {
  const px = new Uint8ClampedArray(4);
  for (const metres of [-12, 0, 0.5, 255, 256, 2244.25, 8848]) {
    encodeInto(px, 0, metres);
    expect(decode(px[0]!, px[1]!, px[2]!)).toBeCloseTo(metres, 2);
  }
});

test('enlarging interpolates heights across a colour boundary without spikes', () => {
  const size = 8;
  const source = new Uint8ClampedArray(size * size * 4);
  // A slope crossing 256 m, where the green channel wraps around.
  for (let i = 0; i < size * size; i++) encodeInto(source, i * 4, 250 + (i % size) * 2);
  const out = enlarge(decodeAll(source), size, 0, 0, 4);
  const row = Array.from({ length: size }, (_, x) => decode(out[x * 4]!, out[x * 4 + 1]!, out[x * 4 + 2]!));
  for (let x = 1; x < size; x++) {
    expect(row[x]! - row[x - 1]!).toBeGreaterThanOrEqual(0);
    expect(row[x]! - row[x - 1]!).toBeLessThanOrEqual(1.01);
  }
});
