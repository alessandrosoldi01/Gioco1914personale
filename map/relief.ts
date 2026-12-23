import { decodeAll, encodeInto, enlarge } from './terrarium';

const SIZE = 512;
const MIN_ZOOM = 4;
const PARENTS_IN_MEMORY = 6;

export type ReadTile = (z: number, x: number, y: number) => Promise<ArrayBuffer | undefined>;

/**
 * One continuous height source. Where detail stops, the nearest coarser tile is
 * enlarged, so the ground never shows a step or a hole. Runs in the map worker.
 */
export function createRelief(read: ReadTile) {
  const parents = new Map<string, Promise<Float32Array>>();

  const heightsOf = (key: string, data: ArrayBuffer) => {
    const heights = parents.get(key) ?? pixelsOf(data).then(decodeAll);
    parents.delete(key);
    parents.set(key, heights);
    if (parents.size > PARENTS_IN_MEMORY) parents.delete(parents.keys().next().value!);
    return heights;
  };

  let flat: ImageData | undefined;
  const flatTile = () => {
    if (!flat) {
      flat = new ImageData(SIZE, SIZE);
      for (let i = 0; i < flat.data.length; i += 4) encodeInto(flat.data, i, 0);
    }
    return createImageBitmap(flat);
  };

  return async (z: number, x: number, y: number): Promise<ArrayBuffer | ImageBitmap> => {
    for (let up = 0; z - up >= MIN_ZOOM; up++) {
      const px = x >> up;
      const py = y >> up;
      const data = await read(z - up, px, py);
      if (!data) continue;
      if (up === 0) return data;
      const heights = await heightsOf(`${z - up}/${px}/${py}`, data);
      const span = SIZE >> up;
      const pixels = enlarge(heights, SIZE, (x - (px << up)) * span, (y - (py << up)) * span, span);
      return createImageBitmap(new ImageData(pixels, SIZE, SIZE));
    }
    return flatTile();
  };
}

async function pixelsOf(data: ArrayBuffer): Promise<Uint8ClampedArray> {
  const bitmap = await createImageBitmap(new Blob([data], { type: 'image/webp' }), {
    colorSpaceConversion: 'none',
    premultiplyAlpha: 'none',
  });
  const context = new OffscreenCanvas(SIZE, SIZE).getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('2D canvas unavailable');
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  return context.getImageData(0, 0, SIZE, SIZE).data;
}
