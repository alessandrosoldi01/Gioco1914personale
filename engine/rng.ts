/**
 * Repeatable chance. A roll depends only on the campaign seed and on what it is for,
 * never on how many rolls came before, so reloading cannot change a result.
 */
export function roll(seed: number, key: string): number {
  let h = 0x811c9dc5 ^ seed;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 0x01000193);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
