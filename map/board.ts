import type { Feature, FeatureCollection, LineString, MultiLineString, MultiPolygon, Polygon } from 'geojson';
import { type GeoJSONSource, Map as MapLibre, Marker, type MapMouseEvent } from 'maplibre-gl';
import { pencilArrow } from './pencil';
import { LABEL_FONT } from './style';

export interface BoardMarker {
  region: string;
  /** Picture of the troops; without it only the number shows. */
  image: string | null;
  label: string;
  /** Read aloud instead of the bare number. */
  title: string;
  side: 'own' | 'ally' | 'enemy' | 'neutral';
}

export interface BoardView {
  /** Colour of whoever holds each region; regions left out stay bare. */
  fills: Record<string, string>;
  names: Record<string, string>;
  selected: string | null;
  move: string[];
  attack: string[];
  arrows: { from: string; to: string; kind: 'attack' | 'move' | 'feint' }[];
  markers: BoardMarker[];
  /** Whether two bordering regions are at war with each other. */
  front(a: string, b: string): boolean;
}

export interface Board {
  /** Starts the game view above a theatre of war. */
  open(center: [number, number], zoom: number, tap: (region: string | null) => void): Promise<void>;
  show(view: BoardView): void;
  /** `covered` is how much of the map a panel hides at the bottom, in pixels. */
  focus(region: string, covered: number): void;
  close(): void;
}

type Region = Feature<MultiPolygon | Polygon, { id: string; anchor: [number, number] }>;
type Edge = Feature<MultiLineString, { a: string; b: string }>;
interface Shapes {
  regions: Region[];
  edges: Edge[];
}

/** The game looks at the map slightly from the south, so that the figures stand on it. */
const TILT = 32;
/** Arrows are as wide as this share of their length. */
const ARROW_WIDTH = 0.3;
/** Map decorations that would clutter the game. */
const HIDDEN_IN_GAME = ['sky-and-sea', 'names-battles', 'names-countries', 'names-cities', 'border-tint'];
const LAYERS = ['region-fill', 'region-line', 'front', 'region-name', 'region-target', 'region-selected', 'order-arrow', 'order-edge', 'order-march'];
const empty = (): FeatureCollection => ({ type: 'FeatureCollection', features: [] });

function addLayers(map: MapLibre) {
  map.addSource('board', { type: 'geojson', data: empty(), tolerance: 0.2 });
  map.addSource('orders', { type: 'geojson', data: empty() });
  map.addSource('front', { type: 'geojson', data: empty() });
  map.addSource('region-names', { type: 'geojson', data: empty() });
  const below = 'border-line';
  map.addLayer({ id: 'region-fill', type: 'fill', source: 'board', paint: { 'fill-color': ['get', 'color'], 'fill-opacity': 0.5 } }, below);
  map.addLayer({ id: 'region-line', type: 'line', source: 'board', paint: { 'line-color': '#e3e9e1', 'line-width': 0.8, 'line-opacity': 0.4 } }, below);
  // The front, in the red pencil of a staff map with a light edge under it.
  map.addLayer({
    id: 'front', type: 'line', source: 'front', layout: { 'line-join': 'round', 'line-cap': 'round' },
    paint: { 'line-color': '#ff4a36', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2.5, 7, 6] },
  });
  map.addLayer({
    id: 'region-name', type: 'symbol', source: 'region-names', minzoom: 5.3,
    layout: { 'text-field': ['get', 'name'], 'text-font': [LABEL_FONT], 'text-size': 13, 'text-offset': [0, 1.5], 'text-anchor': 'top', 'text-max-width': 7 },
    paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(14, 22, 26, 0.9)', 'text-halo-width': 1.3 },
  });
  map.addLayer({
    id: 'region-target', type: 'line', source: 'board', filter: ['!=', ['get', 'target'], ''],
    paint: { 'line-color': ['match', ['get', 'target'], 'attack', '#ff6a58', '#7fb2ff'], 'line-width': 3, 'line-dasharray': [2, 1] },
  });
  map.addLayer({
    id: 'region-selected', type: 'line', source: 'board', filter: ['==', ['get', 'selected'], true],
    paint: { 'line-color': '#ffffff', 'line-width': 3.5 },
  });
  map.addLayer({
    id: 'order-arrow', type: 'fill', source: 'orders', filter: ['==', ['geometry-type'], 'Polygon'],
    paint: { 'fill-color': '#2a62c4', 'fill-opacity': 0.85 },
  });
  map.addLayer({
    id: 'order-edge', type: 'line', source: 'orders', filter: ['all', ['==', ['geometry-type'], 'LineString'], ['!', ['has', 'kind']]],
    paint: { 'line-color': '#e3e9e1', 'line-width': 1.2 },
  });
  map.addLayer({
    id: 'order-march', type: 'line', source: 'orders', filter: ['has', 'kind'],
    paint: { 'line-color': ['match', ['get', 'kind'], 'feint', '#ffd27a', '#9cc4ff'], 'line-width': 3, 'line-dasharray': [1.5, 1.5] },
  });
}

export function createBoard(map: MapLibre, url: string): Board {
  let shapes: Shapes | null = null;
  let markers: Marker[] = [];
  let onTap: ((region: string | null) => void) | null = null;
  const anchor = (id: string) => shapes!.regions.find((feature) => feature.properties.id === id)!.properties.anchor;

  const click = (event: MapMouseEvent) => {
    const [hit] = map.queryRenderedFeatures(event.point, { layers: ['region-fill'] });
    onTap?.((hit?.properties.id as string | undefined) ?? null);
  };
  /** Figures grow as the map comes closer, so that armies side by side stay apart. */
  const scaleFigures = () =>
    map.getContainer().style.setProperty('--figure', `${Math.round(Math.min(76, Math.max(30, 34 + (map.getZoom() - 4.8) * 19)))}px`);
  const clearMarkers = () => {
    markers.forEach((marker) => marker.remove());
    markers = [];
  };
  const visible = (ids: string[], shown: boolean) => {
    for (const id of ids) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', shown ? 'visible' : 'none');
  };

  // Every tap redraws the board: only what changed goes back to the map, to keep the phone quick.
  const sent = new Map<string, string>();
  const put = (id: string, features: Feature[], signature: string) => {
    if (sent.get(id) === signature) return;
    sent.set(id, signature);
    map.getSource<GeoJSONSource>(id)!.setData({ type: 'FeatureCollection', features });
  };

  return {
    async open(center, zoom, tap) {
      if (!shapes) {
        const response = await fetch(url);
        if (!response.ok) throw new Error(`regions: ${response.status}`);
        const { features } = (await response.json()) as FeatureCollection;
        shapes = {
          regions: features.filter((feature) => feature.properties!.id) as Region[],
          edges: features.filter((feature) => feature.properties!.a) as Edge[],
        };
      }
      if (!map.getSource('board')) addLayers(map);
      if (!onTap) {
        map.on('click', click);
        map.on('zoom', scaleFigures);
        scaleFigures();
      }
      onTap = tap;
      visible(LAYERS, true);
      visible(HIDDEN_IN_GAME, false);
      map.easeTo({ center, zoom, pitch: TILT, bearing: 0, duration: 1800 });
    },
    show(view) {
      if (!shapes || !map.getSource('board')) return;
      const features = shapes.regions
        .filter((feature) => feature.properties.id in view.fills)
        .map((feature) => {
          const { id } = feature.properties;
          return {
            ...feature,
            properties: {
              id,
              color: view.fills[id],
              selected: view.selected === id,
              target: view.attack.includes(id) ? 'attack' : view.move.includes(id) ? 'move' : '',
            },
          };
        });
      put('board', features, JSON.stringify(features.map((feature) => feature.properties)));

      const front = shapes.edges.filter(({ properties }) => view.front(properties.a, properties.b));
      put('front', front, JSON.stringify(front.map((edge) => edge.properties)));
      const names = shapes.regions.map(
        ({ properties }): Feature => ({
          type: 'Feature',
          properties: { name: view.names[properties.id] },
          geometry: { type: 'Point', coordinates: properties.anchor },
        }),
      );
      put('region-names', names, JSON.stringify(view.names));

      const orders: Feature<LineString | Polygon>[] = [];
      for (const { from, to, kind } of view.arrows) {
        const [a, b] = [anchor(from), anchor(to)];
        const at = (t: number): [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const length = Math.hypot((b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), b[1] - a[1]) * 111;
        if (kind === 'attack') orders.push(...(pencilArrow([at(0), at(0.45), at(0.88)], length * ARROW_WIDTH, 1).features as Feature<LineString | Polygon>[]));
        else orders.push({ type: 'Feature', properties: { kind }, geometry: { type: 'LineString', coordinates: [at(0.15), at(0.85)] } });
      }
      put('orders', orders, JSON.stringify(view.arrows));

      const signature = JSON.stringify(view.markers);
      if (markers.length && sent.get('markers') === signature) return;
      sent.set('markers', signature);
      clearMarkers();
      const inRegion = new Map<string, number>();
      // From north to south: who stands closer covers who stands behind.
      for (const item of [...view.markers].sort((a, b) => anchor(b.region)[1] - anchor(a.region)[1])) {
        const element = document.createElement('button');
        element.className = `army ${item.side}`;
        if (item.image) {
          const picture = document.createElement('img');
          picture.src = item.image;
          picture.alt = '';
          element.append(picture);
        }
        element.append(item.label);
        element.setAttribute('aria-label', item.title);
        element.addEventListener('click', (event) => {
          event.stopPropagation();
          onTap?.(item.region);
        });
        const stacked = inRegion.get(item.region) ?? 0;
        inRegion.set(item.region, stacked + 1);
        markers.push(new Marker({ element, anchor: 'bottom', offset: [stacked * 30, 14 + stacked * 8] }).setLngLat(anchor(item.region)).addTo(map));
      }
    },
    focus(region, covered) {
      if (shapes) map.easeTo({ center: anchor(region), zoom: Math.max(map.getZoom(), 5.4), offset: [0, -covered / 2], duration: 700 });
    },
    close() {
      clearMarkers();
      if (onTap) {
        map.off('click', click);
        map.off('zoom', scaleFigures);
      }
      onTap = null;
      if (!map.getSource('board')) return;
      visible(LAYERS, false);
      visible(HIDDEN_IN_GAME, true);
    },
  };
}
