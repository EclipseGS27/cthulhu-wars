// 3D creatures. Any unit listed in public/models/manifest.json is shown as an animated model; the rest stay painted standees.
// Each GLB stands on y = 0, faces +z, is 1 unit tall (scaled to formation.ts heights) and holds clips named Idle, Attack, Hurt and Death.
// moves.json says when each attack lands and how much faster than life its idle is stored.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { noise, type Sweep } from './vfx';

interface Moves { hits: number[]; idle: number }
type Asset = { name: string; scene: THREE.Group; clips: THREE.AnimationClip[]; moves: Moves; paths: Map<string, Sweep | null>; double?: { root: THREE.Object3D; mixer: THREE.AnimationMixer } };
let book: Record<string, Moves> = {};
const ready = new Map<string, Asset>();
const waiting = new Map<string, ((a: Asset) => void)[]>();
let names: Set<string> | null = null;
const loader = new GLTFLoader();
/** Some hosts refuse to fetch a blob: address, which is how three.js reads the pictures packed inside a model. There, plain image elements do it. */
const blobs = (() => { const u = URL.createObjectURL(new Blob(['x'])); return fetch(u).then(() => true, () => false).finally(() => URL.revokeObjectURL(u)); })();
let plainPictures = false; void blobs.then((ok) => { plainPictures = !ok; });
loader.register((parser) => { if (plainPictures) (parser as unknown as { textureLoader: THREE.Loader }).textureLoader = new THREE.TextureLoader(parser.options.manager); return { name: 'pictures' }; });
const json = (f: string, or: unknown) => fetch(`./models/${f}`).then((r) => (r.ok ? r.json() : or)).catch(() => or);
const manifest = Promise.all([json('manifest.json', []), json('moves.json', {})]).then(([x, y]) => { names = new Set(x as string[]); book = y as typeof book; });

function request(name: string, use: (a: Asset) => void) {
  const a = ready.get(name); if (a) return use(a);
  const q = waiting.get(name); if (q) { q.push(use); return; }
  waiting.set(name, [use]);
  void Promise.all([manifest, blobs]).then(() => {
    if (!names!.has(name)) return;
    loader.load(`./models/${name}.glb`, (g) => {
      const asset: Asset = { name, scene: g.scene, clips: g.animations, moves: book[name] ?? { hits: [], idle: 1 }, paths: new Map() };
      ready.set(name, asset); for (const f of waiting.get(name) ?? []) f(asset); waiting.delete(name);
    }, undefined, (e) => console.warn(`Model ${name} did not load, keeping the standee`, e));
  });
}

/** A thin edge light in the faction's colour, so dark creatures read against a dark table. */
const clock = { value: 0 };
/** Advance the shared writhing of every tentacle and hanging cloth. */
export const writhe = (t: number) => { clock.value = t; };
interface Skin { fury: { value: number }; reveal: { value: number }; flash: { value: number }; gone: { value: number }; ember: { value: THREE.Color }; lagTexture?: { value: THREE.DataTexture }; lagOn: { value: number } }
function rimLit(src: THREE.Material, color: string, sway: boolean, skin: Skin) {
  const m = src.clone() as THREE.MeshStandardMaterial, tint = new THREE.Color(color), lag = !!skin.lagTexture;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { rimTint: { value: tint }, grain: { value: noise() }, swayTime: clock }, skin);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\n vSpot = (modelMatrix * vec4(transformed, 1.)).xyz;');
    if (sway) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _sway; uniform float swayTime, fury;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 q = position * 11.; float w = _sway * (.013 + .02 * fury), tt = swayTime * (1.5 + 2.5 * fury);
          transformed += w * vec3(sin(tt + q.y * 1.3 + q.x * .7) + .5 * sin(tt * 1.7 + q.z * 1.9), .6 * sin(tt * .8 + q.x * 1.1 + q.z), cos(tt * .9 + q.y * 1.5 + q.x) + .5 * cos(tt * 1.6 + q.x * 1.7));`);
    // cloth, fur and fat follow a sprung copy of the skeleton that is always a moment behind
    if (lag) s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute float _soft; uniform highp sampler2D lagTexture; uniform float lagOn;
        mat4 lagBone(float i){ int n = textureSize(lagTexture, 0).x, j = int(i)*4, x = j % n, y = j/n; return mat4(texelFetch(lagTexture, ivec2(x, y), 0), texelFetch(lagTexture, ivec2(x + 1, y), 0), texelFetch(lagTexture, ivec2(x + 2, y), 0), texelFetch(lagTexture, ivec2(x + 3, y), 0)); }`)
      .replace('#include <skinning_vertex>', `vec4 loose = bindMatrix*vec4(transformed, 1.);
        #include <skinning_vertex>
        if (_soft*lagOn > .01) { vec4 l = lagBone(skinIndex.x)*loose*skinWeight.x + lagBone(skinIndex.y)*loose*skinWeight.y + lagBone(skinIndex.z)*loose*skinWeight.z + lagBone(skinIndex.w)*loose*skinWeight.w; vec3 pull = ((bindMatrixInverse*l).xyz - transformed)*_soft*lagOn*.75; transformed += pull*min(1., .085/max(length(pull), 1e-5)); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimTint, ember; uniform float reveal, flash, gone, fury; uniform sampler2D grain; varying vec3 vSpot;')
      .replace('#include <opaque_fragment>', `float rimK = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 4.);
        outgoingLight = outgoingLight * 1.6 + (rimTint * .8 + .06) * rimK * (.42 + .5 * fury);
        if (reveal < 900.) { // a god taking shape: burning threads run up the cloth as it knits together
          float grain_ = .5 + .25 * sin(vSpot.x * 23. + vSpot.y * 9.) * sin(vSpot.z * 19. - vSpot.y * 13.) + .25 * sin(vSpot.x * 57. - vSpot.z * 41. + vSpot.y * 31.), left = reveal - vSpot.y - .7 * grain_;
          if (left < 0.) discard; outgoingLight += (rimTint * 3.4 + .5) * exp(-9. * left);
        }
        if (gone > 0.) { // and one coming apart: it burns away in patches with a hot edge
          float n = .62*texture2D(grain, vSpot.xy*.42 + vSpot.zz*.21).r + .38*texture2D(grain, vSpot.zy*1.3 + vSpot.xx*.5).b, left = n - gone*1.05;
          if (left < 0.) discard; outgoingLight = outgoingLight*(1. - .75*smoothstep(.2, .0, left)) + ember*3.*smoothstep(.06, 0., left) + ember*.4*smoothstep(.2, 0., left);
        }
        outgoingLight += (outgoingLight*.9 + ember*.22 + vec3(.05) + (vec3(.5) + ember)*rimK)*flash;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `creature${sway ? '-sway' : ''}${lag ? '-lag' : ''}`;
  return m;
}

/** A sprung copy of a skeleton's matrices. */
class Drag {
  texture: THREE.DataTexture; private x: Float32Array; private v: Float32Array; private fresh = true;
  constructor(private bones: THREE.Skeleton) { if (!bones.boneTexture) bones.computeBoneTexture(); const n = bones.boneTexture!.image.width; this.x = new Float32Array(n * n * 4); this.v = new Float32Array(n * n * 4); this.texture = new THREE.DataTexture(this.x, n, n, THREE.RGBAFormat, THREE.FloatType); this.texture.needsUpdate = true; }
  tick(dt: number, w: number, z: number) {
    const goal = this.bones.boneMatrices as Float32Array, x = this.x, v = this.v, n = this.bones.bones.length * 16;
    const far = (goal[12] - x[12]) ** 2 + (goal[13] - x[13]) ** 2 + (goal[14] - x[14]) ** 2; if (this.fresh || far > 2) { x.set(goal); v.fill(0); this.fresh = goal[15] === 0; this.texture.needsUpdate = true; return; }
    for (let left = Math.min(dt, .05); left > 0; left -= .009) { const h = Math.min(.009, left); for (let i = 0; i < n; i++) { v[i] += h * (w * w * (goal[i] - x[i]) - 2 * z * w * v[i]); x[i] += h * v[i]; } }
    this.texture.needsUpdate = true;
  }
  dispose() { this.texture.dispose(); }
}

export class Creature {
  /** Cloth and fat that trail behind the body. Off on weak machines. */
  static loose = true;
  private owed = 0; private rest = false;
  root: THREE.Object3D; length: Record<string, number> = {}; readonly hits: number[];
  private mixer: THREE.AnimationMixer; private acts: Record<string, THREE.AnimationAction> = {}; private busy = ''; private bones = new Map<string, THREE.Object3D>(); private drags: Drag[] = []; private burning = -1;
  private skin: Skin = { fury: { value: 0 }, reveal: { value: 1e3 }, flash: { value: 0 }, gone: { value: 0 }, ember: { value: new THREE.Color() }, lagOn: { value: 0 } };
  constructor(private a: Asset, height: number, color: string, still = false) {
    this.root = clone(a.scene); this.root.scale.setScalar(height); this.skin.ember.value.set(color); this.hits = a.moves.hits;
    this.root.traverse((o) => {
      if ((o as THREE.Bone).isBone) this.bones.set(o.name, o);
      const m = o as THREE.SkinnedMesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {};
      const skin = { ...this.skin }; if (m.isSkinnedMesh && m.geometry.attributes._soft && !still) { const d = new Drag(m.skeleton); this.drags.push(d); skin.lagTexture = { value: d.texture }; }
      m.material = rimLit(m.material as THREE.Material, color, !!m.geometry.attributes._sway, skin);
    });
    const root = this.root; root.updateMatrixWorld = (force) => { if (!this.rest || force) THREE.Object3D.prototype.updateMatrixWorld.call(root, force); };
    this.mixer = new THREE.AnimationMixer(this.root);
    for (const c of a.clips) { this.acts[c.name] = this.mixer.clipAction(c); this.length[c.name] = c.duration * (c.name === 'Idle' ? a.moves.idle : 1); }
    const idle = this.acts.Idle; if (idle) { idle.play(); idle.time = Math.random() * idle.getClip().duration; idle.timeScale = (.9 + Math.random() * .2) / a.moves.idle; }
    this.mixer.addEventListener('finished', (e) => { if (this.busy && this.busy !== 'Death' && e.action === this.acts[this.busy]) { this.busy = ''; e.action.fadeOut(.28); this.acts.Idle?.reset().fadeIn(.28).play(); } });
  }
  /** Show only what is below this height; anything over 900 shows it all. */
  revealTo(y: number) { this.skin.reveal.value = y; }
  attack(delay = 0, begin?: () => void) { if (!this.busy) setTimeout(() => { if (this.busy === 'Death') return; this.once('Attack'); begin?.(); }, delay); }
  /** Struck: a white flash, and a flinch unless it is in the middle of its own blow. */
  struck(weight: number) { if (this.busy === 'Death') return; this.skin.flash.value = .5 + .5 * weight; if (this.busy !== 'Attack') this.once('Hurt'); }
  /** Seconds the death takes, or 0 when the model has none. */
  die() { this.skin.flash.value = 1; this.once('Death'); return this.length.Death ?? 0; }
  /** Burn away, 0 to 1. */
  fade(k: number, ember: string) { if (this.burning < 0) this.skin.ember.value.set(ember); this.burning = k; this.skin.gone.value = k; if (k > .45) this.root.traverse((o) => { o.castShadow = false; }); }
  private once(name: string) {
    const a = this.acts[name]; if (!a) return;
    if (this.busy && this.busy !== name) this.acts[this.busy]?.fadeOut(.06);
    this.busy = name; a.reset().setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; const quick = name === 'Attack' ? .12 : .035;
    this.acts.Idle?.fadeOut(quick); a.fadeIn(quick).play();
  }
  /** Where a joint is now, or a point beyond it along the limb (reach, in heights). */
  bone(name: string, reach = 0, out = new THREE.Vector3()) {
    const b = this.bones.get(name); if (!b) return this.root.localToWorld(out.set(0, .6, .1)); b.getWorldPosition(out);
    if (reach && b.parent) { const p = b.parent.getWorldPosition(new THREE.Vector3()), d = out.clone().sub(p); if (d.lengthSq() > 1e-8) out.addScaledVector(d.normalize(), reach * this.root.getWorldScale(new THREE.Vector3()).y); } return out;
  }
  /** The sheet of air a limb cuts between two moments of the attack, measured once per creature on an unseen double. */
  sweep(name: string, from: number, to: number, reach: number): Sweep | null {
    const key = `${name}|${from.toFixed(3)}|${reach}`, had = this.a.paths.get(key); if (had !== undefined) return had;
    const clip = this.a.clips.find((c) => c.name === 'Attack'), d = this.a.double ??= (() => { const root = clone(this.a.scene), mixer = new THREE.AnimationMixer(root); if (clip) mixer.clipAction(clip).play(); return { root, mixer }; })(), b = d.root.getObjectByName(name);
    if (!b || !clip) { this.a.paths.set(key, null); return null; }
    const n = 64, points = new Float32Array(n * 6), p = new THREE.Vector3(), q = new THREE.Vector3();
    for (let i = 0; i < n; i++) { d.mixer.setTime(Math.min(clip.duration - .001, from + (to - from) * i / (n - 1))); d.root.updateMatrixWorld(true); b.getWorldPosition(p); b.parent!.getWorldPosition(q); q.sub(p).normalize().negate(); points.set([p.x - q.x * reach * .3, p.y - q.y * reach * .3, p.z - q.z * reach * .3, p.x + q.x * reach, p.y + q.y * reach, p.z + q.z * reach], i * 6); }
    const s = { points, n }; this.a.paths.set(key, s); return s;
  }
  /** nap: a figure standing idle in a crowd may skip this frame and catch up on the next. */
  tick(dt: number, nap = false) {
    this.owed += dt; this.rest = nap && !this.busy && this.burning < 0 && this.owed < .1; if (this.rest) return; dt = this.owed; this.owed = 0;
    this.mixer.update(dt); const k = this.skin; k.fury.value += ((this.busy === 'Attack' ? 1 : 0) - k.fury.value) * Math.min(1, dt * 5); k.flash.value = Math.max(0, k.flash.value - dt * 11);
    if (!Creature.loose) this.skin.lagOn.value = 0; else if (this.drags.length) { for (const d of this.drags) d.tick(dt, 17, .3); k.lagOn.value = 1; }
  }
  dispose() { for (const d of this.drags) d.dispose(); this.root.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isMesh) (m.material as THREE.Material).dispose(); if (m.isSkinnedMesh) m.skeleton.dispose(); }); }
}

/** Load models ahead of the moment they are needed. */
export const preload = (names: string[]) => { for (const n of names) request(n, () => {}); };

/** Swap a standee for its model, now if it is loaded, otherwise when it arrives. */
export function withModel(name: string, height: number, color: string, use: (c: Creature) => void, nowOnly = false) {
  if (nowOnly) { const a = ready.get(name); if (a) use(new Creature(a, height, color, true)); return; }
  request(name, (a) => use(new Creature(a, height, color)));
}
