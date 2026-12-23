import { CanvasTexture, CircleGeometry, Group, Mesh, MeshLambertMaterial, Shape, ExtrudeGeometry, SRGBColorSpace, CylinderGeometry, MeshBasicMaterial, DoubleSide } from 'three';
import type { NationId } from '../engine/types';
import { box, merged, painted, piece, tube } from './figures';

const solid = (parts: Parameters<typeof merged>[0]) => {
  const mesh = new Mesh(merged(parts), painted());
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
};

/** The first tanks: a rhombus of steel with guns on its flanks. Faces negative z. */
export function createTank(colour: string): Group {
  const side = new Shape();
  side.moveTo(-3.3, 1.3);
  side.lineTo(-2.4, 0.25);
  side.lineTo(-1.2, 0);
  side.lineTo(2, 0);
  side.lineTo(3.1, 0.6);
  side.lineTo(3.3, 1.1);
  side.lineTo(0.8, 2.2);
  side.lineTo(-1.7, 2.35);
  side.lineTo(-2.9, 2);
  side.closePath();
  const track = (x: number) => {
    const plate = new ExtrudeGeometry(side, { depth: 0.55, bevelEnabled: false });
    plate.rotateY(-Math.PI / 2);
    return piece(plate, '#4b463b', { at: [x, 0, 0] });
  };
  const cleats = Array.from({ length: 12 }, (_, i) => i).flatMap((i) => [-1.33, 1.33].map((x) => box(0.62, 0.08, 0.16, '#37332c', [x, 2.37 - Math.max(0, i - 3) * 0.085, -1.7 + i * 0.32], [0.05, 0, 0])));
  const group = new Group();
  group.add(
    solid([
      track(-1.05),
      track(1.6),
      ...cleats,
      box(2.1, 1.5, 5, colour, [0, 1.1, 0]),
      box(1.5, 0.65, 1.2, colour, [0, 2.15, -1.3]),
      box(1, 0.12, 0.05, '#1a1917', [0, 2.2, -1.92]),
      box(0.8, 0.95, 1.7, colour, [-1.95, 1.15, 0.1]),
      box(0.8, 0.95, 1.7, colour, [1.95, 1.15, 0.1]),
      tube(0.09, 0.09, 1.3, '#2e2d2a', [-2.05, 1.2, -1.2], [Math.PI / 2, 0, 0]),
      tube(0.09, 0.09, 1.3, '#2e2d2a', [2.05, 1.2, -1.2], [Math.PI / 2, 0, 0]),
      tube(0.12, 0.12, 0.5, '#2e2d2a', [0.4, 2.4, 0.6]),
    ]),
  );
  return group;
}

/** The armoured car of 1914: a touring chassis under riveted plates. */
export function createArmouredCar(colour: string): Group {
  const wheel = (x: number, z: number) => tube(0.48, 0.48, 0.22, '#2b2722', [x, 0.48, z], [0, 0, Math.PI / 2], 12);
  const group = new Group();
  group.add(
    solid([
      box(1.5, 0.8, 1.6, colour, [0, 1, -1.5]),
      box(1.8, 1.05, 2.1, colour, [0, 1.15, 0.2]),
      box(1.7, 0.45, 1.3, colour, [0, 0.85, 1.7]),
      tube(0.72, 0.78, 0.6, colour, [0, 1.95, 0.2], undefined, 12),
      tube(0.05, 0.05, 1, '#2e2d2a', [0, 2, -0.8], [Math.PI / 2, 0, 0]),
      box(1, 0.1, 0.05, '#1a1917', [0, 1.45, -0.87]),
      wheel(-0.85, -1.6), wheel(0.85, -1.6), wheel(-0.85, 1.5), wheel(0.85, 1.5),
    ]),
  );
  return group;
}

/** A quick-firing field gun with its shield. The barrel slides back when it fires. */
export function createGun(colour: string) {
  const group = new Group();
  const spoke = (x: number) => tube(0.68, 0.68, 0.12, '#59432c', [x, 0.68, 0], [0, 0, Math.PI / 2], 14);
  group.add(solid([spoke(-0.8), spoke(0.8), box(1.5, 1, 0.07, colour, [0, 1.15, -0.25], [-0.15, 0, 0]), box(0.2, 0.18, 2.6, colour, [0, 0.45, 1.3], [0.2, 0, 0])]));
  const barrel = solid([tube(0.09, 0.12, 2.4, '#474a48', [0, 0, -0.7], [Math.PI / 2, 0, 0]), box(0.26, 0.24, 1.2, colour, [0, -0.17, -0.2])]);
  barrel.position.y = 1.1;
  barrel.rotation.x = 0.28;
  group.add(barrel);
  return { group, recoil: (amount: number) => barrel.position.set(0, 1.1 - amount * 0.15, amount * 0.6) };
}

export function createMachineGun(): Group {
  const group = new Group();
  group.add(solid([tube(0.09, 0.09, 0.75, '#4b5148', [0, 0.62, -0.35], [Math.PI / 2, 0, 0]), box(0.16, 0.2, 0.5, '#3a3d38', [0, 0.62, 0.2]), box(0.07, 0.6, 0.07, '#3a3d38', [-0.25, 0.3, 0], [0, 0, -0.5]), box(0.07, 0.6, 0.07, '#3a3d38', [0.25, 0.3, 0], [0, 0, 0.5]), box(0.07, 0.6, 0.07, '#3a3d38', [0, 0.3, 0.35], [-0.6, 0, 0])]));
  return group;
}

const ROUNDELS: Partial<Record<NationId, string[]>> = {
  france: ['#c4302b', '#f2f0e8', '#27418f'],
  uk: ['#27418f', '#f2f0e8', '#c4302b'],
  belgium: ['#c4302b', '#e0b23a', '#1c1c1c'],
  italy: ['#c4302b', '#f2f0e8', '#2f7d46'],
  russia: ['#c4302b', '#27418f', '#f2f0e8'],
  serbia: ['#c4302b', '#27418f', '#f2f0e8'],
};

function badge(nation: NationId): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const paint = canvas.getContext('2d')!;
  const rings = ROUNDELS[nation];
  if (rings)
    rings.forEach((colour, i) => {
      paint.fillStyle = colour;
      paint.beginPath();
      paint.arc(32, 32, 32 - i * 11, 0, 7);
      paint.fill();
    });
  else {
    paint.fillStyle = '#f2f0e8';
    paint.fillRect(0, 0, 64, 64);
    paint.fillStyle = '#17171a';
    // The flared cross of the Central Powers.
    for (let i = 0; i < 4; i++) {
      paint.beginPath();
      paint.moveTo(32, 32);
      paint.lineTo(14, 4);
      paint.lineTo(50, 4);
      paint.fill();
      paint.translate(32, 32);
      paint.rotate(Math.PI / 2);
      paint.translate(-32, -32);
    }
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

/** A two-seat biplane of canvas and wire. Faces negative z. */
export function createPlane(nation: NationId) {
  const linen = nation === 'germany' || nation === 'austria' ? '#cdbd92' : '#d9cda6';
  const group = new Group();
  const struts = [-3, -1.2, 1.2, 3].flatMap((x) => [-0.45, 0.45].map((z) => box(0.06, 1.3, 0.06, '#6d4a2c', [x, 0.55, z - 0.6])));
  group.add(
    solid([
      box(0.75, 0.75, 2.6, linen, [0, 0, -0.6]),
      box(0.45, 0.5, 2.8, linen, [0, 0.05, 1.9]),
      tube(0.4, 0.4, 0.5, '#54504a', [0, 0, -2], [Math.PI / 2, 0, 0], 10),
      box(8.4, 0.08, 1.35, linen, [0, 1.2, -0.6]),
      box(7.6, 0.08, 1.25, linen, [0, -0.15, -0.6]),
      box(2.6, 0.07, 0.8, linen, [0, 0.15, 3]),
      box(0.07, 0.95, 0.8, linen, [0, 0.55, 3.1]),
      ...struts,
      tube(0.3, 0.3, 0.12, '#2b2722', [-0.6, -0.95, -1], [0, 0, Math.PI / 2]),
      tube(0.3, 0.3, 0.12, '#2b2722', [0.6, -0.95, -1], [0, 0, Math.PI / 2]),
      box(0.3, 0.3, 0.3, '#5a4632', [0, 0.55, 0.1]),
      box(0.3, 0.3, 0.3, '#5a4632', [0, 0.55, 0.9]),
    ]),
  );
  const mark = new MeshLambertMaterial({ map: badge(nation) });
  for (const x of [-3, 3]) {
    const disc = new Mesh(new CircleGeometry(0.6, 20), mark);
    disc.rotation.x = -Math.PI / 2;
    disc.position.set(x, 1.26, -0.6);
    group.add(disc);
  }
  const propeller = new Mesh(new CylinderGeometry(1.25, 1.25, 0.03, 20), new MeshBasicMaterial({ color: '#3a3026', transparent: true, opacity: 0.22, side: DoubleSide, depthWrite: false }));
  propeller.rotation.x = Math.PI / 2;
  propeller.position.z = -2.35;
  group.add(propeller);
  return group;
}
