import {
  AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CircleGeometry, Color, ConeGeometry, CylinderGeometry,
  DirectionalLight, ExtrudeGeometry, Group, HemisphereLight, IcosahedronGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NeutralToneMapping, PCFShadowMap, Path, PerspectiveCamera, PlaneGeometry, Points, PointsMaterial, Raycaster, Scene, Shape, SphereGeometry,
  SRGBColorSpace, Vector2, Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three';
import { LIGHTS, type Light, type Neighbour, type Phase, type Thing } from './model';
import { buildThing } from './things';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

const CELL_W = 1.5;
const CELL_H = 1.62;
const GROUND_H = 1.85;
const WALL = 0.16;
/** Depth of the rooms behind the windows. */
const GAP = 0.95;
const DEPTH = 3.4;
const WINDOW: [number, number] = [1.02, 1];
const ATTIC: [number, number] = [1.06, 1.06];
const MAX_WINDOWS = 49;

interface Mood {
  fill: [string, string, number];
  sun: [string, number, [number, number, number]];
  grass: string;
  glow: number;
  stars: number;
}

const MOODS: Record<Phase, Mood> = {
  night: { fill: ['#b4c1ff', '#4a5590', 2.3], sun: ['#cfdaff', 2.1, [-5, 9, 7]], grass: '#2f5a63', glow: 1, stars: 1 },
  dawn: { fill: ['#ffeee4', '#8f8fb8', 3], sun: ['#ffd9b8', 3, [-8, 5, 7]], grass: '#6fae72', glow: 0.55, stars: 0.15 },
  day: { fill: ['#ffffff', '#a9bdb6', 3.2], sun: ['#fff4dc', 3.2, [-5, 10, 8]], grass: '#6fb565', glow: 0.22, stars: 0 },
  dusk: { fill: ['#e0dcff', '#7a6ea6', 2.9], sun: ['#ffd0ae', 2.8, [-8, 5, 7]], grass: '#4c8468', glow: 0.9, stars: 0.5 },
};

interface WindowView {
  id: string | null;
  centre: Vector3;
  room: MeshBasicMaterial;
  halo: MeshBasicMaterial;
  stage: Group;
  thing: Thing | null;
  name: MeshBasicMaterial | null;
  hit: Mesh;
  colour: Color;
  /** Brightness now and where it is going: 0 dark, 0.6 not here today, 1 here today. */
  level: number;
  goal: number;
  /** Seconds until the light reacts, so windows come on one after another. */
  delay: number;
  since: number;
}

const DARK = new Color('#10183d');
const NAME_DARK = new Color('#a9b6ea');
const NAME_LIT = new Color('#ffe2a0');

const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));

/** Runs from 0 to 1 and overshoots a little on the way. */
const bounce = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;

const soft = (color: string, roughness = 0.85) => new MeshStandardMaterial({ color, roughness });

function roundedRect<T extends Path>(path: T, w: number, h: number, r: number, cx = 0, cy = 0): T {
  const [l, b] = [cx - w / 2, cy - h / 2];
  path.moveTo(l + r, b);
  path.lineTo(l + w - r, b);
  path.absarc(l + w - r, b + r, r, -Math.PI / 2, 0, false);
  path.lineTo(l + w, b + h - r);
  path.absarc(l + w - r, b + h - r, r, 0, Math.PI / 2, false);
  path.lineTo(l + r, b + h);
  path.absarc(l + r, b + h - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(l, b + r);
  path.absarc(l + r, b + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}

function glowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const fade = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  fade.addColorStop(0, 'rgba(255,255,255,1)');
  fade.addColorStop(0.35, 'rgba(255,255,255,.42)');
  fade.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = fade;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

function nameTexture(name: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 384;
  canvas.height = 88;
  const g = canvas.getContext('2d')!;
  let size = 60;
  do g.font = `700 ${size}px "Plus Jakarta Sans Variable", system-ui, sans-serif`;
  while (g.measureText(name).width > 372 && (size -= 2) > 30);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(name, 192, 46, 376);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** The inside of a room, brightest at the back wall, so it reads as lit from within. */
function roomGeometry(w: number, h: number, d: number) {
  const geometry = new BoxGeometry(w, h, d);
  const shade = [0.74, 0.86, 0.94, 0.62, 1, 1];
  const colors = new Float32Array(24 * 3);
  for (let i = 0; i < 24; i++) colors.fill(shade[Math.floor(i / 4)]!, i * 3, i * 3 + 3);
  geometry.setAttribute('color', new BufferAttribute(colors, 3));
  // Flips the faces inward.
  geometry.scale(-1, 1, 1);
  return geometry;
}

/** How wide and high the house must be for this many windows: one in the attic, the rest in rows around the door. */
function houseSize(count: number): { cols: number; floors: number } {
  const cols = count <= 12 ? 3 : count <= 25 ? 5 : 7;
  return { cols, floors: Math.max(0, Math.ceil((count - cols) / cols)) };
}

export class HouseScene {
  onPick: (id: string | null) => void = () => {};

  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(26, 1, 0.5, 200);
  private readonly fill = new HemisphereLight();
  private readonly sun = new DirectionalLight();
  private readonly glowMap = glowTexture();
  private readonly stars: Points<BufferGeometry, PointsMaterial>;
  private readonly grass = soft('#4c8468');
  private house = new Group();
  private garden = new Group();
  private windows: WindowView[] = [];
  private smoke: Mesh<SphereGeometry, MeshBasicMaterial>[] = [];
  private readonly chimney = new Vector3();
  private layout = '';
  private size = { w: 5, h: 5, cols: 0, floors: 0 };
  private mood: Mood = MOODS.dusk;
  private insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private focusId: string | null = null;
  private visitor: { id: string; until: number } | null = null;
  private readonly look = { target: new Vector3(0, 2, 0), yaw: 0.34, pitch: 0.1, distance: 30, x: 0, y: 0 };
  private readonly turn = { yaw: 0.34, pitch: 0.1, speed: 0 };
  private settled = false;
  private grown = 1;
  private clock = 0;
  private last = 0;
  private awakeUntil = 0;
  private frame = 0;
  private readonly calm = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true });
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.normalBias = 0.04;
    this.sun.shadow.radius = 4;
    this.scene.add(this.fill, this.sun, this.sun.target);

    const points = new Float32Array(660).map((_, i) => {
      const n = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      return i % 3 === 0 ? n * 48 : i % 3 === 1 ? Math.abs(n) * 34 - 4 : -34;
    });
    this.stars = new Points(
      new BufferGeometry().setAttribute('position', new BufferAttribute(points, 3)) as BufferGeometry,
      new PointsMaterial({ map: this.glowMap, size: 0.42, transparent: true, depthWrite: false, blending: AdditiveBlending, toneMapped: false }),
    );
    this.scene.add(this.stars);

    this.listen();
    new ResizeObserver(() => this.resize()).observe(canvas);
    document.addEventListener('visibilitychange', () => this.wake());
    // The renderer uploads the house again by itself; only the shadows, drawn once, need drawing again.
    canvas.addEventListener('webglcontextrestored', () => {
      this.renderer.shadowMap.needsUpdate = true;
      this.wake();
    });
    this.resize();
  }

  setPhase(phase: Phase) {
    this.mood = MOODS[phase];
    const { fill, sun, grass, stars } = this.mood;
    this.fill.color.set(fill[0]);
    this.fill.groundColor.set(fill[1]);
    this.fill.intensity = fill[2];
    this.sun.color.set(sun[0]);
    this.sun.intensity = sun[1];
    this.sun.position.set(...sun[2]).multiplyScalar(2);
    this.grass.color.set(grass);
    this.stars.material.opacity = stars;
    this.renderer.shadowMap.needsUpdate = true;
    this.wake();
  }

  setInsets(insets: Insets) {
    this.insets = insets;
    this.wake(2);
  }

  focus(id: string | null) {
    this.focusId = id;
    this.visitor = null;
    this.wake();
  }

  /** Briefly flies to a window whose light just came on, unless the viewer is looking at another one. */
  visit(id: string) {
    if (!this.focusId) this.visitor = { id, until: this.clock + 4.2 };
    this.wake();
  }

  setPeople(people: Neighbour[], label: (p: Neighbour) => string) {
    const shown = people.slice(0, MAX_WINDOWS);
    const size = houseSize(shown.length);
    const layout = JSON.stringify(shown.map((p) => [p.id, label(p)]));
    const first = this.windows.length === 0;
    if (layout !== this.layout) {
      const before = new Map(this.windows.map((w) => [w.id, w]));
      const grew = size.cols !== this.size.cols || size.floors !== this.size.floors;
      this.layout = layout;
      this.build(shown.map((p) => ({ id: p.id, label: label(p) })), size.cols, size.floors);
      for (const w of this.windows) {
        const old = w.id === null ? undefined : before.get(w.id);
        if (old) Object.assign(w, { level: old.level, goal: old.goal, delay: old.delay, since: old.since });
      }
      if (first || grew) this.grown = 0;
    }
    shown.forEach((p, i) => {
      const w = this.windows[i]!;
      const goal = p.lit ? (p.today ? 1 : 0.6) : 0;
      if (goal !== w.goal) {
        if (w.goal === 0) w.since = 0;
        w.delay = first ? 1 + i * 0.22 : w.goal === 0 ? 1 : 0;
        w.goal = goal;
      }
      this.decorate(w, p.thing, p.light);
    });
    this.wake();
  }

  private decorate(w: WindowView, thing: Thing, light: Light) {
    w.colour.set(LIGHTS[light]);
    if (w.thing === thing) return;
    if (w.thing !== null) w.since = 0.5;
    w.thing = thing;
    this.dispose(w.stage);
    w.stage.clear();
    w.stage.add(buildThing(thing));
  }

  private dispose(root: Object3D) {
    root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      (o.geometry as BufferGeometry).dispose();
      const m = o.material as Material;
      if (m === this.grass) return;
      if (m instanceof MeshBasicMaterial && m.map !== this.glowMap) m.map?.dispose();
      m.dispose();
    });
  }

  private build(people: { id: string; label: string }[], cols: number, floors: number) {
    for (const part of [this.house, this.garden]) {
      this.dispose(part);
      this.scene.remove(part);
    }
    this.house = new Group();
    this.garden = new Group();
    this.windows = [];

    const w = cols * CELL_W + 0.55;
    const wallTop = GROUND_H + floors * CELL_H;
    const peak = cols === 3 ? 2.35 : cols === 5 ? 3 : 3.6;
    const front = DEPTH / 2;
    this.size = { w, h: wallTop + peak, cols, floors };

    const spots = [{ x: 0, y: wallTop + (cols === 3 ? 0.84 : 1.05), attic: true }];
    for (let f = floors; f >= 0; f--) {
      for (let c = 0; c < cols; c++) {
        if (f === 0 && c === (cols - 1) / 2) continue;
        spots.push({ x: (c - (cols - 1) / 2) * CELL_W, y: f === 0 ? 1.12 : GROUND_H + (f - 1) * CELL_H + 0.89, attic: false });
      }
    }

    const outline = () =>
      new Shape([new Vector2(-w / 2, 0), new Vector2(w / 2, 0), new Vector2(w / 2, wallTop), new Vector2(0, wallTop + peak), new Vector2(-w / 2, wallTop)]);
    const blue = '#4a60c4';
    const face = outline();
    for (const s of spots) {
      const [ww, wh] = s.attic ? ATTIC : WINDOW;
      face.holes.push(roundedRect(new Path(), ww, wh, s.attic ? ww / 2 - 0.01 : 0.14, s.x, s.y));
    }
    this.solid(new ExtrudeGeometry(face, { depth: WALL, bevelEnabled: false, curveSegments: 8 }), soft(blue), 0, 0, front - WALL);
    this.solid(new ExtrudeGeometry(outline(), { depth: DEPTH - GAP - WALL, bevelEnabled: false }), soft(blue), 0, 0, -front);
    for (const side of [-1, 1]) {
      this.solid(new BoxGeometry(WALL, wallTop, GAP + 0.02), soft(blue), (side * (w - WALL)) / 2, wallTop / 2, front - WALL - GAP / 2);
    }

    const slope = Math.hypot(w / 2, peak);
    const angle = Math.atan2(peak, w / 2);
    const overhang = 0.45;
    for (const side of [-1, 1]) {
      const along = slope / 2 + overhang / 2 - 0.02;
      const roof = this.solid(new BoxGeometry(slope + overhang, 0.2, DEPTH + 0.5), soft('#ffc94a', 0.7), 0, 0, 0);
      roof.position.set(side * (Math.cos(angle) * along + Math.sin(angle) * 0.1), wallTop + peak - Math.sin(angle) * along + Math.cos(angle) * 0.1, 0);
      roof.rotation.z = -side * angle;
    }
    const ridge = this.solid(new CylinderGeometry(0.16, 0.16, DEPTH + 0.5, 20), soft('#ffc94a', 0.7), 0, wallTop + peak + 0.1, 0);
    ridge.rotation.x = Math.PI / 2;
    const chimneyX = w * 0.27;
    const roofY = wallTop + peak * (1 - chimneyX / (w / 2));
    this.solid(new BoxGeometry(0.55, 1.5, 0.55), soft('#e0594a'), chimneyX, roofY + 0.45, -0.6);
    this.solid(new BoxGeometry(0.7, 0.16, 0.7), soft('#f5f7fd'), chimneyX, roofY + 1.24, -0.6);
    this.chimney.set(chimneyX, roofY + 1.4, -0.6);
    this.smoke = Array.from({ length: 6 }, () => {
      const puff = new Mesh(new SphereGeometry(0.22, 14, 10), new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
      this.house.add(puff);
      return puff;
    });

    this.buildDoor(front);
    spots.forEach((s, i) => this.buildWindow(s, front, people[i] ?? null));
    this.buildGarden(w, front);
    this.scene.add(this.house, this.garden);

    const reach = Math.max(w, this.size.h) * 0.75 + 5;
    Object.assign(this.sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 60 });
    this.sun.target.position.set(0, this.size.h / 3, 0);
    this.sun.shadow.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
  }

  private solid(geometry: BufferGeometry, material: Material, x: number, y: number, z: number, parent: Object3D = this.house) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  private buildDoor(front: number) {
    const arch = (w: number, h: number, depth: number) => {
      const shape = new Shape();
      shape.moveTo(-w / 2, 0);
      shape.lineTo(w / 2, 0);
      shape.lineTo(w / 2, h - w / 2);
      shape.absarc(0, h - w / 2, w / 2, 0, Math.PI, false);
      return new ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 20 });
    };
    this.solid(arch(1.04, 1.6, 0.06), soft('#f5f7fd'), 0, 0.12, front);
    this.solid(arch(0.86, 1.5, 0.1), soft('#e5463b'), 0, 0.12, front);
    const pane = this.solid(new CircleGeometry(0.17, 24), new MeshBasicMaterial({ color: '#ffd98a', toneMapped: false }), 0, 1.2, front + 0.11);
    pane.castShadow = false;
    this.solid(new SphereGeometry(0.05, 14, 10), soft('#ffc94a'), 0.3, 0.72, front + 0.13);
    this.solid(new BoxGeometry(1.5, 0.12, 0.8), soft('#c9d2f2'), 0, 0.06, front + 0.36);
  }

  private buildWindow(spot: { x: number; y: number; attic: boolean }, front: number, person: { id: string; label: string } | null) {
    const { x, y, attic } = spot;
    const [w, h] = attic ? ATTIC : WINDOW;
    const radius = attic ? w / 2 - 0.01 : 0.14;
    const ring = roundedRect(new Shape(), w + 0.16, h + 0.16, attic ? radius + 0.08 : 0.19);
    ring.holes.push(roundedRect(new Path(), w - 0.02, h - 0.02, attic ? radius - 0.015 : 0.13));
    this.solid(new ExtrudeGeometry(ring, { depth: 0.09, bevelEnabled: false, curveSegments: 10 }), soft('#f5f7fd'), x, y, front);
    this.solid(new BoxGeometry(w + 0.34, 0.09, 0.26), soft('#f5f7fd'), x, y - h / 2 - 0.09, front + 0.13);

    const room = new MeshBasicMaterial({ color: DARK, vertexColors: true, toneMapped: false });
    const inside = new Mesh(roomGeometry(w + 0.14, h + 0.1, GAP), room);
    inside.position.set(x, y, front - WALL - GAP / 2 + 0.01);
    this.house.add(inside);

    const stage = new Group();
    stage.position.set(x, y - h / 2 - 0.02, front - 0.42);
    this.house.add(stage);

    const halo = new MeshBasicMaterial({ map: this.glowMap, transparent: true, opacity: 0, depthWrite: false, blending: AdditiveBlending, toneMapped: false });
    const shine = new Mesh(new PlaneGeometry(w * 2.5, h * 2.5), halo);
    shine.position.set(x, y, front + 0.28);
    this.house.add(shine);

    let name: MeshBasicMaterial | null = null;
    if (person) {
      name = new MeshBasicMaterial({ map: nameTexture(person.label), transparent: true, depthWrite: false, toneMapped: false });
      const plate = new Mesh(new PlaneGeometry(1.36, 0.312), name);
      plate.position.set(x, y - h / 2 - 0.29, front + 0.02);
      this.house.add(plate);
    } else {
      const shutter = new Shape();
      roundedRect(shutter, w, h, radius);
      this.solid(new ExtrudeGeometry(shutter, { depth: 0.04, bevelEnabled: false }), soft('#3a4da6'), x, y, front - 0.08);
      for (const dy of [-0.24, 0, 0.24]) this.solid(new BoxGeometry(w * 0.66, 0.035, 0.03), soft('#5f74d6'), x, y + dy, front - 0.03);
    }
    const hit = new Mesh(new PlaneGeometry(w + 0.3, h + 0.6), new MeshBasicMaterial({ visible: false }));
    hit.position.set(x, y - 0.15, front + 0.25);
    this.house.add(hit);
    this.windows.push({
      id: person?.id ?? null, centre: new Vector3(x, y - 0.12, front), room, halo, stage, thing: null, name, hit,
      colour: new Color(LIGHTS.sun), level: 0, goal: 0, delay: 0, since: 9,
    });
  }

  private buildGarden(w: number, front: number) {
    const radius = w / 2 + 2.6;
    const edge = w / 2;
    const garden = this.garden;
    this.solid(new CylinderGeometry(radius, radius * 0.98, 0.45, 80), this.grass, 0, -0.225, 0, garden);
    this.solid(new CylinderGeometry(radius * 0.98, radius * 0.7, 0.8, 80), soft('#7a5a52'), 0, -0.85, 0, garden);
    const path = Math.max(3, Math.round((radius - front - 1.1) / 0.75));
    for (let i = 0; i < path; i++) {
      const stone = this.solid(new CylinderGeometry(0.42, 0.45, 0.08, 18), soft('#c9d2f2'), Math.sin(i * 1.7) * 0.16, 0.02, front + 1.1 + i * 0.75, garden);
      stone.scale.z = 0.62;
    }
    const pine = (x: number, z: number, s: number) => {
      const tree = new Group();
      this.solid(new CylinderGeometry(0.11, 0.14, 0.5, 10), soft('#6b4534'), 0, 0.25, 0, tree);
      for (const [r, h, y] of [[0.78, 1.1, 0.95], [0.62, 1, 1.6], [0.44, 0.9, 2.2]] as const) {
        this.solid(new ConeGeometry(r, h, 24), soft('#1f6f62'), 0, y, 0, tree);
      }
      tree.position.set(x, 0, z);
      tree.scale.setScalar(s);
      garden.add(tree);
    };
    const bush = (x: number, z: number, s: number, color: string) =>
      this.solid(new IcosahedronGeometry(0.5, 4), soft(color), x, 0.3 * s, z, garden).scale.set(s, s * 0.85, s);
    pine(-edge - 1.3, 0.4, 1.1);
    pine(-edge - 0.8, -1.5, 0.85);
    pine(edge + 1.2, -0.9, 1.25);
    bush(edge + 0.7, front + 0.1, 0.95, '#2d8467');
    bush(edge + 1.3, front - 0.3, 0.7, '#37977a');
    bush(-edge - 0.5, front + 0.15, 0.85, '#2d8467');
    for (const [x, z, color] of [[-1.2, 1.7, '#ff7f96'], [-1.5, 1.45, '#ffc94a'], [-1.85, 1.65, '#f5f7fd'], [1.2, 1.6, '#ffc94a'], [1.5, 1.85, '#ff7f96'], [1.75, 1.5, '#f5f7fd']] as const) {
      this.solid(new CylinderGeometry(0.015, 0.015, 0.2, 6), soft('#2d8467'), x, 0.1, front + z, garden);
      this.solid(new SphereGeometry(0.08, 12, 8), soft(color), x, 0.22, front + z, garden);
    }
    const post = new Group();
    this.solid(new CylinderGeometry(0.05, 0.05, 0.85, 10), soft('#6b4534'), 0, 0.42, 0, post);
    this.solid(new BoxGeometry(0.34, 0.28, 0.5), soft('#e5463b'), 0, 0.95, 0, post);
    this.solid(new BoxGeometry(0.03, 0.2, 0.06), soft('#ffc94a'), 0.19, 1.08, 0.05, post);
    post.position.set(2.35, 0, front + 1.25);
    post.rotation.y = -0.35;
    garden.add(post);
  }

  private listen() {
    let start: { x: number; y: number; yaw: number; pitch: number; moved: boolean } | null = null;
    let lastX = 0;
    const { canvas, turn } = this;
    canvas.addEventListener('pointerdown', (e) => {
      start = { x: e.clientX, y: e.clientY, yaw: turn.yaw, pitch: turn.pitch, moved: false };
      lastX = e.clientX;
      turn.speed = 0;
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!start) {
        canvas.style.cursor = this.windowAt(e)?.id ? 'pointer' : 'grab';
        return;
      }
      const [dx, dy] = [e.clientX - start.x, e.clientY - start.y];
      if (!start.moved && Math.hypot(dx, dy) < 7) return;
      start.moved = true;
      turn.yaw = start.yaw - dx * 0.006;
      turn.pitch = clamp(start.pitch + dy * 0.004, -0.04, 0.75);
      turn.speed = (lastX - e.clientX) * 0.006;
      lastX = e.clientX;
      this.wake();
    });
    const end = (e: PointerEvent) => {
      if (start && !start.moved && e.type === 'pointerup') this.onPick(this.windowAt(e)?.id ?? null);
      start = null;
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  private windowAt(e: PointerEvent): WindowView | undefined {
    if (Math.cos(this.look.yaw) < 0.1) return undefined;
    const box = this.canvas.getBoundingClientRect();
    const ray = new Raycaster();
    ray.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), this.camera);
    const hit = ray.intersectObjects(this.windows.map((w) => w.hit))[0];
    return this.windows.find((w) => w.hit === hit?.object);
  }

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.settled = false;
    this.wake(2);
  }

  /** Draws for a while, then stops, so an open app on a kitchen tablet doesn't keep the processor busy. */
  private wake(seconds = 14) {
    this.awakeUntil = Math.max(this.awakeUntil, performance.now() + seconds * 1000);
    if (this.frame || document.hidden) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  private readonly tick = (now: number) => {
    this.frame = 0;
    const dt = clamp((now - this.last) / 1000, 0, 0.05);
    this.last = now;
    this.clock += dt;
    this.animate(dt);
    this.renderer.render(this.scene, this.camera);
    if (now < this.awakeUntil && !document.hidden) this.frame = requestAnimationFrame(this.tick);
  };

  private animate(dt: number) {
    const calm = this.calm.matches;
    if (this.grown < 1) {
      this.grown = calm ? 1 : Math.min(1, this.grown + dt * 1.25);
      this.house.scale.y = Math.max(0.02, bounce(this.grown));
    }

    let anyLit = false;
    for (const w of this.windows) {
      if (w.delay > 0) w.delay -= dt;
      else {
        w.since += dt;
        w.level += (w.goal - w.level) * Math.min(1, dt * 7);
      }
      anyLit ||= w.level > 0.05;
      const flicker = !calm && w.since < 0.5 && Math.sin(w.since * 44) > 0.25 ? 0.35 : 1;
      const level = w.level * flicker;
      w.room.color.copy(DARK).lerp(w.colour, level * 0.97);
      w.halo.color.copy(w.colour);
      w.halo.opacity = level * 0.34 * this.mood.glow;
      w.name?.color.copy(NAME_DARK).lerp(NAME_LIT, w.level);
      const shown = w.goal > 0 && w.delay <= 0;
      w.stage.visible = shown;
      w.stage.scale.setScalar(Math.max(0.001, calm ? 1 : bounce(clamp((w.since - 0.5) / 0.6, 0, 1))));
    }
    this.smoke.forEach((puff, i) => {
      const t = (this.clock * 0.16 + i / this.smoke.length) % 1;
      puff.position.set(this.chimney.x + Math.sin(t * 5 + i) * 0.16 + t * 0.7, this.chimney.y + t * 2.1, this.chimney.z);
      puff.scale.setScalar(0.45 + t * 1.5);
      puff.material.opacity = anyLit ? Math.sin(t * Math.PI) * 0.2 : 0;
    });
    this.moveCamera(dt, calm);
  }

  private moveCamera(dt: number, calm: boolean) {
    if (this.visitor && this.clock > this.visitor.until) this.visitor = null;
    const nearId = this.focusId ?? this.visitor?.id;
    const near = nearId ? this.windows.find((w) => w.id === nearId) : undefined;
    if (Math.abs(this.turn.speed) > 0.0003) {
      this.turn.yaw += this.turn.speed;
      this.turn.speed *= Math.exp(-dt * 4);
    }

    const { clientWidth: vw, clientHeight: vh } = this.canvas;
    const { top, right, bottom, left } = this.insets;
    const [fw, fh] = [Math.max(120, vw - left - right), Math.max(120, vh - top - bottom)];
    const tan = Math.tan((this.camera.fov * Math.PI) / 360);
    const fit = (w: number, h: number) => Math.max((h / 2 / tan) * (vh / fh), (w / 2 / (tan * this.camera.aspect)) * (vw / fw));
    const goal = near
      ? { target: near.centre, yaw: 0.16, pitch: 0.03, distance: fit(3.1, 2.8) }
      : {
          target: new Vector3(0, this.size.h / 2 - 0.5, 0),
          yaw: this.turn.yaw + (calm ? 0 : Math.sin(this.clock * 0.35) * 0.035),
          pitch: this.turn.pitch,
          distance: fit(this.size.w + 3.4, this.size.h + 3) + DEPTH / 2,
        };

    const k = this.settled && !calm ? 1 - Math.exp(-dt * 3.6) : 1;
    this.settled = true;
    const l = this.look;
    l.target.lerp(goal.target, k);
    l.yaw += (goal.yaw - l.yaw) * k;
    l.pitch += (goal.pitch - l.pitch) * k;
    l.distance += (goal.distance - l.distance) * k;
    l.x += (left + fw / 2 - vw / 2 - l.x) * k;
    l.y += (top + fh / 2 - vh / 2 - l.y) * k;
    this.camera.position
      .set(Math.sin(l.yaw) * Math.cos(l.pitch), Math.sin(l.pitch), Math.cos(l.yaw) * Math.cos(l.pitch))
      .multiplyScalar(l.distance)
      .add(l.target);
    this.camera.lookAt(l.target);
    this.camera.far = l.distance + 80;
    this.camera.setViewOffset(vw, vh, -l.x, -l.y, vw, vh);
    this.stars.position.copy(l.target);
    this.stars.rotation.y = l.yaw;
  }
}

