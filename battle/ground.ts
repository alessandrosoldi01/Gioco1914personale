import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, Group, IcosahedronGeometry, InstancedMesh, LineBasicMaterial, LineSegments,
  Matrix4, Mesh, MeshLambertMaterial, Quaternion, RepeatWrapping, Vector3, Euler,
} from 'three';
import type { Terrain } from '../engine/combat';
import { box, merged, painted, piece, tube } from './figures';
import { bend, LINES, START } from './plan';
import { mix, noise, smooth } from './random';

const STEP = 0.4;
const WEST = -44;
const NORTH = -90;
const COLUMNS = 221;
const ROWS = 401;

export interface GroundLook {
  terrain: Terrain;
  /** 0 is January. */
  month: number;
  /** 0 to 3: how deep the defender has dug. */
  trench: number;
  fort: number;
  /** 0 to 1: how much earlier fighting has torn the land. */
  scars: number;
}

export type Season = 'summer' | 'autumn' | 'winter';
export const seasonOf = (month: number): Season => (month === 11 || month <= 1 ? 'winter' : month >= 9 || month === 2 ? 'autumn' : 'summer');

const GRASS: Record<Season, string> = { summer: '#767f4c', autumn: '#7c7448', winter: '#8b8a78' };
const DRY: Record<Season, string> = { summer: '#a89a58', autumn: '#8d774a', winter: '#a3a093' };
const MUD = '#6a5338';
const DEEP = '#46362a';
const ROCK = '#85827a';
const SNOW = '#cfd6da';

function grain(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const paint = canvas.getContext('2d')!;
  const image = paint.createImageData(256, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      // Fades across the edge, so that the pattern repeats without a seam.
      const fine = noise(x / 3, y / 3) * 0.5 + noise(x / 9, y / 9) * 0.5;
      const edge = Math.min(1, Math.min(x, y, 255 - x, 255 - y) / 24);
      const value = 214 + (fine - 0.5) * 82 * edge;
      image.data.set([value, value, value, 255], (y * 256 + x) * 4);
    }
  paint.putImageData(image, 0, 0);
  const texture = new CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** The battlefield: a grid of heights that trenches cut and shells keep digging. */
export class Ground {
  readonly group = new Group();
  readonly depth: number;
  private readonly heights = new Float32Array(COLUMNS * ROWS);
  private readonly colours = new Float32Array(COLUMNS * ROWS * 3);
  private readonly normals = new Float32Array(COLUMNS * ROWS * 3);
  private readonly geometry = new BufferGeometry();
  private readonly mud = new Color(MUD);

  constructor(private readonly look: GroundLook, private readonly random: () => number) {
    this.depth = [0.85, 1.2, 1.4, 1.5][Math.min(3, Math.round(look.trench))]!;
    const positions = new Float32Array(COLUMNS * ROWS * 3);
    const uvs = new Float32Array(COLUMNS * ROWS * 2);
    for (let row = 0; row < ROWS; row++)
      for (let column = 0; column < COLUMNS; column++) {
        const i = row * COLUMNS + column;
        const [x, z] = [WEST + column * STEP, NORTH + row * STEP];
        this.heights[i] = this.relief(x, z) - this.cut(x, z).depth;
        positions.set([x, this.heights[i]!, z], i * 3);
        uvs.set([x / 9, z / 9], i * 2);
      }
    const oldCraters = 18 + Math.round(look.scars * 100 + look.trench * 16);
    for (let i = 0; i < oldCraters; i++) this.dig(-40 + random() * 80, -48 + random() * 68, 0.8 + random() * 1.3);
    for (let i = 0; i < COLUMNS * ROWS; i++) {
      positions[i * 3 + 1] = this.heights[i]!;
      this.shade(i);
    }
    const index = new Uint32Array((COLUMNS - 1) * (ROWS - 1) * 6);
    let at = 0;
    for (let row = 0; row < ROWS - 1; row++)
      for (let column = 0; column < COLUMNS - 1; column++) {
        const a = row * COLUMNS + column;
        index.set([a, a + COLUMNS, a + 1, a + 1, a + COLUMNS, a + COLUMNS + 1], at);
        at += 6;
      }
    this.geometry.setAttribute('position', new BufferAttribute(positions, 3));
    this.geometry.setAttribute('normal', new BufferAttribute(this.normals, 3));
    this.geometry.setAttribute('color', new BufferAttribute(this.colours, 3));
    this.geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    this.geometry.setIndex(new BufferAttribute(index, 1));
    const mesh = new Mesh(this.geometry, new MeshLambertMaterial({ vertexColors: true, map: grain() }));
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    this.furnish();
  }

  /** Untouched land, before anyone dug. */
  private relief(x: number, z: number): number {
    const waves = (noise(x / 17 + 40, z / 17 + 40) - 0.5) * 1.6 + (noise(x / 5, z / 5) - 0.5) * 0.25;
    const climb = smooth(18, -46, z);
    if (this.look.terrain === 'plain') return waves + climb * 0.8;
    if (this.look.terrain === 'hills') return waves * 1.8 + climb * 6 + (noise(x / 22, z / 22) - 0.5) * 2.4 * climb;
    const crags = Math.abs(noise(x / 8 + 9, z / 8) - 0.5) * 5;
    return waves * 2 + climb * 13 + crags * (0.35 + climb * 0.5) + smooth(26, 44, Math.abs(x)) * 5;
  }

  /** How deep the ground is cut here, and whether it is a trench. */
  private cut(x: number, z: number): { depth: number; trench: number } {
    let depth = 0;
    let trench = 0;
    const add = (distance: number, width: number, deep: number) => {
      const inside = 1 - smooth(width, width + 0.55, distance);
      const bank = smooth(width + 0.4, width + 1, distance) * (1 - smooth(width + 1.1, width + 2.1, distance));
      depth = Math.max(depth, inside * deep) - (inside > 0 ? 0 : bank * 0.38);
      trench = Math.max(trench, inside, bank * 0.75);
    };
    add(Math.abs(z - START - bend(x)), 0.75, Math.max(1.1, this.depth));
    for (const line of LINES) add(Math.abs(z - line - bend(x)), 0.75, this.depth);
    // Winding passages join the lines of the defender once they have had time to dig.
    if (this.look.trench >= 1)
      for (const [from, to, at] of [[LINES[1], LINES[0], -9], [LINES[1], LINES[0], 13], [LINES[2], LINES[1], 3]] as const)
        if (z > from + 0.5 && z < to - 0.5 && Math.abs(x - at) < 6) add(Math.abs(x - at - Math.sin(z * 0.75) * 1.2), 0.45, this.depth * 0.85);
    return { depth: Math.max(depth, -0.4), trench };
  }

  private shade(i: number) {
    const column = i % COLUMNS;
    const row = (i - column) / COLUMNS;
    const height = (c: number, r: number) => this.heights[Math.min(ROWS - 1, Math.max(0, r)) * COLUMNS + Math.min(COLUMNS - 1, Math.max(0, c))]!;
    const [dx, dz] = [height(column - 1, row) - height(column + 1, row), height(column, row - 1) - height(column, row + 1)];
    const length = Math.hypot(dx, 2 * STEP, dz);
    this.normals.set([dx / length, (2 * STEP) / length, dz / length], i * 3);
    if (this.geometry.getAttribute('color')) return;

    const { terrain, month, scars } = this.look;
    const season = seasonOf(month);
    const [x, z] = [WEST + column * STEP, NORTH + row * STEP];
    const steep = 1 - (2 * STEP) / length;
    const colour = new Color(GRASS[season]).lerp(new Color(DRY[season]), smooth(0.35, 0.7, noise(x / 7 + 3, z / 7)));
    if (terrain === 'plain') {
      // Strips of fields that the front has cut across.
      const field = Math.floor((x * 0.9 + z * 0.35) / 13) * 7 + Math.floor((z * 0.9 - x * 0.35) / 19);
      colour.lerp(new Color(['#838a50', '#ab9a5e', '#75653f', '#78834c'][((field % 4) + 4) % 4]!), season === 'winter' ? 0.2 : 0.5);
    }
    if (terrain === 'mountain') colour.lerp(new Color(ROCK), smooth(0.03, 0.16, steep) * 0.9 + 0.1);
    const torn = smooth(0.42 - scars * 0.35 - this.look.trench * 0.06, 0.72, noise(x / 6, z / 6 + 50)) * smooth(34, 18, z) * 0.9;
    colour.lerp(this.mud, torn);
    const cover = terrain === 'mountain' ? (season === 'winter' ? 1 : season === 'autumn' ? smooth(-10, -40, z) : smooth(-34, -58, z)) : season === 'winter' ? 0.8 : 0;
    if (cover) colour.lerp(new Color(SNOW), cover * smooth(0.22, 0.05, steep) * smooth(0.2, 0.5, noise(x / 4, z / 4) + cover * 0.4));
    const { depth, trench } = this.cut(x, z);
    colour.lerp(new Color(depth > 0.3 ? DEEP : MUD), trench * (depth > 0.3 ? 0.95 : 0.8));
    this.colours.set([colour.r, colour.g, colour.b], i * 3);
  }

  at(x: number, z: number): number {
    const c = Math.min(COLUMNS - 2, Math.max(0, (x - WEST) / STEP));
    const r = Math.min(ROWS - 2, Math.max(0, (z - NORTH) / STEP));
    const [column, row] = [Math.floor(c), Math.floor(r)];
    const [u, v] = [c - column, r - row];
    const i = row * COLUMNS + column;
    const h = this.heights;
    return mix(mix(h[i]!, h[i + 1]!, u), mix(h[i + COLUMNS]!, h[i + COLUMNS + 1]!, u), v);
  }

  private dig(x: number, z: number, radius: number, touched?: (i: number) => void) {
    const reach = radius * 1.7;
    for (let row = Math.floor((z - reach - NORTH) / STEP); row <= (z + reach - NORTH) / STEP; row++)
      for (let column = Math.floor((x - reach - WEST) / STEP); column <= (x + reach - WEST) / STEP; column++) {
        if (row < 0 || column < 0 || row >= ROWS || column >= COLUMNS) continue;
        const i = row * COLUMNS + column;
        const distance = Math.hypot(WEST + column * STEP - x, NORTH + row * STEP - z) / radius;
        this.heights[i]! += distance < 1 ? -(1 - distance * distance) * radius * 0.42 : Math.max(0, 1 - Math.abs(distance - 1.2) / 0.5) * radius * 0.13;
        touched?.(i);
      }
  }

  /** A shell hole that stays for the rest of the battle. */
  crater(x: number, z: number, radius: number) {
    const position = this.geometry.getAttribute('position') as BufferAttribute;
    const changed: number[] = [];
    this.dig(x, z, radius, (i) => changed.push(i));
    if (!changed.length) return;
    const scorch = new Color(this.look.terrain === 'mountain' ? '#4d4a45' : '#3c2f24');
    for (const i of changed) {
      position.setY(i, this.heights[i]!);
      this.shade(i);
      const near = 1 - smooth(0.5, 1.6, Math.hypot(position.getX(i) - x, position.getZ(i) - z) / radius);
      for (const [channel, value] of [scorch.r, scorch.g, scorch.b].entries()) this.colours[i * 3 + channel] = mix(this.colours[i * 3 + channel]!, value, near * 0.75);
    }
    const first = Math.floor(changed[0]! / COLUMNS) * COLUMNS * 3;
    const count = (Math.floor(changed.at(-1)! / COLUMNS) + 1) * COLUMNS * 3 - first;
    for (const name of ['position', 'normal', 'color']) {
      const attribute = this.geometry.getAttribute(name) as BufferAttribute;
      attribute.addUpdateRange(first, count);
      attribute.needsUpdate = true;
    }
  }

  private scatter(geometry: BufferGeometry, places: { x: number; z: number; y?: number; turn?: [number, number, number]; size?: number }[], shadow = true) {
    if (!places.length) return;
    const mesh = new InstancedMesh(geometry, painted(), places.length);
    places.forEach(({ x, z, y = 0, turn = [0, 0, 0], size = 1 }, i) =>
      mesh.setMatrixAt(i, new Matrix4().compose(new Vector3(x, this.at(x, z) + y, z), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(size, size, size))),
    );
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    this.group.add(mesh);
  }

  /** Sandbags, wire, trees, rocks and ruins. */
  private furnish() {
    const { random, look } = this;
    const { terrain, trench, scars, fort } = look;
    const season = seasonOf(look.month);
    const winter = season === 'winter';

    const bags: { x: number; z: number; y: number; turn: [number, number, number] }[] = [];
    // The parapet faces the enemy: north for the attacker, south for the defender.
    for (const [line, side] of [[START, -1], ...LINES.map((z) => [z, 1])] as [number, number][])
      for (let x = -32; x < 32; x += 0.72)
        for (let layer = 0; layer < (trench >= 1 || line === START ? 2 : 1); layer++) {
          if (random() < 0.12 + (trench < 1 ? 0.35 : 0)) continue;
          const at = x + layer * 0.36;
          bags.push({ x: at, z: line + bend(at) + side * 1.45, y: 0.1 + layer * 0.23, turn: [0, (random() - 0.5) * 0.4, 0] });
        }
    this.scatter(merged([box(0.7, 0.24, 0.42, winter ? '#c9c5b6' : '#b39f74')]), bags);

    // Wooden lining and duckboards make the trenches readable from above.
    const planks = [START, ...LINES].flatMap((line) =>
      Array.from({ length: 62 }, (_, i) => -31 + i).map((x) => ({ x, z: line + bend(x), y: 0.05, turn: [0, (random() - 0.5) * 0.2, 0] as [number, number, number] })),
    );
    this.scatter(merged([box(0.16, 0.05, 1.1, '#8a6a43', [-0.25, 0, 0]), box(0.16, 0.05, 1.1, '#7b5d3a', [0, 0, 0]), box(0.16, 0.05, 1.1, '#8a6a43', [0.25, 0, 0])]), planks, false);

    if (trench >= 1 || fort > 0) this.wire(trench >= 2 ? 3 : 2);

    const clear = (x: number, z: number) => [START, ...LINES].every((line) => Math.abs(z - line - bend(x)) > 3.2);
    const spots = (count: number, accept: (x: number, z: number) => boolean) => {
      const list: { x: number; z: number; turn: [number, number, number]; size: number }[] = [];
      for (let tries = 0; tries < count * 8 && list.length < count; tries++) {
        const [x, z] = [-42 + random() * 84, -70 + random() * 114];
        if (clear(x, z) && accept(x, z)) list.push({ x, z, turn: [0, random() * 6, 0], size: 0.75 + random() * 0.6 });
      }
      return list;
    };
    const wood = (x: number, z: number) => noise(x / 10 + 70, z / 10) > 0.56;
    const between = (z: number) => z < START && z > LINES[2];
    const leaf = season === 'summer' ? '#5a7038' : season === 'autumn' ? '#9a6a30' : '#dfe4e4';
    const conifer = merged([
      tube(0.1, 0.16, 1, '#5b4531', [0, 0.5, 0], undefined, 5),
      piece(new ConeGeometry(1.05, 1.8, 7), '#3f5a3a', { at: [0, 1.7, 0] }),
      piece(new ConeGeometry(0.75, 1.5, 7), winter ? SNOW : '#47643f', { at: [0, 2.7, 0] }),
    ]);
    const broadleaf = merged([
      tube(0.12, 0.2, 1.5, '#5b4531', [0, 0.7, 0], undefined, 5),
      piece(new IcosahedronGeometry(1.05, 0), leaf, { at: [0, 2.2, 0] }),
      piece(new IcosahedronGeometry(0.75, 0), leaf, { at: [0.7, 1.8, 0.3] }),
      piece(new IcosahedronGeometry(0.7, 0), leaf, { at: [-0.5, 2.0, -0.5] }),
    ]);
    const stump = merged([
      tube(0.08, 0.17, 2, '#4a3b2e', [0, 0.95, 0], [0.05, 0, 0.06], 5),
      tube(0.03, 0.06, 0.8, '#4a3b2e', [0.25, 1.4, 0], [0, 0, -0.9], 4),
      tube(0.03, 0.05, 0.6, '#4a3b2e', [-0.18, 1.7, 0.05], [0, 0, 0.8], 4),
    ]);
    const battered = scars > 0.25 || trench >= 2;
    this.scatter(terrain === 'mountain' ? conifer : broadleaf, spots(terrain === 'plain' ? 34 : 60, (x, z) => wood(x, z) && !(battered && between(z)) && (terrain !== 'mountain' || z > -35)));
    this.scatter(stump, spots(battered ? 34 : 7, (x, z) => between(z) && (battered ? noise(x / 10 + 70, z / 10) > 0.48 : true)));
    const rock = merged([piece(new IcosahedronGeometry(0.75, 0), winter ? '#b9bab6' : ROCK), piece(new IcosahedronGeometry(0.45, 0), '#76736b', { at: [0.7, -0.1, 0.3] })]);
    this.scatter(rock, spots(terrain === 'mountain' ? 90 : terrain === 'hills' ? 22 : 5, () => true));
    if (terrain !== 'mountain') for (const [x, z] of [[-15, -21], [16, -5], [9, -40], [-20, -44]] as const) if (random() < 0.75) this.house(x + random() * 3, z, winter);
    if (fort > 0) for (const x of [-11, 10]) this.bunker(x, LINES[0] - 4.4);
  }

  private wire(rows: number) {
    const points: number[] = [];
    const posts: { x: number; z: number; turn: [number, number, number] }[] = [];
    for (const line of LINES.slice(0, 2))
      for (let row = 0; row < rows; row++) {
        let previous: Vector3 | null = null;
        for (let x = -34; x <= 34; x += 1.9) {
          const z = line + 4.2 + row * 1.1 + bend(x) * 0.6;
          // Gaps that patrols have cut.
          if (noise(x / 3 + line, row * 5) > 0.76) {
            previous = null;
            continue;
          }
          posts.push({ x, z, turn: [(this.random() - 0.5) * 0.4, this.random() * 3, (this.random() - 0.5) * 0.4] });
          const top = new Vector3(x, this.at(x, z) + 0.85, z);
          if (previous)
            // One loose coil between two posts, and a straight strand above it.
            for (let k = 0; k < 40; k++)
              for (const t of [k / 40, (k + 1) / 40]) {
                const turn = t * Math.PI * 10;
                points.push(mix(previous.x, top.x, t) + Math.cos(turn) * 0.12, mix(previous.y, top.y, t) - 0.45 + Math.sin(turn) * 0.33, mix(previous.z, top.z, t) + Math.cos(turn) * 0.3);
              }
          if (previous) points.push(previous.x, previous.y, previous.z, top.x, top.y, top.z);
          previous = top;
        }
      }
    this.scatter(merged([box(0.08, 1.1, 0.08, '#4d3d2c', [0, 0.45, 0])]), posts);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(points), 3));
    this.group.add(new LineSegments(geometry, new LineBasicMaterial({ color: '#3d3732', transparent: true, opacity: 0.6 })));
  }

  private stand(mesh: Mesh, x: number, z: number, turn: number, sink = 0) {
    mesh.position.set(x, this.at(x, z) - sink, z);
    mesh.rotation.y = turn;
    mesh.castShadow = mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  /** A farmhouse: whole early in the war, a shell with half a roof later. */
  private house(x: number, z: number, snow: boolean) {
    const ruined = this.look.scars > 0.15 || this.look.trench >= 1.5;
    const wall = '#c6b594';
    const roof = snow ? '#dfe3e4' : '#9a4f38';
    const parts = [box(4.6, 2.2, 0.25, wall, [0, 1.1, 1.5]), box(0.25, 2.2, 3, wall, [-2.2, 1.1, 0]), box(4.6, ruined ? 1.3 : 2.2, 0.25, wall, [0, ruined ? 0.65 : 1.1, -1.5]), box(0.25, ruined ? 0.9 : 2.2, 3, wall, [2.2, ruined ? 0.45 : 1.1, 0])];
    parts.push(box(0.7, 1.4, 0.05, '#4b382a', [-0.8, 0.7, 1.64]), box(0.6, 0.6, 0.05, '#33343a', [0.9, 1.3, 1.64]));
    parts.push(box(ruined ? 2.2 : 5, 0.16, 2.1, roof, [ruined ? -1.3 : 0, 2.75, 0.85], [0.62, 0, 0]));
    if (!ruined) parts.push(box(5, 0.16, 2.1, roof, [0, 2.75, -0.85], [-0.62, 0, 0]), box(0.5, 1, 0.5, '#8d5a48', [1.3, 3.3, 0]));
    else for (let i = 0; i < 9; i++) parts.push(piece(new BoxGeometry(0.6, 0.35, 0.5), i % 2 ? wall : '#8a5a48', { at: [(this.random() - 0.3) * 4.4, 0.15, (this.random() - 0.5) * 4], turn: [this.random(), this.random() * 3, 0] }));
    this.stand(new Mesh(merged(parts), painted()), x, z, (this.random() - 0.5) * 1.2, 0.15);
  }

  private bunker(x: number, z: number) {
    const concrete = '#a5a297';
    this.stand(new Mesh(merged([box(5, 1.5, 3.2, concrete, [0, 0.75, 0]), box(5.6, 0.35, 3.8, '#96938a', [0, 1.6, 0]), box(3, 0.28, 0.1, '#1b1a19', [0, 1.1, 1.62]), box(2, 0.6, 1.6, concrete, [0, 2, -0.2])]), painted()), x, z, 0, 0.4);
  }
}
