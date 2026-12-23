/** Map archives with size and content version, filled in by vite.config.ts. */
export interface MapFile {
  name: string;
  size: number;
  version: string;
}

declare const __MAP_FILES__: MapFile[];

export const MAP_FILES = __MAP_FILES__;
