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
function rimLit(src: THREE.Material, color: string) {
  const m = src.clone() as THREE.MeshStandardMaterial, tint = new THREE.Color(color);
  m.onBeforeCompile = (s) => {
    s.uniforms.rimTint = { value: tint };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 rimTint;')
      .replace('#include <opaque_fragment>', `float rimK = pow(1. - clamp(dot(normalize(normal), normalize(vViewPosition)), 0., 1.), 3.2);
        outgoingLight = outgoingLight * 1.25 + rimTint * rimK * .85;
        #include <opaque_fragment>`);
  };
  return m;
}

export class Creature {
  root: THREE.Object3D; length: Record<string, number> = {};
  private mixer: THREE.AnimationMixer; private acts: Record<string, THREE.AnimationAction> = {}; private busy = false;
  constructor(a: Asset, height: number, color: string) {
    this.root = clone(a.scene); this.root.scale.setScalar(height);
    this.root.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => {}; m.material = rimLit(m.material as THREE.Material, color); });
    this.mixer = new THREE.AnimationMixer(this.root);
    for (const c of a.clips) { this.acts[c.name] = this.mixer.clipAction(c); this.length[c.name] = c.duration; }
    const idle = this.acts.Idle; if (idle) { idle.play(); idle.time = Math.random() * this.length.Idle; idle.timeScale = .9 + Math.random() * .2; }
    this.mixer.addEventListener('finished', (e) => { if (e.action === this.acts.Attack) { this.busy = false; e.action.fadeOut(.25); idle?.reset().fadeIn(.25).play(); } });
  }
  attack(delay = 0) { if (!this.busy) setTimeout(() => this.once('Attack', false), delay); }
  /** Seconds the death takes, or 0 when the model has none. */
  die() { this.once('Death', true); return this.length.Death ?? 0; }
  private once(name: string, hold: boolean) {
    const a = this.acts[name]; if (!a) return;
    this.busy = true; a.reset().setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true;
    this.acts.Idle?.fadeOut(.15); if (hold) this.acts.Attack?.fadeOut(.1); a.fadeIn(.12).play();
  }
  tick(dt: number) { this.mixer.update(dt); }
}

/** Swap a standee for its model, now if it is loaded, otherwise when it arrives. */
export function withModel(name: string, height: number, color: string, use: (c: Creature) => void, nowOnly = false) {
  if (nowOnly) { const a = ready.get(name); if (a) use(new Creature(a, height, color)); return; }
  request(name, (a) => use(new Creature(a, height, color)));
}
