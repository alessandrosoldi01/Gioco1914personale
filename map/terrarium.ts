/** Terrarium height encoding: metres = R * 256 + G + B / 256 - 32768. */

export function decode(r: number, g: number, b: number): number {
  return r * 256 + g + b / 256 - 32768;
}

export function encodeInto(out: Uint8ClampedArray, offset: number, metres: number): void {
  const v = Math.round((metres + 32768) * 256);
  out[offset] = v >> 16;
  out[offset + 1] = (v >> 8) & 255;
  out[offset + 2] = v & 255;
  out[offset + 3] = 255;
}

/**
 * Enlarge one square part of a height tile back to full size.
 * Heights are interpolated as numbers: blending the encoded colours would create spikes.
 */
export function enlarge(
  source: Uint8ClampedArray,
  size: number,
  left: number,
  top: number,
  span: number,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(size * size * 4);
  const scale = span / size;
  const at = (x: number, y: number) => {
    const i = (Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))) * 4;
    return decode(source[i]!, source[i + 1]!, source[i + 2]!);
  };
  for (let y = 0; y < size; y++) {
    const sy = top + (y + 0.5) * scale - 0.5;
    const y0 = Math.floor(sy);
    const fy = sy - y0;
    for (let x = 0; x < size; x++) {
      const sx = left + (x + 0.5) * scale - 0.5;
      const x0 = Math.floor(sx);
      const fx = sx - x0;
      const upper = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
      const lower = at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx;
      encodeInto(out, (y * size + x) * 4, upper * (1 - fy) + lower * fy);
    }
  }
  return out;
}
