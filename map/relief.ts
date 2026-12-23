import type { RequestParameters } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import { encodeInto, enlarge } from './terrarium';

const SIZE = 512;
const MIN_ZOOM = 4;

/**
 * One continuous height source made of two archives. Where the detailed one stops,
 * the coarser tile is enlarged, so the ground never shows a step or a hole.
 */
export function createReliefProtocol(base: string) {
  const isonzo = new PMTiles(`${base}relief-isonzo.pmtiles`);
  const europe = new PMTiles(`${base}relief.pmtiles`);

  const read = async (z: number, x: number, y: number, signal: AbortSignal) => {
    const archive = z >= 8 ? isonzo : europe;
    return (await archive.getZxy(z, x, y, signal))?.data;
  };

  let flat: ImageData | undefined;
  const flatTile = () => {
    if (!flat) {
      flat = new ImageData(SIZE, SIZE);
      for (let i = 0; i < flat.data.length; i += 4) encodeInto(flat.data, i, 0);
    }
    return createImageBitmap(flat);
  };

  return async (params: RequestParameters, abort: AbortController) => {
    const [z, x, y] = params.url.replace('relief://', '').split('/').map(Number) as [number, number, number];
    for (let up = 0; z - up >= MIN_ZOOM; up++) {
      const data = await read(z - up, x >> up, y >> up, abort.signal);
      if (!data) continue;
      if (up === 0) return { data };
      const span = SIZE >> up;
      const pixels = await pixelsOf(data);
      const left = (x - ((x >> up) << up)) * span;
      const top = (y - ((y >> up) << up)) * span;
      const image = new ImageData(enlarge(pixels, SIZE, left, top, span), SIZE, SIZE);
      return { data: await createImageBitmap(image) };
    }
    return { data: await flatTile() };
  };
}

async function pixelsOf(data: ArrayBuffer): Promise<Uint8ClampedArray> {
  const bitmap = await createImageBitmap(new Blob([data], { type: 'image/webp' }), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('2D canvas unavailable');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return context.getImageData(0, 0, SIZE, SIZE).data;
}
