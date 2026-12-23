import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene, WebGLRenderer } from 'three';
import type { NationId } from '../engine/types';
import { Company, createFlag, POSES } from './figures';
import { uniformOf } from './uniforms';

const SIZE = 174; // 58 points on a 3x screen
/** Places in the group, front to back; the first one carries the flag. */
const SPOTS = [[0, 0.1], [-0.85, 0.35], [0.85, 0.3], [-0.45, 1.25], [0.5, 1.2]] as const;

/**
 * Pictures of small groups in uniform for the map, taken once from the same figures as the battles.
 * One hidden canvas makes them all and is given back as soon as the page is quiet.
 */
class Portraits {
  private readonly made = new Map<string, string | null>();
  private renderer: WebGLRenderer | null = null;

  /** `friendly` groups look right, the others look left. */
  get(nation: NationId, thousands: number, friendly: boolean, late: boolean): string | null {
    const count = Math.min(SPOTS.length, 1 + Math.floor(thousands / 90));
    const id = [nation, count, friendly, late && nation === 'france'].join();
    if (!this.made.has(id)) {
      try {
        this.made.set(id, this.draw(nation, count, friendly, late));
      } catch (error) {
        console.warn(error); // without pictures the numbers remain
        this.made.set(id, null);
      }
    }
    return this.made.get(id)!;
  }

  private draw(nation: NationId, count: number, friendly: boolean, late: boolean): string {
    if (!this.renderer) {
      const renderer = new WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
      renderer.setSize(SIZE, SIZE, false);
      this.renderer = renderer;
      setTimeout(() => {
        renderer.dispose();
        renderer.forceContextLoss();
        this.renderer = null;
      }, 0);
    }
    const uniform = uniformOf(nation, late ? 1915 : 1914);
    const scene = new Scene();
    const sun = new DirectionalLight('#fff4e2', 2.6);
    sun.position.set(-3, 6, 5);
    scene.add(sun, new HemisphereLight('#ffffff', '#7c7a70', 1.7));
    const company = new Company(uniform, count, 1.1);
    const heading = Math.PI + (friendly ? 0.75 : -0.75);
    SPOTS.slice(0, count).forEach(([x, z], i) => company.place(i, x, 0, -z, heading, i % 2 ? POSES.aim : POSES.stand));
    company.flush();
    const flag = createFlag(uniform);
    flag.wave(0.4);
    flag.group.position.set(0, 0, -0.75);
    flag.group.rotation.y = 0.15;
    scene.add(company.group, flag.group);
    const camera = new OrthographicCamera(-1.95, 1.95, 3.35, -0.55, 0.1, 40);
    camera.position.set(0, 5, 10);
    camera.lookAt(0, 0, 0);
    this.renderer.render(scene, camera);
    const picture = this.renderer.domElement.toDataURL();
    scene.traverse((item) => {
      const { geometry, material } = item as Partial<{ geometry: { dispose(): void }; material: { dispose(): void } }>;
      geometry?.dispose();
      material?.dispose();
    });
    return picture;
  }
}

export const portraits = new Portraits();
