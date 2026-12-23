import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, Color, CustomBlending, DynamicDrawUsage, Group, InstancedMesh, Matrix4, MeshBasicMaterial,
  MeshLambertMaterial, OneFactor, OneMinusSrcAlphaFactor, Points, Quaternion, ShaderMaterial, Vector3, Euler,
} from 'three';
import type { Ground } from './ground';

/** Hard limits: the pools are reused, so the phone never gets more than this. */
const PUFFS = 700;
const CLODS = 140;
const SHOTS = 70;
const WIND = new Vector3(1.1, 0, 0.35);

interface Puff { life: number; age: number; at: Vector3; speed: Vector3; from: number; to: number; colour: Color; alpha: number; glow: number; drag: number }
interface Clod { life: number; at: Vector3; speed: Vector3; size: number }
interface Shot { life: number; from: Vector3; to: Vector3; age: number }

const vertex = `
attribute float size; attribute vec4 tint; attribute float glow; attribute float seed;
uniform float scale; varying vec4 vTint; varying float vGlow; varying float vSeed;
void main() {
  vTint = tint; vGlow = glow; vSeed = seed;
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * seen;
  gl_PointSize = min(size * scale / -seen.z, 300.0);
}`;
const fragment = `
varying vec4 vTint; varying float vGlow; varying float vSeed;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); }
float blur(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float cloud = blur(p * 2.2 + vSeed * 40.0) * 0.65 + blur(p * 5.0 + vSeed * 90.0) * 0.35;
  float body = smoothstep(1.0, 0.25, length(p) + (cloud - 0.5) * 0.7);
  float alpha = body * vTint.a;
  if (alpha < 0.01) discard;
  vec3 colour = vTint.rgb * mix(0.72 + 0.4 * cloud - p.y * 0.16, 1.0, vGlow);
  // Glowing puffs add light, the others cover what is behind.
  gl_FragColor = vec4(colour * alpha, alpha * (1.0 - vGlow));
  #include <colorspace_fragment>
}`;

const between = (random: () => number, from: number, to: number) => from + (to - from) * random();

/** Smoke, earth, flashes and tracers. */
export class Effects {
  readonly group = new Group();
  private readonly puffs: Puff[] = [];
  private readonly clods: Clod[] = [];
  private readonly shots: Shot[] = [];
  private readonly points: Points<BufferGeometry, ShaderMaterial>;
  private readonly earth: InstancedMesh;
  private readonly tracers: InstancedMesh;
  private lastFlash = -1;
  private time = 0;
  /** Lowered when the phone struggles. */
  detail = 1;

  constructor(private readonly ground: Ground, private readonly random: () => number, private readonly calm: boolean, private readonly soil: string) {
    const geometry = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['tint', 4], ['size', 1], ['glow', 1], ['seed', 1]] as const) {
      const attribute = new BufferAttribute(new Float32Array(PUFFS * size), size);
      attribute.setUsage(DynamicDrawUsage);
      geometry.setAttribute(name, attribute);
    }
    this.points = new Points(
      geometry,
      new ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, uniforms: { scale: { value: 1 } }, transparent: true, depthWrite: false, blending: CustomBlending, blendSrc: OneFactor, blendDst: OneMinusSrcAlphaFactor }),
    );
    this.points.frustumCulled = false;
    this.points.renderOrder = 2;
    this.earth = new InstancedMesh(new BoxGeometry(0.22, 0.18, 0.2), new MeshLambertMaterial({ color: soil }), CLODS);
    this.tracers = new InstancedMesh(new BoxGeometry(0.05, 0.05, 1), new MeshBasicMaterial({ color: '#ffd98a', transparent: true, opacity: 0.85, blending: AdditiveBlending, depthWrite: false }), SHOTS);
    this.earth.frustumCulled = this.tracers.frustumCulled = false;
    this.group.add(this.points, this.earth, this.tracers);
  }

  setScale(pixels: number) {
    this.points.material.uniforms.scale!.value = pixels;
  }

  puff(at: Vector3, options: Partial<Omit<Puff, 'age' | 'at' | 'colour'>> & { colour: string }) {
    if (this.puffs.length >= PUFFS) return;
    const { life = 2, speed = new Vector3(), from = 0.5, to = 2, colour, alpha = 0.6, glow = 0, drag = 1.5 } = options;
    this.puffs.push({ life, age: 0, at: at.clone(), speed, from, to, colour: new Color(colour), alpha, glow, drag });
  }

  /** A shell: flash, column of earth, clods, smoke that stays, and a hole. */
  explode(x: number, z: number, size = 1) {
    const { random } = this;
    const y = this.ground.at(x, z);
    const at = new Vector3(x, y + 0.3, z);
    // Never more than three bright flashes a second.
    if (!this.calm && this.time - this.lastFlash > 0.36) {
      this.lastFlash = this.time;
      this.puff(at, { colour: '#ffcf7a', life: 0.16, from: 4 * size, to: 6 * size, alpha: 0.95, glow: 1 });
    }
    this.puff(at, { colour: '#ff9b45', life: 0.3, from: 2 * size, to: 3.2 * size, alpha: 0.9, glow: 0.8 });
    const many = (n: number) => Math.ceil(n * this.detail);
    for (let i = 0; i < many(13); i++)
      this.puff(at, { colour: this.soil, life: between(random, 0.7, 1.3), from: 0.9 * size, to: between(random, 1.6, 2.8) * size, alpha: 0.95, speed: new Vector3(between(random, -2, 2), between(random, 5, 13), between(random, -2, 2)).multiplyScalar(size), drag: 2.4 });
    for (let i = 0; i < many(5); i++) {
      const angle = random() * 6.3;
      this.puff(at, { colour: '#a89880', life: 0.9, from: 0.8, to: 2.6 * size, alpha: 0.45, speed: new Vector3(Math.cos(angle) * 7, 0.6, Math.sin(angle) * 7).multiplyScalar(size), drag: 3 });
    }
    for (let i = 0; i < many(5); i++)
      this.puff(new Vector3(x + between(random, -0.8, 0.8), y + between(random, 0.5, 2.4), z + between(random, -0.8, 0.8)), { colour: i % 2 ? '#5b5349' : '#7d766a', life: between(random, 4, 7), from: 1.8 * size, to: between(random, 4, 6) * size, alpha: 0.5, speed: new Vector3(0, between(random, 0.7, 1.6), 0), drag: 0.4 });
    for (let i = 0; i < many(10) && this.clods.length < CLODS; i++)
      this.clods.push({ life: 1.6, at: at.clone(), size: between(random, 0.5, 1.4), speed: new Vector3(between(random, -5, 5), between(random, 6, 12), between(random, -5, 5)).multiplyScalar(Math.sqrt(size)) });
    this.ground.crater(x, z, 1.15 * size);
  }

  muzzle(at: Vector3, size = 1) {
    this.puff(at, { colour: '#ffd27a', life: 0.07, from: 0.75 * size, to: 0.95 * size, alpha: 1, glow: 1 });
    if (this.random() < 0.6) this.puff(at, { colour: '#c9c5b8', life: 0.9, from: 0.3 * size, to: 1.1 * size, alpha: 0.35, speed: new Vector3(0, 0.5, 0) });
  }

  shoot(from: Vector3, to: Vector3) {
    if (this.shots.length < SHOTS) this.shots.push({ from: from.clone(), to: to.clone(), age: 0, life: Math.max(0.06, from.distanceTo(to) / 95) });
  }

  dust(at: Vector3) {
    this.puff(at, { colour: '#a3957a', life: 0.7, from: 0.25, to: 0.9, alpha: 0.4, speed: new Vector3(0, 0.8, 0) });
  }

  update(dt: number) {
    this.time += dt;
    const { geometry } = this.points;
    const [position, tint, size, glow, seed] = ['position', 'tint', 'size', 'glow', 'seed'].map((name) => geometry.getAttribute(name) as BufferAttribute) as [BufferAttribute, BufferAttribute, BufferAttribute, BufferAttribute, BufferAttribute];
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const puff = this.puffs[i]!;
      puff.age += dt;
      // Removing without swapping keeps the drawing order, so smoke does not flicker.
      if (puff.age >= puff.life) this.puffs.splice(i, 1);
    }
    this.puffs.forEach((puff, i) => {
      const t = puff.age / puff.life;
      puff.speed.multiplyScalar(Math.exp(-puff.drag * dt));
      puff.at.addScaledVector(puff.speed, dt);
      if (!puff.glow) puff.at.addScaledVector(WIND, dt * Math.min(1, puff.age));
      position.setXYZ(i, puff.at.x, puff.at.y, puff.at.z);
      tint.setXYZW(i, puff.colour.r, puff.colour.g, puff.colour.b, puff.alpha * (1 - t) * Math.min(1, puff.age / 0.04));
      size.setX(i, puff.from + (puff.to - puff.from) * Math.sqrt(t));
      glow.setX(i, puff.glow);
      seed.setX(i, (puff.from * 7.31 + puff.to * 3.77) % 1);
    });
    geometry.setDrawRange(0, this.puffs.length);
    for (const attribute of [position, tint, size, glow, seed]) attribute.needsUpdate = true;

    const matrix = new Matrix4();
    const turn = new Quaternion();
    let count = 0;
    for (let i = this.clods.length - 1; i >= 0; i--) {
      const clod = this.clods[i]!;
      clod.life -= dt;
      clod.speed.y -= 22 * dt;
      clod.at.addScaledVector(clod.speed, dt);
      if (clod.life <= 0 || clod.at.y < this.ground.at(clod.at.x, clod.at.z)) {
        this.clods.splice(i, 1);
        continue;
      }
      turn.setFromEuler(new Euler(clod.life * 9, clod.life * 7, 0));
      this.earth.setMatrixAt(count++, matrix.compose(clod.at, turn, new Vector3(clod.size, clod.size, clod.size)));
    }
    this.earth.count = count;
    this.earth.instanceMatrix.needsUpdate = true;

    count = 0;
    const ahead = new Vector3(0, 0, 1);
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const shot = this.shots[i]!;
      shot.age += dt;
      if (shot.age >= shot.life) {
        this.shots.splice(i, 1);
        continue;
      }
      const way = shot.to.clone().sub(shot.from);
      const length = Math.min(3.2, way.length());
      turn.setFromUnitVectors(ahead, way.clone().normalize());
      this.tracers.setMatrixAt(count++, matrix.compose(shot.from.clone().addScaledVector(way, shot.age / shot.life), turn, new Vector3(1, 1, length)));
    }
    this.tracers.count = count;
    this.tracers.instanceMatrix.needsUpdate = true;
  }
}
