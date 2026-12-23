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

export function decodeAll(pixels: Uint8ClampedArray): Float32Array {
  const heights = new Float32Array(pixels.length / 4);
  for (let i = 0, p = 0; i < heights.length; i++, p += 4) {
    heights[i] = decode(pixels[p]!, pixels[p + 1]!, pixels[p + 2]!);
  }
  return heights;
}

/**
 * Enlarge one square part of a height tile back to full size.
 * Heights are interpolated as numbers: blending the encoded colours would create spikes.
 */
export function enlarge(
  heights: Float32Array,
  size: number,
  left: number,
  top: number,
  span: number,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(size * size * 4);
  const scale = span / size;
  const clamp = (v: number) => Math.min(size - 1, Math.max(0, v));
  for (let y = 0; y < size; y++) {
    const sy = top + (y + 0.5) * scale - 0.5;
    const y0 = Math.floor(sy);
    const fy = sy - y0;
    const upperRow = clamp(y0) * size;
    const lowerRow = clamp(y0 + 1) * size;
    for (let x = 0; x < size; x++) {
      const sx = left + (x + 0.5) * scale - 0.5;
      const x0 = Math.floor(sx);
      const fx = sx - x0;
      const a = clamp(x0);
      const b = clamp(x0 + 1);
      const upper = heights[upperRow + a]! * (1 - fx) + heights[upperRow + b]! * fx;
      const lower = heights[lowerRow + a]! * (1 - fx) + heights[lowerRow + b]! * fx;
      encodeInto(out, (y * size + x) * 4, upper * (1 - fy) + lower * fy);
    }
  }
  return out;
}
