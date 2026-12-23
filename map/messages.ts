export type Question =
  | { id: number; kind: 'tile'; archive: string; z: number; x: number; y: number }
  | { id: number; kind: 'stored' }
  | { id: number; kind: 'download' };

export type Answer =
  | { id: number; value: ArrayBuffer | ImageBitmap | number }
  | { id: number; progress: number }
  | { id: number; error: string };
