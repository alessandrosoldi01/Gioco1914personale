import {
  BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, Color, ConeGeometry, CylinderGeometry, DoubleSide, DynamicDrawUsage, Group,
  IcosahedronGeometry, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, PlaneGeometry, Quaternion, SRGBColorSpace, Vector3, Euler,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Uniform } from './uniforms';

const SKIN = '#d3a17d';
const WOOD = '#6d4a2c';
const STEEL = '#3b3f43';

interface Place { at?: [number, number, number]; turn?: [number, number, number] }

/** One coloured piece, ready to be merged with others into a single mesh. */
export function piece(geometry: BufferGeometry, colour: string, { at = [0, 0, 0], turn = [0, 0, 0] }: Place = {}): BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute('uv');
  flat.applyMatrix4(new Matrix4().compose(new Vector3(...at), new Quaternion().setFromEuler(new Euler(...turn)), new Vector3(1, 1, 1)));
  const { r, g, b } = new Color(colour);
  const count = flat.getAttribute('position').count;
  const colours = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colours.set([r, g, b], i * 3);
  flat.setAttribute('color', new BufferAttribute(colours, 3));
  return flat;
}
export const box = (w: number, h: number, d: number, colour: string, at?: [number, number, number], turn?: [number, number, number]) =>
  piece(new BoxGeometry(w, h, d), colour, { at, turn });
export const tube = (top: number, bottom: number, length: number, colour: string, at?: [number, number, number], turn?: [number, number, number], sides = 8) =>
  piece(new CylinderGeometry(top, bottom, length, sides), colour, { at, turn });
export const merged = (pieces: BufferGeometry[]) => mergeGeometries(pieces)!;
export const painted = () => new MeshLambertMaterial({ vertexColors: true, flatShading: true });

function hat({ shape, hat: colour, leather }: Uniform): BufferGeometry[] {
  const y = 0.93;
  switch (shape) {
    case 'spiked':
      return [
        piece(new IcosahedronGeometry(0.215, 1), colour, { at: [0, y - 0.02, 0] }),
        tube(0.24, 0.26, 0.03, colour, [0, y - 0.06, -0.02]),
        piece(new ConeGeometry(0.035, 0.17, 6), '#c9a24a', { at: [0, y + 0.26, 0] }),
      ];
    case 'kepi':
      return [tube(0.18, 0.215, 0.2, colour, [0, y + 0.04, 0.01]), box(0.26, 0.025, 0.14, '#1d1d20', [0, y - 0.05, -0.23], [0.25, 0, 0])];
    case 'cap':
      return [tube(0.27, 0.21, 0.09, colour, [0, y + 0.07, 0.01], undefined, 10), tube(0.2, 0.2, 0.09, leather, [0, y - 0.01, 0.01]), box(0.26, 0.025, 0.13, '#2a241c', [0, y - 0.05, -0.23], [0.3, 0, 0])];
    default:
      return [tube(0.17, 0.215, 0.19, colour, [0, y + 0.03, 0.01]), box(0.3, 0.1, 0.4, colour, [0, y + 0.1, 0]), box(0.24, 0.025, 0.12, colour, [0, y - 0.05, -0.23], [0.3, 0, 0])];
  }
}

/** A soldier in four pieces that move: body, two legs, arms with the rifle. Faces negative z. */
export function soldierPieces(uniform: Uniform) {
  const { coat, trousers, legs, leather } = uniform;
  const body = merged([
    box(0.46, 0.56, 0.29, coat, [0, 0.33, 0]),
    box(0.52, 0.32, 0.36, coat, [0, -0.02, 0]),
    box(0.54, 0.07, 0.38, leather, [0, 0.13, 0]),
    box(0.13, 0.12, 0.09, leather, [-0.14, 0.13, -0.2]),
    box(0.13, 0.12, 0.09, leather, [0.14, 0.13, -0.2]),
    box(0.36, 0.36, 0.18, '#5d4a35', [0, 0.38, 0.23]),
    tube(0.08, 0.08, 0.46, '#8b8672', [0, 0.6, 0.23], [0, 0, Math.PI / 2], 6),
    piece(new IcosahedronGeometry(0.185, 1), SKIN, { at: [0, 0.8, 0] }),
    ...hat(uniform),
  ]);
  const leg = merged([
    box(0.21, 0.44, 0.23, trousers, [0, -0.2, 0]),
    box(0.18, 0.36, 0.2, legs, [0, -0.58, 0]),
    box(0.2, 0.12, 0.32, '#2a211a', [0, -0.8, -0.05]),
  ]);
  const arms = merged([
    box(0.15, 0.16, 0.46, coat, [0.24, -0.04, -0.16], [0, 0.25, 0]),
    box(0.15, 0.16, 0.56, coat, [-0.2, -0.05, -0.26], [0, -0.42, 0]),
    box(0.1, 0.1, 0.1, SKIN, [0.15, -0.03, -0.42]),
    box(0.1, 0.1, 0.1, SKIN, [-0.03, -0.03, -0.55]),
    box(0.065, 0.1, 0.85, WOOD, [0.08, 0.03, -0.45]),
    box(0.04, 0.045, 0.5, STEEL, [0.08, 0.07, -1.0]),
    box(0.02, 0.05, 0.3, '#c5c9cc', [0.08, 0.05, -1.36]),
  ]);
  return { body, leg, arms };
}

/** How a figure stands: every value is eased, so men get up, throw themselves down and fall. */
export interface Pose { hip: number; lean: number; left: number; right: number; arms: number; swing: number; roll: number }
export const POSES = {
  stand: { hip: 0.86, lean: 0, left: 0, right: 0, arms: 0.55, swing: 0.5, roll: 0 },
  aim: { hip: 0.86, lean: -0.1, left: 0.15, right: -0.2, arms: 0, swing: 0, roll: 0 },
  duck: { hip: 0.52, lean: -0.55, left: 1.1, right: -1.0, arms: 0.7, swing: 0.4, roll: 0 },
  kneel: { hip: 0.5, lean: -0.12, left: 1.15, right: -1.25, arms: 0, swing: 0, roll: 0 },
  prone: { hip: 0.2, lean: -1.38, left: -1.5, right: -1.4, arms: 0.05, swing: 0, roll: 0 },
  run: { hip: 0.84, lean: -0.32, left: 0, right: 0, arms: 0.5, swing: 0.55, roll: 0 },
  fallen: { hip: 0.17, lean: -1.52, left: -1.72, right: -1.36, arms: -0.05, swing: 1.1, roll: 0 },
} satisfies Record<string, Pose>;
const KEYS = ['hip', 'lean', 'left', 'right', 'arms', 'swing', 'roll'] as const;

export function ease(pose: Pose, target: Pose, amount: number) {
  for (const key of KEYS) pose[key] += (target[key] - pose[key]) * amount;
}

const SHOULDER = 0.52;
const root = new Matrix4();
const local = new Matrix4();
const result = new Matrix4();
const spin = new Matrix4();
const ZERO = new Matrix4().makeScale(0, 0, 0);

/** Many soldiers of one army, drawn in four calls. */
export class Company {
  readonly meshes: InstancedMesh[];
  readonly group = new Group();

  constructor(uniform: Uniform, readonly size: number, private readonly scale = 1.18) {
    const { body, leg, arms } = soldierPieces(uniform);
    const material = painted();
    this.meshes = [body, leg, leg, arms].map((geometry) => {
      const mesh = new InstancedMesh(geometry, material, size);
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      return mesh;
    });
    for (let i = 0; i < size; i++) this.hide(i);
  }

  hide(index: number) {
    for (const mesh of this.meshes) mesh.setMatrixAt(index, ZERO);
  }

  place(index: number, x: number, y: number, z: number, heading: number, pose: Pose) {
    root.makeRotationY(heading).setPosition(x, y, z);
    root.scale(new Vector3(this.scale, this.scale, this.scale));
    root.multiply(local.makeTranslation(0, pose.hip, 0));
    if (pose.roll) root.multiply(spin.makeRotationZ(pose.roll));
    this.meshes[0]!.setMatrixAt(index, result.multiplyMatrices(root, local.makeRotationX(pose.lean)));
    this.meshes[1]!.setMatrixAt(index, result.multiplyMatrices(root, local.makeRotationX(pose.left).setPosition(-0.13, 0, 0)));
    this.meshes[2]!.setMatrixAt(index, result.multiplyMatrices(root, local.makeRotationX(pose.right).setPosition(0.13, 0, 0)));
    local.makeRotationY(pose.swing).multiply(spin.makeRotationX(pose.arms));
    local.setPosition(0, SHOULDER * Math.cos(pose.lean), SHOULDER * Math.sin(pose.lean));
    this.meshes[3]!.setMatrixAt(index, result.multiplyMatrices(root, local));
  }

  flush() {
    for (const mesh of this.meshes) mesh.instanceMatrix.needsUpdate = true;
  }
}

function flagTexture({ flag: { bands, colours } }: Uniform): CanvasTexture {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [96, 64];
  const paint = canvas.getContext('2d')!;
  if (bands === 'union') {
    paint.fillStyle = colours[0]!;
    paint.fillRect(0, 0, 96, 64);
    const cross = (colour: string, width: number, lines: number[][]) => {
      paint.strokeStyle = colour;
      paint.lineWidth = width;
      for (const [a, b, c, d] of lines) {
        paint.beginPath();
        paint.moveTo(a!, b!);
        paint.lineTo(c!, d!);
        paint.stroke();
      }
    };
    const diagonal = [[0, 0, 96, 64], [96, 0, 0, 64]];
    const upright = [[48, 0, 48, 64], [0, 32, 96, 32]];
    cross(colours[1]!, 13, diagonal);
    cross(colours[2]!, 5, diagonal);
    cross(colours[1]!, 21, upright);
    cross(colours[2]!, 12, upright);
  } else
    colours.forEach((colour, i) => {
      paint.fillStyle = colour;
      if (bands === 'vertical') paint.fillRect(i * 32, 0, 32, 64);
      else paint.fillRect(0, (i * 64) / 3, 96, 64 / 3 + 1);
    });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A national flag on its pole; `wave` moves the cloth. */
export function createFlag(uniform: Uniform) {
  const group = new Group();
  const pole = new Mesh(merged([tube(0.035, 0.035, 3, WOOD, [0, 1.5, 0], undefined, 5), piece(new ConeGeometry(0.06, 0.16, 5), '#c9a24a', { at: [0, 3.08, 0] })]), painted());
  const shape = new PlaneGeometry(1.35, 0.85, 8, 1);
  shape.translate(0.68, 0, 0);
  const cloth = new Mesh(shape, new MeshLambertMaterial({ map: flagTexture(uniform), side: DoubleSide }));
  cloth.position.y = 2.5;
  pole.castShadow = cloth.castShadow = true;
  group.add(pole, cloth);
  const points = shape.getAttribute('position');
  return {
    group,
    wave(time: number) {
      for (let i = 0; i < points.count; i++) points.setZ(i, Math.sin(time * 6 - points.getX(i) * 4) * 0.1 * points.getX(i));
      points.needsUpdate = true;
    },
  };
}
