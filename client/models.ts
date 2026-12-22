// 3D creatures. Any unit listed in public/models/manifest.json is shown as an animated model; the rest stay painted standees.
// Each GLB stands on y = 0, faces +z, is 1 unit tall (scaled to formation.ts heights) and holds clips named Idle, Attack and Death.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';

type Asset = { scene: THREE.Group; clips: THREE.AnimationClip[] };
const ready = new Map<string, Asset>();
const waiting = new Map<string, ((a: Asset) => void)[]>();
let names: Set<string> | null = null;
const loader = new GLTFLoader();
const manifest = fetch('./models/manifest.json').then((r) => (r.ok ? r.json() : [])).catch(() => []).then((x: string[]) => { names = new Set(x); });

function request(name: string, use: (a: Asset) => void) {
  const a = ready.get(name); if (a) return use(a);
  const q = waiting.get(name); if (q) { q.push(use); return; }
  waiting.set(name, [use]);
  void manifest.then(() => {
    if (!names!.has(name)) return;
    loader.load(`./models/${name}.glb`, (g) => {
      const asset = { scene: g.scene, clips: g.animations };
      ready.set(name, asset); for (const f of waiting.get(name) ?? []) f(asset); waiting.delete(name);
    }, undefined, (e) => console.warn(`Model ${name} did not load, keeping the standee`, e));
  });
}

/** A thin edge light in the faction's colour, so dark creatures read against a dark table. */
const clock = { value: 0 };
/** Advance the shared writhing of every tentacle and hanging cloth. */
export const writhe = (t: number) => { clock.value = t; };
function rimLit(src: THREE.Material, color: string, sway: boolean, fury: { value: number }, reveal: { value: number }) {
  const m = src.clone() as THREE.MeshStandardMaterial, tint = new THREE.Color(color);
  m.onBeforeCompile = (s) => {
    s.uniforms.rimTint = { value: tint }; s.uniforms.reveal = reveal;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot;').replace('#include <project_vertex>', '#include <project_vertex>\n vSpot = (modelMatrix * vec4(transformed, 1.)).xyz;');
    if (sway) {
      s.uniforms.swayTime = clock; s.uniforms.fury = fury;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float _sway; uniform float swayTime, fury;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec3 q = position * 11.; float w = _sway * (.013 + .02 * fury), tt = swayTime * (1.5 + 2.5 * fury);
          transformed += w * vec3(sin(tt + q.y * 1.3 + q.x * .7) + .5 * sin(tt * 1.7 + q.z * 1.9), .6 * sin(tt * .8 + q.x * 1.1 + q.z), cos(tt * .9 + q.y * 1.5 + q.x) + .5 * cos(tt * 1.6 + q.x * 1.7));`);
    }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimTint; uniform float reveal; varying vec3 vSpot;')
      .replace('#include <opaque_fragment>', `float rimK = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 4.);
        outgoingLight = outgoingLight * 1.6 + (rimTint * .8 + .06) * rimK * .42;
        if (reveal < 900.) { // a god taking shape: burning threads run up the cloth as it knits together
          float grain = .5 + .25 * sin(vSpot.x * 23. + vSpot.y * 9.) * sin(vSpot.z * 19. - vSpot.y * 13.) + .25 * sin(vSpot.x * 57. - vSpot.z * 41. + vSpot.y * 31.), left = reveal - vSpot.y - .7 * grain;
          if (left < 0.) discard; outgoingLight += (rimTint * 2.4 + .5) * exp(-9. * left);
        }
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => (sway ? 'creature-sway' : 'creature');
  return m;
}

export class Creature {
  root: THREE.Object3D; length: Record<string, number> = {};
  private mixer: THREE.AnimationMixer; private acts: Record<string, THREE.AnimationAction> = {}; private busy = false; private fury = { value: 0 }; private reveal = { value: 1e3 };
  constructor(a: Asset, height: number, color: string) {
    this.root = clone(a.scene); this.root.scale.setScalar(height);
    this.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.material = rimLit(m.material as THREE.Material, color, !!m.geometry.attributes._sway, this.fury, this.reveal); });
    this.mixer = new THREE.AnimationMixer(this.root);
    for (const c of a.clips) { this.acts[c.name] = this.mixer.clipAction(c); this.length[c.name] = c.duration; }
    const idle = this.acts.Idle; if (idle) { idle.play(); idle.time = Math.random() * this.length.Idle; idle.timeScale = .9 + Math.random() * .2; }
    this.mixer.addEventListener('finished', (e) => { if (e.action === this.acts.Attack) { this.busy = false; e.action.fadeOut(.25); idle?.reset().fadeIn(.25).play(); } });
  }
  /** Show only what is below this height; anything over 900 shows it all. */
  revealTo(y: number) { this.reveal.value = y; }
  attack(delay = 0, begin?: () => void) { if (!this.busy) setTimeout(() => { this.once('Attack', false); begin?.(); }, delay); }
  /** Seconds the death takes, or 0 when the model has none. */
  die() { this.once('Death', true); return this.length.Death ?? 0; }
  private once(name: string, hold: boolean) {
    const a = this.acts[name]; if (!a) return;
    this.busy = true; a.reset().setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
    this.acts.Idle?.fadeOut(.15); if (hold) this.acts.Attack?.fadeOut(.1); a.fadeIn(.12).play();
  }
  tick(dt: number) { this.mixer.update(dt); this.fury.value += ((this.busy ? 1 : 0) - this.fury.value) * Math.min(1, dt * 5); }
}

/** Load models ahead of the moment they are needed. */
export const preload = (names: string[]) => { for (const n of names) request(n, () => {}); };

/** Swap a standee for its model, now if it is loaded, otherwise when it arrives. */
export function withModel(name: string, height: number, color: string, use: (c: Creature) => void, nowOnly = false) {
  if (nowOnly) { const a = ready.get(name); if (a) use(new Creature(a, height, color)); return; }
  request(name, (a) => use(new Creature(a, height, color)));
}
