import type { FeatureCollection, Point } from 'geojson';
import type { ExpressionSpecification, LayerSpecification, StyleSpecification } from 'maplibre-gl';
import places from '../data/places.json';

export const LABEL_FONT = 'Old Standard TT';

type Bounds = [west: number, south: number, east: number, north: number];
const WORLD: Bounds = [-180, -85.05, 180, 85.05];

/** Zoom-dependent opacity ramp. */
const fade = (from: number, to: number, max = 1) =>
  ['interpolate', ['linear'], ['zoom'], from, 0, to, max] as unknown as number;

type PlaceKind = keyof typeof places;

/** Zoom at which ranks 1, 2, 3 and 4 appear. */
const RANKS: Record<PlaceKind, [number, number, number, number]> = {
  countries: [1.6, 2.3, 3.4, 4.6],
  cities: [4, 5, 6, 6],
  towns: [8.6, 9.6, 11, 11],
  peaks: [9, 10, 11, 11],
  battles: [3.6, 5, 6.2, 6.2],
};

const PLACES: FeatureCollection<Point> = {
  type: 'FeatureCollection',
  features: Object.entries(places).flatMap(([kind, rows]) =>
    (rows as (string | number)[][]).map(([name, lon, lat, rank, note]) => ({
      type: 'Feature' as const,
      properties: kind === 'battles' ? { kind, name, rank, years: note } : { kind, name, rank },
      geometry: { type: 'Point' as const, coordinates: [lon as number, lat as number] },
    })),
  ),
};

/** Lettering in the manner of a printed atlas: ink with a paper edge. */
function names(
  kind: PlaceKind,
  zooms: [from: number, to: number],
  size: unknown,
  layout: object = {},
  paint: object = {},
): LayerSpecification {
  return {
    id: `names-${kind}`,
    type: 'symbol',
    source: 'places',
    filter: ['all', ['==', ['get', 'kind'], kind], byRank(...RANKS[kind])],
    minzoom: zooms[0],
    maxzoom: zooms[1],
    layout: {
      'text-field': ['get', 'name'],
      'text-font': [LABEL_FONT],
      'text-size': size as ExpressionSpecification,
      'symbol-sort-key': ['get', 'rank'],
      'text-padding': 6,
      ...layout,
    },
    paint: { 'text-color': '#f4f2e6', 'text-halo-color': 'rgba(14, 22, 26, 0.85)', 'text-halo-width': 1.3, ...paint },
  };
}

/** Lesser places appear as the camera comes closer. */
const byRank = (first: number, second: number, third: number, fourth = third): ExpressionSpecification => [
  'step', ['zoom'], ['<=', ['get', 'rank'], 0],
  first, ['<=', ['get', 'rank'], 1],
  second, ['<=', ['get', 'rank'], 2],
  third, ['<=', ['get', 'rank'], 3],
  fourth + 0.001, true,
] as unknown as ExpressionSpecification;

const DOT = { 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.5, 'text-justify': 'auto' };

export function createStyle(base: string): StyleSpecification {
  const raster = (archive: string, minzoom: number, maxzoom: number, bounds: Bounds = WORLD) => ({
    type: 'raster' as const,
    tiles: [`maps://${archive}/{z}/{x}/{y}`],
    tileSize: 512,
    minzoom,
    maxzoom,
    bounds,
  });
  return {
    version: 8,
    projection: { type: 'globe' },
    sources: {
      world: raster('world', 0, 5),
      europe: raster('europe', 6, 7, [-12, 33, 46, 63]),
      ground: raster('ground', 8, 10, [12.35, 45.35, 14.45, 46.8]),
      valley: { ...raster('ground-valley', 13, 13, [13.52, 46.1, 13.8, 46.35]), tileSize: 256 },
      places: { type: 'geojson', data: PLACES },
      arrow: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      isonzo: raster('ground-isonzo', 11, 12, [13.2, 45.72, 13.88, 46.42]),
      relief: {
        type: 'raster-dem',
        tiles: ['maps://heights/{z}/{x}/{y}'],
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
        id: 'valley',
        type: 'raster',
        source: 'valley',
        minzoom: 11,
        paint: { 'raster-opacity': fade(11.2, 11.9), 'raster-fade-duration': 150 },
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
      {
        id: 'arrow',
        type: 'fill',
        source: 'arrow',
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: { 'fill-color': '#2a62c4', 'fill-opacity': 0.78, 'fill-antialias': false },
      },
      {
        id: 'arrow-edge',
        type: 'line',
        source: 'arrow',
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#e3e9e1',
          'line-width': ['interpolate', ['exponential', 2], ['zoom'], 10, 0.8, 13, 4],
          'line-opacity': 0.9,
        },
      },
      names('towns', [8.6, 24], 15, DOT),
      names('peaks', [9, 24], 14, { 'text-anchor': 'bottom', 'text-offset': [0, -0.3] }, { 'text-color': '#ffffff' }),
      names(
        'battles',
        [3.6, 11.5],
        ['interpolate', ['linear'], ['zoom'], 4, 13, 8, 17],
        {
          ...DOT,
          'text-field': ['format', ['get', 'name'], {}, '\n', {}, ['get', 'years'], { 'font-scale': 0.78 }],
          'text-radial-offset': 0.2,
        },
        { 'text-color': '#ffc9b8', 'text-halo-color': 'rgba(74, 14, 10, 0.9)' },
      ),
      names('cities', [4, 8.6], ['match', ['get', 'rank'], 1, 16, 14], DOT),
      names(
        'countries',
        [1.6, 6.4],
        ['interpolate', ['linear'], ['zoom'], 1.6, 13, 5, ['match', ['get', 'rank'], 1, 24, 18]],
        { 'text-letter-spacing': 0.12, 'text-max-width': 7 },
      ),
    ],
  };
}
