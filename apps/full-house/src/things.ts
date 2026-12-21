import {
  BoxGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry,
  type BufferGeometry,
} from 'three';
import type { Thing } from './model';

type Triple = [x: number, y: number, z: number];

/** Each thing stands on y = 0, is at most about 0.85 high and faces +z. */
class Builder {
  readonly group = new Group();

  add(geometry: BufferGeometry, color: string, at: Triple, { turn = [0, 0, 0], size = [1, 1, 1], glow = 0.28 }: { turn?: Triple; size?: Triple; glow?: number } = {}) {
    const mesh = new Mesh(geometry, new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.75 }));
    mesh.position.set(...at);
    mesh.rotation.set(...turn);
    mesh.scale.set(...size);
    this.group.add(mesh);
    return this;
  }
}

const ball = (r: number) => new SphereGeometry(r, 20, 14);
const rod = (top: number, bottom: number, h: number) => new CylinderGeometry(top, bottom, h, 24);
const box = (w: number, h: number, d: number) => new BoxGeometry(w, h, d);

const BUILD: Record<Thing, (b: Builder) => void> = {
  lamp(b) {
    b.add(rod(0.14, 0.16, 0.04), '#7a3f20', [0, 0.02, 0])
      .add(rod(0.018, 0.018, 0.46), '#7a3f20', [0, 0.25, 0])
      .add(rod(0.11, 0.23, 0.26), '#fff3cf', [0, 0.56, 0], { glow: 0.95 });
  },
  plant(b) {
    b.add(rod(0.16, 0.11, 0.22), '#d9603b', [0, 0.11, 0]).add(rod(0.18, 0.18, 0.05), '#b94a2a', [0, 0.23, 0]);
    for (let i = 0; i < 9; i++) {
      const angle = (i / 9) * Math.PI * 2;
      const lean = i % 3 === 0 ? 0.25 : 0.75;
      b.add(ball(0.1), i % 2 ? '#2f9e63' : '#1f7d4e', [Math.sin(angle) * lean * 0.24, 0.46 + (1 - lean) * 0.2, Math.cos(angle) * lean * 0.16], {
        turn: [Math.cos(angle) * lean, 0, -Math.sin(angle) * lean],
        size: [0.55, 1.9, 0.35],
      });
    }
  },
  cat(b) {
    const fur = '#4a3347';
    b.add(ball(0.2), fur, [0, 0.2, 0], { size: [0.95, 1.1, 0.85] })
      .add(ball(0.14), fur, [0, 0.49, 0.05])
      .add(new ConeGeometry(0.055, 0.12, 4), fur, [-0.08, 0.62, 0.05], { turn: [0, 0.78, 0.18] })
      .add(new ConeGeometry(0.055, 0.12, 4), fur, [0.08, 0.62, 0.05], { turn: [0, 0.78, -0.18] })
      .add(ball(0.024), '#ffe27a', [-0.05, 0.51, 0.175], { glow: 1 })
      .add(ball(0.024), '#ffe27a', [0.05, 0.51, 0.175], { glow: 1 })
      .add(ball(0.016), '#ff9aa8', [0, 0.465, 0.19])
      .add(ball(0.085), '#f6ece8', [0, 0.27, 0.13], { size: [0.9, 1.3, 0.6] })
      .add(new TorusGeometry(0.15, 0.033, 10, 20, 3.4), fur, [0.2, 0.12, 0.05], { turn: [1.2, 0, 2.6] });
  },
  guitar(b) {
    const lean: Triple = [0, 0, -0.16];
    const flat: Triple = [Math.PI / 2, 0, 0];
    b.add(rod(0.19, 0.19, 0.09), '#c8642b', [-0.04, 0.19, 0], { turn: flat })
      .add(rod(0.14, 0.14, 0.09), '#c8642b', [0, 0.38, 0], { turn: flat })
      .add(rod(0.055, 0.055, 0.1), '#42201a', [-0.015, 0.31, 0.002], { turn: flat })
      .add(box(0.05, 0.36, 0.04), '#5b2c1c', [0.06, 0.6, 0.04], { turn: lean })
      .add(box(0.085, 0.1, 0.045), '#42201a', [0.095, 0.8, 0.04], { turn: lean })
      .add(box(0.12, 0.02, 0.03), '#42201a', [-0.05, 0.14, 0.05], { turn: lean });
  },
  books(b) {
    const spines: [number, number, string][] = [[0.1, 0.46, '#2f5fd0'], [0.08, 0.38, '#e8574a'], [0.12, 0.5, '#f7f3ea'], [0.08, 0.42, '#2a9d78']];
    let x = -0.33;
    for (const [w, h, color] of spines) {
      b.add(box(w - 0.008, h, 0.26), color, [x + w / 2, h / 2, 0]);
      x += w;
    }
    b.add(box(0.08, 0.42, 0.26), '#8b5cf6', [x + 0.1, 0.215, 0], { turn: [0, 0, 0.26] })
      .add(rod(0.06, 0.05, 0.12), '#ffffff', [0.3, 0.06, 0.12])
      .add(new TorusGeometry(0.035, 0.012, 8, 16), '#ffffff', [0.365, 0.06, 0.12]);
  },
  balloon(b) {
    b.add(box(0.24, 0.18, 0.22), '#2f5fd0', [0, 0.09, 0])
      .add(box(0.05, 0.19, 0.23), '#ffd35e', [0, 0.095, 0])
      .add(rod(0.006, 0.006, 0.32), '#fff8e6', [0, 0.32, 0], { turn: [0, 0, 0.05] })
      .add(ball(0.17), '#ef4d55', [-0.01, 0.62, 0], { size: [1, 1.15, 1], glow: 0.4 })
      .add(new ConeGeometry(0.035, 0.05, 12), '#ef4d55', [-0.01, 0.425, 0])
      .add(ball(0.035), '#ffffff', [-0.07, 0.69, 0.13], { glow: 0.7 });
  },
  cake(b) {
    b.add(rod(0.32, 0.32, 0.025), '#ffffff', [0, 0.013, 0])
      .add(rod(0.26, 0.26, 0.17), '#f39ab0', [0, 0.11, 0])
      .add(rod(0.265, 0.265, 0.04), '#fff6ea', [0, 0.2, 0])
      .add(rod(0.17, 0.17, 0.14), '#f39ab0', [0, 0.29, 0])
      .add(rod(0.175, 0.175, 0.035), '#fff6ea', [0, 0.365, 0]);
    for (const x of [-0.09, 0, 0.09]) {
      b.add(rod(0.013, 0.013, 0.13), '#63bdf7', [x, 0.445, 0]).add(ball(0.026), '#ffd35e', [x, 0.535, 0], { size: [0.8, 1.5, 0.8], glow: 1.6 });
    }
  },
  telescope(b) {
    const aim: Triple = [0.25, 0, -0.95];
    for (const angle of [0.4, 2.5, 4.6]) {
      b.add(rod(0.012, 0.016, 0.44), '#6b3a22', [Math.sin(angle) * 0.09, 0.21, Math.cos(angle) * 0.09], {
        turn: [-Math.cos(angle) * 0.4, 0, Math.sin(angle) * 0.4],
      });
    }
    b.add(new CapsuleGeometry(0.035, 0.03, 6, 12), '#d8a23a', [0, 0.43, 0])
      .add(rod(0.065, 0.05, 0.42), '#d8a23a', [0.06, 0.53, 0.02], { turn: aim })
      .add(rod(0.078, 0.078, 0.07), '#6b3a22', [0.22, 0.645, 0.05], { turn: aim })
      .add(rod(0.032, 0.032, 0.1), '#6b3a22', [-0.135, 0.39, -0.01], { turn: aim });
  },
};

export function buildThing(thing: Thing): Group {
  const b = new Builder();
  BUILD[thing](b);
  return b.group;
}
