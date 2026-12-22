// Carved table props (made in Claude 3D Builds, packed by tools/props.py): gate stones, bases, tokens, the board frame and table dressing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

type Prop = 'Gate_A' | 'Gate_B' | 'Unit_base' | 'Desecration_token_1' | 'Board_frame_corner' | 'Board_frame_straight' | 'Skull' | 'Bone_pile' | 'Grimoire' | 'Sea_god_idol';
const LOOK: Record<Prop, [color: string, roughness: number, metalness: number]> = {
  Gate_A: ['#8d8f88', .85, 0], Gate_B: ['#858a88', .85, 0], Unit_base: ['#4a474c', .8, 0], Desecration_token_1: ['#d8a51f', .45, .35],
  Board_frame_corner: ['#8a6431', .42, .6], Board_frame_straight: ['#8a6431', .42, .6],
  Skull: ['#c9b893', .7, 0], Bone_pile: ['#bfae8a', .75, 0], Grimoire: ['#5c2f22', .6, 0], Sea_god_idol: ['#2c4f45', .4, .15],
};
const shapes = new Map<Prop, THREE.BufferGeometry>(), looks = new Map<string, THREE.MeshStandardMaterial>();
let queue: (() => void)[] | null = [];
new GLTFLoader().load('./models/props.glb', (g) => {
  g.scene.traverse((o) => { if ((o as THREE.Mesh).isMesh) shapes.set(o.name as Prop, (o as THREE.Mesh).geometry); });
  const q = queue!; queue = null; for (const f of q) f();
}, undefined, (e) => console.warn('The table props did not load', e));
/** Runs once the props are there: straight away if they already are. */
export const withProps = (f: () => void) => { if (queue) queue.push(f); else f(); };
export function look(p: Prop, color = LOOK[p][0]) {
  const k = p + color;
  if (!looks.has(k)) looks.set(k, new THREE.MeshStandardMaterial({ color, roughness: LOOK[p][1], metalness: LOOK[p][2], vertexColors: true }));
  return looks.get(k)!;
}
/** One prop, `size` wide, `tall` stretching its height. */
export function prop(p: Prop, size: number, tall = 1) {
  const m = new THREE.Mesh(shapes.get(p)!, look(p)); m.scale.set(size, size * tall, size); m.castShadow = m.receiveShadow = true; return m;
}
/** A bronze frame of writhing tentacles around a w by h board. */
export function frame(w: number, h: number) {
  const g = new THREE.Group(), band = .8, mm = band / 26, corner = 52 * mm, piece = 150 * mm, tall = .55, y = -.07;
  const put = (kind: Prop, list: [x: number, z: number, turn: number, stretch: number][], size: number) => {
    const m = new THREE.InstancedMesh(shapes.get(kind)!, look(kind), list.length), o = new THREE.Object3D();
    list.forEach(([x, z, turn, k], i) => { o.position.set(x, y, z); o.rotation.y = turn; o.scale.set(size * k, size * tall, size); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    m.castShadow = m.receiveShadow = true; g.add(m);
  };
  const cx = w / 2 + band - corner / 2, cz = h / 2 + band - corner / 2;
  put('Board_frame_corner', [[-cx, cz, 0, 1], [cx, cz, Math.PI / 2, 1], [cx, -cz, Math.PI, 1], [-cx, -cz, -Math.PI / 2, 1]], corner);
  const rail: [number, number, number, number][] = [];
  const run = (len: number, at: (d: number) => [number, number, number]) => { const n = Math.round(len / piece), each = len / n; for (let i = 0; i < n; i++) rail.push([...at(-len / 2 + (i + .5) * each), each / piece]); };
  const long = w + 2 * band - 2 * corner, short = h + 2 * band - 2 * corner, ex = w / 2 + band / 2, ez = h / 2 + band / 2;
  run(long, (d) => [d, ez, 0]); run(long, (d) => [d, -ez, Math.PI]); run(short, (d) => [ex, d, Math.PI / 2]); run(short, (d) => [-ex, d, -Math.PI / 2]);
  put('Board_frame_straight', rail, piece);
  return g;
}
/** Relics on the table beyond the board: [prop, size, x, z, turn]. */
export function relics() {
  const g = new THREE.Group();
  for (const [p, s, x, z, r] of [['Skull', 1.25, -17.6, -.5, .7], ['Bone_pile', 2, -17.9, 6.6, .4], ['Sea_god_idol', 1.7, 17.9, -.7, -.35], ['Grimoire', 2.3, 18, 6.7, -.3]] as [Prop, number, number, number, number][]) {
    const m = prop(p, s); m.position.set(x, -.07, z); m.rotation.y = r; g.add(m);
  }
  return g;
}
