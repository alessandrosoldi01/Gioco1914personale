import type { StyleSpecification } from 'maplibre-gl';

/** Zoom-dependent opacity ramp. */
const fade = (from: number, to: number, max = 1) =>
  ['interpolate', ['linear'], ['zoom'], from, 0, to, max] as unknown as number;

export function createStyle(base: string): StyleSpecification {
  const raster = (file: string, minzoom: number, maxzoom: number) => ({
    type: 'raster' as const,
    url: `pmtiles://${base}${file}`,
    tileSize: 512,
    minzoom,
    maxzoom,
  });
  return {
    version: 8,
    projection: { type: 'globe' },
    sources: {
      world: raster('world.pmtiles', 0, 5),
      europe: raster('europe.pmtiles', 6, 7),
      ground: raster('ground.pmtiles', 8, 10),
      isonzo: raster('ground-isonzo.pmtiles', 11, 12),
      relief: {
        type: 'raster-dem',
        tiles: ['relief://{z}/{x}/{y}'],
        tileSize: 512,
        maxzoom: 11,
        encoding: 'terrarium',
      },
      borders: { type: 'geojson', data: `${base}borders.json`, tolerance: 0.3 },
    },
    terrain: { source: 'relief', exaggeration: 1.35 },
    sky: {
      'sky-color': '#7fa6c4',
      'horizon-color': '#d9e2df',
      'fog-color': '#c3d0d0',
      'fog-ground-blend': 0.72,
      'horizon-fog-blend': 0.6,
      'sky-horizon-blend': 0.7,
      'atmosphere-blend': ['interpolate', ['linear'], ['zoom'], 0, 1, 6, 0.9, 9, 0],
    },
    layers: [
      { id: 'sea', type: 'background', paint: { 'background-color': '#0b2233' } },
      { id: 'world', type: 'raster', source: 'world', paint: { 'raster-fade-duration': 150 } },
      {
        id: 'europe',
        type: 'raster',
        source: 'europe',
        minzoom: 5,
        paint: { 'raster-opacity': fade(5.2, 6.2), 'raster-fade-duration': 150 },
      },
      {
        id: 'ground',
        type: 'raster',
        source: 'ground',
        minzoom: 7,
        paint: { 'raster-opacity': fade(7.2, 9), 'raster-fade-duration': 150 },
      },
      {
        id: 'isonzo',
        type: 'raster',
        source: 'isonzo',
        minzoom: 10,
        paint: { 'raster-opacity': fade(10.2, 11), 'raster-fade-duration': 150 },
      },
      {
        id: 'border-tint',
        type: 'line',
        source: 'borders',
        filter: ['==', ['get', 'kind'], 'tint'],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': ['get', 'color'],
          'line-width': ['interpolate', ['exponential', 1.5], ['zoom'], 2, 3, 6, 14, 12, 46],
          'line-offset': ['interpolate', ['exponential', 1.5], ['zoom'], 2, -1.5, 6, -7, 12, -23],
          'line-blur': ['interpolate', ['exponential', 1.5], ['zoom'], 2, 2, 6, 10, 12, 34],
          'line-opacity': 0.6,
        },
      },
      {
        id: 'border-line',
        type: 'line',
        source: 'borders',
        filter: ['==', ['get', 'kind'], 'line'],
        layout: { 'line-join': 'round' },
        paint: {
          'line-color': '#f3f1e4',
          'line-width': ['interpolate', ['linear'], ['zoom'], 2, 0.6, 6, 1.4, 12, 3],
          'line-opacity': 0.9,
        },
      },
    ],
  };
}
