import {
  ACESFilmicToneMapping, Color, DirectionalLight, Fog, HemisphereLight, PCFShadowMap, PerspectiveCamera, Raycaster, Plane, Scene, Vector2, Vector3, WebGLRenderer,
} from 'three';
import type { AttackDoctrine, DefenceDoctrine, Intensity, Moment } from '../engine/combat';
import type { NationId } from '../engine/types';
import { Effects } from './effects';
import { Company, createFlag, ease, POSES, type Pose } from './figures';
import { Ground, type GroundLook, seasonOf } from './ground';
import { createArmouredCar, createGun, createMachineGun, createPlane, createTank } from './machines';
import { bend, fallen, figuresFor, frontAt, LINES, REAR, START } from './plan';
import { mix, randomFrom, smooth } from './random';
import { uniformOf } from './uniforms';

export interface BattleLook extends GroundLook {
  seed: number;
  year: number;
  attacker: NationId;
  defender: NationId;
  /** Thousands of men. */
  men: { attacker: number; defender: number };
  doctrine: AttackDoctrine;
  defence: DefenceDoctrine;
  intensity: Intensity;
  reserve: number;
  /** The player always looks from behind their own men. */
  view: 'attacker' | 'defender';
}

export interface BattleScene {
  /** Shows one phase; resolves when it is over. `tick` tells how far it is, 0 to 1. */
  play(before: Moment, after: Moment, tick: (t: number) => void): Promise<void>;
  /** The reserves leave their shelters at once, before the numbers say so. */
  commit(): void;
  /** Cuts the phase short: the attackers go back to their trench. */
  withdraw(): void;
  destroy(): void;
}

const MOST = 92;
const PHASE_SECONDS = 15;
const OPENING_SECONDS = 3.2;
const RUN = 6;
const HALF_WIDTH = 21;
/** The field that stays visible across the screen, in metres. */
const VIEW = { near: 15, start: 27, far: 52 };

type State = 'wait' | 'cover' | 'run' | 'fallen' | 'gone';
interface Man {
  index: number;
  attacker: boolean;
  state: State;
  x: number;
  z: number;
  toX: number;
  toZ: number;
  heading: number;
  pose: Pose;
  /** What he does when still. */
  still: Pose;
  timer: number;
  fire: number;
  stride: number;
  lag: number;
  line: number;
  reserve: boolean;
  gunner: boolean;
}

export function createBattleScene(canvas: HTMLCanvasElement, look: BattleLook): BattleScene {
  const random = randomFrom(look.seed);
  const between = (from: number, to: number) => from + (to - from) * random();
  const pick = <T>(list: T[]): T | undefined => list[Math.floor(random() * list.length)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  let ratio = Math.min(window.devicePixelRatio, 2);
  renderer.setPixelRatio(ratio);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  const season = seasonOf(look.month);
  const haze = new Color(season === 'winter' ? '#c3cacd' : season === 'autumn' ? '#b3a78e' : '#b9b48f');
  const scene = new Scene();
  scene.background = haze;
  scene.fog = new Fog(haze, 135, 250);
  scene.add(new HemisphereLight('#dfe8f2', '#7d6a4c', 1.7));
  const sun = new DirectionalLight(season === 'winter' ? '#ffeeda' : '#ffe2b0', 3.1);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -38, right: 38, top: 48, bottom: -48, near: 10, far: 160 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target);

  const ground = new Ground(look, random);
  const effects = new Effects(ground, random, calm, look.terrain === 'mountain' ? '#7a756b' : season === 'winter' ? '#6d6358' : '#6b5035');
  scene.add(ground.group, effects.group);

  // Men.
  const figures = { attacker: figuresFor(look.men.attacker, MOST), defender: figuresFor(look.men.defender, 68) };
  const uniforms = { attacker: uniformOf(look.attacker, look.year), defender: uniformOf(look.defender, look.year) };
  const companies = { attacker: new Company(uniforms.attacker, figures.attacker), defender: new Company(uniforms.defender, figures.defender) };
  scene.add(companies.attacker.group, companies.defender.group);
  const men: Man[] = [];
  const enlist = (man: Partial<Man> & Pick<Man, 'index' | 'attacker' | 'x' | 'z' | 'still'>) =>
    men.push({
      state: 'wait', toX: man.x, toZ: man.z, heading: man.attacker ? 0 : Math.PI, pose: { ...man.still }, timer: random() * 1.5, fire: random() * 3, stride: random() * 6,
      lag: 0, line: 0, reserve: false, gunner: false, ...man,
    });
  const held = Math.round(figures.attacker * look.reserve);
  for (let i = 0; i < figures.attacker; i++) {
    const reserve = i >= figures.attacker - held;
    const share = i / Math.max(1, figures.attacker - held);
    const wave = reserve ? 3 : share < 0.45 ? 0 : share < 0.75 ? 1 : 2;
    const x = i === 0 ? 0 : between(-HALF_WIDTH, HALF_WIDTH);
    const z = wave === 0 ? START + bend(x) + 0.25 : START + 3 + wave * 4 + between(-1.4, 1.4);
    enlist({ index: i, attacker: true, x, z, still: wave === 0 ? POSES.aim : wave === 3 ? POSES.duck : POSES.kneel, lag: i === 0 ? 2.5 : [0, 4, 8, 3][wave]! + random() * 4, reserve });
  }
  const machineGuns: { x: number; z: number; line: number; pause: number; burst: number; next: number; gunner: Man }[] = [];
  const weights = look.defence === 'depth' ? [0.34, 0.68] : [0.56, 0.84];
  for (let i = 0; i < figures.defender; i++) {
    const share = i / figures.defender;
    const line = share < weights[0]! ? 0 : share < weights[1]! ? 1 : 2;
    const x = between(-HALF_WIDTH, HALF_WIDTH);
    enlist({ index: i, attacker: false, x, z: LINES[line]! + bend(x) - 0.25, still: random() < 0.75 ? POSES.aim : POSES.duck, line });
  }
  for (const [line, x] of [[0, -8.5], [0, 7.5], [1, -3], [1, 12]] as const) {
    const gunner = men.find((man) => !man.attacker && man.line === line && !man.gunner);
    if (!gunner) continue;
    const z = LINES[line] + bend(x) + 1;
    const gun = createMachineGun();
    gun.position.set(x, ground.at(x, z), z);
    gun.rotation.y = Math.PI;
    scene.add(gun);
    Object.assign(gunner, { x, toX: x, z: z - 0.75, toZ: z - 0.75, still: POSES.aim, gunner: true });
    machineGuns.push({ x, z, line, pause: random() * 2, burst: 0, next: 0, gunner });
  }

  const flags = { attacker: createFlag(uniforms.attacker), defender: createFlag(uniforms.defender) };
  scene.add(flags.attacker.group, flags.defender.group);

  // Machines.
  const guns = [[-13, START + 15, true], [12, START + 16.5, true], [-14, REAR + 6, false], [13, REAR + 7, false]].map(([x, z, own]) => {
    const gun = createGun(own ? '#6f7560' : '#6d6f63');
    const [px, pz] = [x as number, z as number];
    gun.group.position.set(px, ground.at(px, pz), pz);
    gun.group.rotation.y = own ? 0 : Math.PI;
    scene.add(gun.group);
    return { ...gun, x: px, z: pz, facing: own ? -1 : 1, kick: 0, wait: random() * 2 };
  });
  const steel = `#${new Color(uniforms.attacker.coat).lerp(new Color('#75715d'), 0.65).getHexString()}`;
  const armour = look.terrain === 'mountain' ? [] : [-6.5, 9].map((x, i) => {
    const group = look.year >= 1915 ? createTank(steel) : createArmouredCar(steel);
    scene.add(group);
    return { group, x, z: START + 8 + i * 3, lag: 3.5 + i * 2.5, fire: 2 + i };
  });
  const planes = (['attacker', 'defender'] as const).map((side, i) => {
    const group = createPlane(look[side]);
    group.visible = false;
    scene.add(group);
    return { group, wait: 1.5 + i * 7, t: 0, from: new Vector3(), to: new Vector3(), side };
  });

  // The camera.
  const camera = new PerspectiveCamera(27, 1, 20, 400);
  const facing = look.view === 'attacker' ? 1 : -1;
  const yaw = 0.42 + (facing < 0 ? Math.PI : 0);
  const focus = new Vector3(0, 0, facing > 0 ? 8 : 0);
  let across = VIEW.start;
  let chosen: { x: number; z: number } | null = null;
  let shake = 0;
  let size = { width: 1, height: 1 };
  const resize = () => {
    size = { width: canvas.clientWidth || 1, height: canvas.clientHeight || 1 };
    renderer.setPixelRatio(ratio);
    renderer.setSize(size.width, size.height, false);
    camera.aspect = size.width / size.height;
    camera.updateProjectionMatrix();
    effects.setScale((size.height * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360)));
  };
  const watcher = new ResizeObserver(resize);
  watcher.observe(canvas);
  resize();

  const aim = (time: number) => {
    const distance = across / (2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    const height = 0.9;
    const y = ground.at(focus.x, focus.z) * 0.7;
    camera.position.set(focus.x + Math.sin(yaw) * Math.cos(height) * distance, y + Math.sin(height) * distance, focus.z + Math.cos(yaw) * Math.cos(height) * distance);
    camera.lookAt(focus.x, y, focus.z);
    if (shake > 0.01 && !calm) {
      camera.position.x += Math.sin(time * 71) * shake;
      camera.position.y += Math.sin(time * 83) * shake;
    }
    sun.target.position.set(focus.x, 0, focus.z);
    sun.position.set(focus.x - 34, 62, focus.z + 22);
    if (scene.fog instanceof Fog) {
      scene.fog.near = distance + 32;
      scene.fog.far = distance + 105;
    }
  };

  // One finger moves over the field, two fingers come closer.
  const caster = new Raycaster();
  const level = new Plane(new Vector3(0, 1, 0), 0);
  const touches = new Map<number, Vector2>();
  const under = (point: Vector2) => {
    const box = canvas.getBoundingClientRect();
    caster.setFromCamera(new Vector2(((point.x - box.left) / size.width) * 2 - 1, 1 - ((point.y - box.top) / size.height) * 2), camera);
    return caster.ray.intersectPlane(level, new Vector3());
  };
  const down = (event: PointerEvent) => {
    canvas.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, new Vector2(event.clientX, event.clientY));
  };
  const moved = (event: PointerEvent) => {
    const before = touches.get(event.pointerId);
    if (!before) return;
    const now = new Vector2(event.clientX, event.clientY);
    if (touches.size === 1) {
      const [a, b] = [under(before), under(now)];
      if (a && b) {
        chosen ??= { x: focus.x, z: focus.z };
        chosen.x = Math.min(16, Math.max(-16, chosen.x + a.x - b.x));
        chosen.z = Math.min(32, Math.max(-46, chosen.z + a.z - b.z));
        [focus.x, focus.z] = [chosen.x, chosen.z];
      }
    } else {
      const other = [...touches].find(([id]) => id !== event.pointerId)![1];
      across = Math.min(VIEW.far, Math.max(VIEW.near, (across * before.distanceTo(other)) / Math.max(20, now.distanceTo(other))));
      wanted = across;
    }
    touches.set(event.pointerId, now);
  };
  const up = (event: PointerEvent) => touches.delete(event.pointerId);
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', moved);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

  // The battle.
  let wanted = 25;
  let time = 0;
  let shown = 0;
  let committed = look.reserve === 0;
  let withdrawing = false;
  let active: { before: Moment; after: Moment; t: number; seconds: number; falls: { attacker: number; defender: number; done: { attacker: number; defender: number } }; tick(t: number): void; done(): void } | null = null;
  let started = false;
  let shells = { own: 0, enemy: 0 };

  const alive = (attacker: boolean) => men.filter((man) => man.attacker === attacker && man.state !== 'fallen' && man.state !== 'gone');
  const front = () => (withdrawing ? START + 2 : frontAt(shown));
  const line = () => LINES.findIndex((z) => front() > z + 1.8);

  const go = (man: Man, x: number, z: number) => {
    man.state = 'run';
    man.toX = Math.min(HALF_WIDTH + 3, Math.max(-HALF_WIDTH - 3, x));
    man.toZ = z;
  };
  const fall = (attacker: boolean) => {
    const near = front();
    const exposed = alive(attacker).filter((man) => !man.reserve && !man.gunner && man.index > 0 && (attacker ? man.z < START - 2 : Math.abs(man.z - near) < 20));
    const list = exposed.length ? exposed.sort((a, b) => Math.abs(a.z - near) - Math.abs(b.z - near)).slice(0, 14) : [];
    const man = pick(list);
    if (!man) return false;
    if (random() < 0.35) strike(man.x + between(-1, 1), man.z + between(-1, 1), between(0.7, 1));
    man.state = 'fallen';
    man.still = { ...POSES.fallen, roll: between(-0.35, 0.35), swing: between(0.3, 1.4), left: -1.5 - random() * 0.4 };
    if (random() < 0.4) Object.assign(man.still, { lean: 1.5, left: 1.45 + random() * 0.3, right: 1.6 });
    return true;
  };
  const strike = (x: number, z: number, power: number) => {
    const inTrench = [START, ...LINES].some((one) => Math.abs(z - one - bend(x)) < 2);
    effects.explode(x, z, inTrench ? Math.min(power, 0.75) : power);
    shake = Math.min(0.32, shake + 0.09 * power);
    // Nobody stands next to a shell: those nearby throw themselves down.
    for (const man of men) if (man.state === 'cover' && Math.hypot(man.x - x, man.z - z) < 5) Object.assign(man, { still: POSES.prone, timer: Math.max(man.timer, 0.7) });
  };

  const tip = new Vector3();
  const shootFrom = (man: Man, spread = 1.6) => {
    const rivals = alive(!man.attacker).filter((other) => Math.abs(other.z - man.z) < 34);
    const rival = pick(rivals);
    const forward = man.attacker ? -1 : 1;
    const height = man.pose.hip < 0.3 ? 0.35 : man.pose.hip + 0.6;
    tip.set(man.x, ground.at(man.x, man.z) + height * 1.18, man.z + forward * 1.4);
    effects.muzzle(tip, 0.9);
    const target = rival ? new Vector3(rival.x + between(-spread, spread), 0, rival.z + between(-1, 1)) : new Vector3(man.x + between(-6, 6), 0, man.z + forward * 24);
    target.y = ground.at(target.x, target.z) + between(0.3, 1.5);
    man.heading = Math.atan2(-(target.x - man.x), -(target.z - man.z));
    if (random() < 0.45) effects.shoot(tip, target);
  };

  const moveMan = (man: Man, dt: number) => {
    if (man.state === 'gone') return;
    const company = man.attacker ? companies.attacker : companies.defender;
    if (man.state === 'run') {
      const [dx, dz] = [man.toX - man.x, man.toZ - man.z];
      const distance = Math.hypot(dx, dz);
      const pace = RUN * (look.terrain === 'mountain' ? 0.75 : 1) * (0.85 + (man.index % 7) * 0.05);
      if (distance < pace * dt + 0.05) {
        man.x = man.toX;
        man.z = man.toZ;
        const dugIn = [START, ...LINES].some((one) => Math.abs(man.z - one - bend(man.x)) < 0.8);
        man.state = 'cover';
        man.still = dugIn ? POSES.aim : random() < 0.5 ? POSES.prone : POSES.kneel;
        man.timer = between(0.5, 1.7);
        man.heading = man.attacker ? 0 : Math.PI;
        if (man.z < REAR - 8) {
          man.state = 'gone';
          company.hide(man.index);
          return;
        }
      } else {
        man.x += (dx / distance) * pace * dt;
        man.z += (dz / distance) * pace * dt;
        man.heading = Math.atan2(-dx, -dz);
        man.stride += dt * 11;
        if (random() < dt * 0.8) effects.dust(new Vector3(man.x, ground.at(man.x, man.z) + 0.1, man.z));
      }
    } else if (man.state !== 'fallen') {
      man.timer -= dt;
      if (active && man.timer < 0) decide(man);
      man.fire -= dt;
      if (man.fire < 0 && started && !man.gunner && man.pose.lean > -2 && man.still !== POSES.duck && !man.reserve) {
        man.fire = between(1.2, 4.2);
        if (man.attacker ? man.z < START + 2 : man.line === Math.max(0, line()) || Math.abs(man.z - front()) < 14) shootFrom(man);
      }
    }
    // Men walk around the machines, not through them.
    if (man.state !== 'fallen')
      for (const machine of armour) {
        const [dx, dz] = [man.x - machine.x, man.z - machine.z];
        if (Math.abs(dx) < 2.7 && Math.abs(dz) < 3.8) man.x += (dx < 0 ? -1 : 1) * Math.min(2.7 - Math.abs(dx), dt * 7);
      }
    const running = man.state === 'run';
    ease(man.pose, running ? POSES.run : man.still, 1 - Math.exp(-dt * (man.state === 'fallen' ? 7 : 11)));
    if (running) {
      man.pose.left = Math.sin(man.stride) * 0.95;
      man.pose.right = -man.pose.left;
      man.pose.hip = POSES.run.hip + Math.abs(Math.cos(man.stride)) * 0.07;
    }
    company.place(man.index, man.x, ground.at(man.x, man.z), man.z, man.heading, man.pose);
  };

  /** What a man does once he has caught his breath. */
  const decide = (man: Man) => {
    const now = front();
    man.timer = between(0.4, 1.4);
    if (man.attacker) {
      if (man.reserve && !committed) return;
      const goal = Math.min(man.lag + now, START + 3 + man.lag * 1.2);
      if (man.z - goal > 1.4) {
        let z = Math.max(goal, man.z - between(4, 9));
        const x = man.x + between(-1.6, 1.6);
        // A trench on the way is the best cover there is.
        const shelter = LINES.find((one) => Math.abs(z - one) < 2.4 && now < one + 1);
        if (shelter !== undefined) z = shelter + bend(x) + 0.25;
        go(man, x, z);
      } else if (goal - man.z > 4) go(man, man.x + between(-1, 1), goal > START - 2 ? START + bend(man.x) + 0.25 + (man.index % 3) * 3 : goal);
      else if (random() < 0.4) man.still = man.still === POSES.aim ? POSES.aim : random() < 0.5 ? POSES.prone : POSES.kneel;
      return;
    }
    if (man.line <= 2 && now < LINES[man.line as 0 | 1 | 2] + 1.6 && !withdrawing) {
      man.gunner = false;
      man.line++;
      if (man.line > 2) go(man, man.x + between(-3, 3), REAR - 12);
      else {
        const x = man.x + between(-3, 3);
        go(man, x, LINES[man.line as 1 | 2] + bend(x) - 0.25);
      }
    } else if (!man.gunner && random() < 0.35) man.still = random() < 0.7 ? POSES.aim : POSES.duck;
  };

  const bombard = (dt: number) => {
    if (!started) return;
    const now = front();
    const heavy = look.doctrine === 'barrage' ? 2.8 : 1.1;
    const busy = active && !withdrawing ? 1 : 0.2;
    shells.own += dt * heavy * busy * (0.7 + look.intensity * 0.2) * effects.detail;
    shells.enemy += dt * 0.85 * busy * effects.detail;
    if (shells.own > 1) {
      shells.own -= 1 + random() * 0.4;
      // The creeping barrage walks just ahead of the infantry; other attacks shell the trench.
      const target = LINES[Math.max(0, line())]!;
      const z = look.doctrine === 'barrage' ? now - between(5, 11) : target + between(-3, 3.5);
      strike(between(-HALF_WIDTH, HALF_WIDTH), z, between(0.95, 1.6));
    }
    if (shells.enemy > 1) {
      shells.enemy -= 1 + random() * 0.6;
      strike(between(-HALF_WIDTH, HALF_WIDTH), Math.min(START + 5, now + between(3, 13)), between(0.8, 1.35));
    }
  };

  const fireWeapons = (dt: number) => {
    for (const gun of guns) {
      gun.kick = Math.max(0, gun.kick - dt * 2.5);
      gun.recoil(gun.kick);
      gun.wait -= dt;
      if (gun.wait > 0 || !started) continue;
      gun.wait = between(1.8, 3.6);
      gun.kick = 1;
      const at = new Vector3(gun.x, ground.at(gun.x, gun.z) + 1.8, gun.z + gun.facing * 2.4);
      effects.muzzle(at, 2.4);
      for (let i = 0; i < 3; i++) effects.puff(at, { colour: '#cfcabb', life: 1.8, from: 0.8, to: 2.8, alpha: 0.5, speed: new Vector3(between(-1, 1), 0.8, gun.facing * between(2, 6)) });
    }
    for (const gun of machineGuns) {
      if (!started || !active || gun.gunner.line !== gun.line || !gun.gunner.gunner) continue;
      gun.pause -= dt;
      if (gun.pause > 0) continue;
      gun.next -= dt;
      if (gun.next > 0) continue;
      gun.next = 0.09;
      const target = pick(alive(true).filter((man) => man.z < START && Math.abs(man.z - gun.z) < 32));
      const at = new Vector3(gun.x, ground.at(gun.x, gun.z) + 0.7, gun.z + 0.8);
      const x = (target?.x ?? gun.x) + between(-1.5, 1.5);
      const z = target?.z ?? gun.z + 18;
      effects.muzzle(at, 0.8);
      effects.shoot(at, new Vector3(x, ground.at(x, z) + between(0.2, 1.4), z));
      if (++gun.burst > 8 + random() * 8) {
        gun.burst = 0;
        gun.pause = between(0.7, 2.2);
      }
    }
    for (const machine of armour) {
      const goal = started ? Math.min(START + 11, front() + machine.lag) : machine.z;
      const step = Math.max(-2.2 * dt, Math.min(2.6 * dt, goal - machine.z));
      machine.z += Math.abs(goal - machine.z) > 0.3 ? step : 0;
      const [ahead, behind] = [ground.at(machine.x, machine.z - 2.4), ground.at(machine.x, machine.z + 2.4)];
      const y = Math.max((ahead + behind) / 2, ground.at(machine.x, machine.z) - 0.2);
      machine.group.position.set(machine.x, mix(machine.group.position.y || y, y, Math.min(1, dt * 5)), machine.z);
      machine.group.rotation.x = mix(machine.group.rotation.x, Math.atan2(ahead - behind, 4.8), Math.min(1, dt * 4));
      if (Math.abs(step) > 0.5 * dt && random() < dt * 6) effects.puff(new Vector3(machine.x + between(-1, 1), y + 0.5, machine.z + 3), { colour: '#6f675a', life: 1.4, from: 0.6, to: 1.8, alpha: 0.4, speed: new Vector3(0, 0.8, 0.8) });
      machine.fire -= dt;
      if (machine.fire < 0 && active && !withdrawing) {
        machine.fire = between(1.6, 3.4);
        const at = new Vector3(machine.x + (look.year >= 1915 ? (random() < 0.5 ? 2 : -2) : 0), y + 1.5, machine.z - 2.2);
        effects.muzzle(at, 1.6);
        const z = LINES[Math.max(0, line())]! + between(-1, 2);
        const x = machine.x + between(-6, 6);
        effects.shoot(at, new Vector3(x, ground.at(x, z) + 0.6, z));
      }
    }
    for (const plane of planes) {
      if (!plane.group.visible) {
        plane.wait -= dt;
        if (plane.wait > 0) continue;
        const side = random() < 0.5 ? 1 : -1;
        const forward = plane.side === 'attacker' ? -1 : 1;
        const middle = front();
        plane.from.set(-side * 34, 0, middle - forward * 34);
        plane.to.set(side * 34, 0, middle + forward * 34);
        plane.t = 0;
        plane.group.visible = true;
      }
      plane.t += (dt * 21) / plane.from.distanceTo(plane.to);
      const at = plane.from.clone().lerp(plane.to, plane.t);
      // It dips over the lines and climbs away.
      const height = 9 + Math.abs(plane.t - 0.5) * 12 + ground.at(at.x, at.z) * 0.6;
      plane.group.position.set(at.x, height, at.z);
      plane.group.rotation.set(plane.t < 0.5 ? -0.12 : 0.1, Math.atan2(-(plane.to.x - plane.from.x), -(plane.to.z - plane.from.z)), Math.sin(plane.t * 7) * 0.22, 'YXZ');
      if (plane.t >= 1) {
        plane.group.visible = false;
        plane.wait = between(5, 10);
      }
    }
  };

  const advance = (dt: number) => {
    if (!active) return;
    active.t = Math.min(1, active.t + (dt / active.seconds) * (withdrawing ? 3 : 1));
    const { before, after, t, falls } = active;
    // Even an attack that gains nothing leaves the trench, reaches the wire and is thrown back.
    const rush = 15 * Math.sin(Math.PI * t) * Math.max(0, 1 - (after.progress - before.progress) / 30);
    shown = mix(before.progress, after.progress, smooth(0.08, 0.92, t)) + rush;
    for (const side of ['attacker', 'defender'] as const) {
      const due = Math.round(falls[side] * smooth(0.12, 0.95, t));
      if (falls.done[side] < due && fall(side === 'attacker')) falls.done[side]++;
    }
    active.tick(t);
    if (t >= 1) {
      const { done } = active;
      shown = after.progress;
      active = null;
      done();
    }
  };

  // Frames, with quality that follows what the phone can do.
  let last = performance.now();
  let slow = 0;
  let frame = 0;
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    const real = (now - last) / 1000;
    last = now;
    const dt = Math.min(real, 0.05);
    time += dt;
    slow = Math.max(0, slow + (real > 0.029 ? 1 : -1));
    if (slow > 50) {
      slow = 0;
      if (ratio > 1.25) ratio = Math.max(1.25, ratio - 0.35);
      else if (effects.detail > 0.6) effects.detail = 0.6;
      else if (sun.castShadow) sun.castShadow = false;
      resize();
    }
    advance(dt);
    bombard(dt);
    fireWeapons(dt);
    for (const man of men) moveMan(man, dt);
    companies.attacker.flush();
    companies.defender.flush();
    effects.update(dt);

    const bearer = men[0]!;
    flags.attacker.group.position.set(bearer.x + 0.4, ground.at(bearer.x, bearer.z), bearer.z);
    const back = LINES[Math.min(2, Math.max(0, line()) + 1) as 0 | 1 | 2];
    const pole = flags.defender.group.position;
    const poleZ = mix(pole.z || back, shown >= 100 ? REAR - 20 : back + bend(4) - 1.8, Math.min(1, dt * 1.5));
    pole.set(4, ground.at(4, poleZ), poleZ);
    flags.attacker.wave(time);
    flags.defender.wave(time + 2);

    shake *= Math.exp(-dt * 7);
    across = mix(across, wanted, Math.min(1, dt * 0.9));
    if (!chosen) {
      const goal = front() + (facing > 0 ? -1 : 2);
      focus.z = mix(focus.z, goal, Math.min(1, dt * 0.8));
    }
    aim(time);
    renderer.render(scene, camera);
  };
  frame = requestAnimationFrame(draw);

  return {
    async play(before, after, tick) {
      if (!started) {
        shown = before.progress;
        if (before.progress > 4) for (const man of men) if (man.attacker && !man.reserve) man.timer = random();
        started = true;
        await new Promise((resolve) => setTimeout(resolve, OPENING_SECONDS * 1000));
      }
      if (after.reserveUsed) committed = true;
      await new Promise<void>((done) => {
        active = { before, after, t: 0, seconds: PHASE_SECONDS, falls: { ...fallen(before, after, look.men, figures), done: { attacker: 0, defender: 0 } }, tick, done };
      });
    },
    commit() {
      committed = true;
      for (const man of men) if (man.reserve) man.timer = random() * 0.8;
    },
    withdraw() {
      withdrawing = true;
    },
    destroy() {
      cancelAnimationFrame(frame);
      watcher.disconnect();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', moved);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      scene.traverse((item) => {
        const { geometry, material } = item as Partial<{ geometry: { dispose(): void }; material: { map?: { dispose(): void } | null; dispose(): void } }>;
        geometry?.dispose();
        material?.map?.dispose();
        material?.dispose();
      });
      renderer.dispose();
      // Safari frees the graphics memory only when told to.
      renderer.forceContextLoss();
    },
  };
}
