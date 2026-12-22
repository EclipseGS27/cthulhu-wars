// What an attack looks like when it lands: one drawn mark per creature, timed to the hit in its Attack clip.
// Each strike charges, bursts and fades in under a second, moves with the attacker and cleans up after itself.
import * as THREE from 'three';
import { face } from './cards';
import type { FactionId, UnitType } from '../src/engine/data';

type Mark = 'shock' | 'claws' | 'howl' | 'burst' | 'swirl' | 'wave' | 'bolt' | 'spores';
const MARKS: Mark[] = ['shock', 'claws', 'howl', 'burst', 'swirl', 'wave', 'bolt', 'spores'];
const FLAT = new Set<Mark>(['shock', 'swirl', 'wave']); // drawn on the ground, the rest face the camera
/** at: seconds into the Attack clip. size, up and out: in heights of the creature. */
interface Hit { at: number; mark: Mark; color: string; size: number; up?: number; out?: number; last?: number; tilt?: number }
const h = (at: number, mark: Mark, color: string, size: number, more: Partial<Hit> = {}): Hit => ({ at, mark, color, size, ...more });
const HITS: Record<string, Hit[]> = {
  Cthulhu: [h(.95, 'shock', '#5dffb4', 2.3, { out: .35, last: 1.1 }), h(.97, 'wave', '#8dffd9', 2.3, { out: .35, last: 1.3 })],
  Nyarlathotep: [h(.55, 'howl', '#ff5a6e', 1.9, { up: .95, last: 1 }), h(.7, 'swirl', '#6d8bff', 1.9, { last: 1.2 })],
  ShubNiggurath: [h(.7, 'spores', '#ff7a4a', 1.5, { up: .6, last: 1 }), h(1.75, 'shock', '#ff3b2a', 2.5, { out: .25, last: 1.2 })],
  Hastur: [h(.9, 'claws', '#ffe27a', 1.6, { up: .5, out: .35, last: .5 }), h(1.38, 'claws', '#ffd84a', 1.6, { up: .5, out: .35, last: .55, tilt: 2.2 }), h(.9, 'swirl', '#ffd84a', 2, { last: 1.2 })],
  KingInYellow: [h(.45, 'burst', '#ffc93a', 1.7, { up: .7, last: 1 }), h(1.35, 'bolt', '#ffe9a0', 1.7, { up: .7, out: .7, last: .6 })],
  Starspawn: [h(.8, 'shock', '#5dffb4', 1.5, { out: .4 })],
  Undead: [h(.8, 'claws', '#c6b48a', .9, { up: .55, out: .35 })],
  Ghoul: [h(.46, 'claws', '#ff5a48', 1, { up: .55, out: .4, last: .35 }), h(.78, 'claws', '#ff5a48', 1, { up: .55, out: .4, last: .35, tilt: 1.6 }), h(1.2, 'burst', '#c01818', .7, { up: .5, out: .5, last: .4 })],
  Nightgaunt: [h(.42, 'claws', '#7f8cff', 1, { up: .6, out: .35 })],
  DarkYoung: [h(.75, 'spores', '#c8523a', 1.4, { up: .75, out: .2, last: .9 }), h(.8, 'shock', '#a5281e', 1.3, { out: .3 })],
  Byakhee: [h(1.27, 'shock', '#f2d27a', 1.7, { out: .15 }), h(1.24, 'claws', '#ffe9b0', 1.1, { up: .3, out: .35, last: .45 })],
  Fungi: [h(.98, 'bolt', '#c78bff', 1.1, { up: .35, out: .35, last: .5 }), h(1, 'spores', '#ff9ad0', 1.1, { up: .4, out: .35, last: .9 })],
  HuntingHorror: [h(.88, 'claws', '#8fa8ff', 1.4, { up: .75, out: .55, last: .45 }), h(.9, 'howl', '#5a78ff', 1.3, { up: .75, out: .5, last: .6 })],
  Shoggoth: [h(1.12, 'wave', '#7be8a0', 2.2, { out: .45, last: 1 }), h(1.12, 'spores', '#4fae74', 1.3, { up: .3, out: .5, last: .8 })],
  FlyingPolyp: [h(.75, 'swirl', '#a2bfff', 2.2, { last: 1.3 }), h(1.33, 'burst', '#cfe0ff', 1.6, { up: .5, out: .3, last: .7 })],
  DeepOne: [h(.45, 'claws', '#8fe0bc', 1.1, { up: .5, out: .4 }), h(.5, 'wave', '#5fb8a0', 1.1, { out: .35, last: .7 })],
  Mutant: [h(.72, 'claws', '#d78bff', 1.2, { up: .5, out: .4, last: .4 }), h(1.36, 'claws', '#d78bff', 1.4, { up: .5, out: .4, last: .45, tilt: 2.4 })],
  Abomination: [h(1.02, 'burst', '#c05cff', 1.2, { up: .5, out: .35 }), h(1.34, 'spores', '#ff6aa8', 1.1, { up: .45, out: .4, last: .8 })],
  SpawnOfYog: [h(.3, 'howl', '#c78bff', 1.3, { up: .85, out: .2, last: .6 }), h(.85, 'shock', '#b060e0', .9, { last: .5 }), h(1.15, 'shock', '#b060e0', 1.1, { last: .5 }), h(1.45, 'shock', '#b060e0', 1.3, { last: .5 }), h(1.75, 'shock', '#d08cff', 1.7, { last: .9 })],
  YogSothoth: [h(.85, 'swirl', '#8a3dff', 2.4, { last: 1.5 }), h(1.4, 'burst', '#c88bff', 2.4, { up: .55, last: 1.1 }), h(1.45, 'wave', '#a050ff', 2.6, { last: 1.3 })],
  Wizard: [h(1.08, 'shock', '#ff9a3c', 1.5, { out: .1 }), h(1.12, 'bolt', '#ffc27a', 1.4, { up: .7, out: .5, last: .55 })],
  SerpentMan: [h(.9, 'claws', '#a8e06a', .8, { up: .72, out: .35, last: .35 }), h(.93, 'spores', '#8fd04a', .8, { up: .68, out: .4, last: .7 })],
  FormlessSpawn: [h(.92, 'spores', '#d9791f', 1.2, { up: .45, out: .35, last: .7 }), h(1.45, 'claws', '#ffb072', 1.2, { up: .4, out: .4, last: .45 }), h(1.47, 'wave', '#8a4a16', 1.4, { out: .3, last: .9 })],
  Tsathoggua: [h(1.13, 'claws', '#ffb072', 1.5, { up: .5, out: .4, last: .5 }), h(1.98, 'shock', '#ff8a2a', 2.6, { out: .2, last: 1.2 })],
  Wendigo: [h(.62, 'howl', '#c4ecf7', 1.1, { up: .9, last: .5 }), h(1.02, 'claws', '#dff6ff', 1.3, { up: .45, out: .4, last: .45 })],
  GnophKeh: [h(1.1, 'claws', '#c4ecf7', 1.3, { up: .75, out: .45, last: .45, tilt: 1.4 }), h(.98, 'shock', '#8fd4ea', 1.4, { out: .2 })],
  RhanTegoth: [h(1.02, 'claws', '#a8dcf0', 1.6, { up: .5, out: .4, last: .45 }), h(1.36, 'burst', '#ff4a58', .9, { up: .4, out: .6, last: .5 })],
  Ithaqua: [h(.75, 'swirl', '#9fd8ea', 2.3, { last: 1.4 }), h(1.34, 'howl', '#e4f8ff', 2, { up: .75, out: .3, last: 1 }), h(1.4, 'wave', '#c4ecf7', 2.4, { out: .3, last: 1.2 })],
  'OW-Acolyte': [h(.79, 'claws', '#d78bff', .9, { up: .5, out: .4, last: .4 })],
  'SL-Acolyte': [h(1.14, 'burst', '#ff9a3c', 1.2, { up: .5, out: .35 })],
  'WW-Acolyte': [h(.8, 'howl', '#c4ecf7', 1.4, { up: .8, out: .2, last: .9 })],
  'GC-Acolyte': [h(.55, 'wave', '#8fe0bc', 1.4, { out: .3 })],
  'CC-Acolyte': [h(.8, 'bolt', '#a2bfff', 1.1, { up: .8, out: .4, last: .55 })],
  'BG-Acolyte': [h(.72, 'shock', '#ff8a78', 1.4, { out: .45 })],
  'YS-Acolyte': [h(.75, 'burst', '#f2d27a', 1.1, { up: .7, out: .35 })],
  'GC-HighPriest': [h(.75, 'spores', '#8fe0bc', 1.2, { up: 1, last: .8 }), h(1.3, 'wave', '#5dffb4', 2, { out: .35, last: 1.1 })],
  'CC-HighPriest': [h(.9, 'swirl', '#5a6dff', 1.7, { last: 1.2 }), h(1.3, 'howl', '#a2bfff', 1.5, { up: .85, last: .8 })],
  'BG-HighPriest': [h(.35, 'shock', '#ff8a78', 1, { last: .6 }), h(.9, 'burst', '#ff4a38', 1.5, { up: .8, out: .3, last: .8 })],
  'YS-HighPriest': [h(.95, 'burst', '#ffe08a', 2, { up: .85, last: 1.1 }), h(.95, 'swirl', '#f2d27a', 1.5, { last: 1.1 })],
};

const vert = `varying vec2 v; uniform float flat_, size;
void main(){ v = position.xy * 2.;
  if (flat_ > .5) gl_Position = projectionMatrix * modelViewMatrix * vec4(position.x * size, 0., -position.y * size, 1.);
  else { vec4 c = modelViewMatrix * vec4(0., 0., 0., 1.); float s = length(modelMatrix[0].xyz) * size; c.xy += position.xy * s; c.z += s * .22; gl_Position = projectionMatrix * c; } }`;
const frag = `varying vec2 v; uniform float k, tilt; uniform vec3 color; uniform int mark;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float line(float d, float w){ return smoothstep(w, 0., abs(d)); }
void main(){
  vec2 p = mat2(cos(tilt), -sin(tilt), sin(tilt), cos(tilt)) * v; float r = length(p), a = atan(p.y, p.x), out_ = 1. - pow(1. - k, 3.), fade = 1. - k*k, g = 0., hot = 0.;
  if (mark == 0) {                                   // the ground splits: cracks run out behind a ring of dust
    float n = 9., s = floor(a/6.2832*n + .5), da = a - s/n*6.2832 + .22*(noise(vec2(r*7., s*3.)) - .5); float reach = out_*(.55 + .4*hash(vec2(s, 3.)));
    hot = line(da*r, .035*(1. - r) + .006) * smoothstep(reach, reach - .12, r); g = hot + .55*line(r - out_*.95, .13*(1. - k) + .02) * (.5 + noise(vec2(a*5., k*6.))) + .7*exp(-9.*r)*(1. - k);
  } else if (mark == 1) {                            // three raking cuts
    for (int i = -1; i <= 1; i++) { float f = float(i), y = p.y - f*.27 + .35*p.x*p.x, x = p.x*1.05, head = mix(-1.1, 1.3, min(1., k*3.2)); float w = (.075 - .02*abs(f))*(1. - x*x)*smoothstep(head, head - .5, x)*(1. - .7*k); float c = w > .001 ? line(y, w) : 0.; hot += c*c; g += c; }
  } else if (mark == 2) {                            // a scream you can see
    for (int i = 0; i < 4; i++) { float q = out_*1.1 - float(i)*.17; g += line(r - q + .006*sin(a*9. + k*16.), .075)*step(0., q)*(1. - .18*float(i)); } hot = g*.4; g *= smoothstep(1., .7, r);
  } else if (mark == 3) {                            // rays
    float ray = pow(noise(vec2(a*6.5, 3.)), 2.)*1.7; g = ray*smoothstep(out_*(.5 + .5*ray), 0., r) + 1.1*exp(-6.*r)*(1. - k) + .5*line(r - out_*.85, .05*(1. - k) + .01); hot = exp(-10.*r)*(1. - k)*1.4 + ray*.25*exp(-3.*r);
  } else if (mark == 4) {                            // wind or void, winding up
    float s = a*3. + 7.*log(r + .08) - k*11.; g = pow(.5 + .5*sin(s), 5.)*smoothstep(out_, out_ - .35, r)*smoothstep(.06, .25, r)*(.6 + .8*noise(vec2(s*.8, r*8.))); hot = g*g*.4;
  } else if (mark == 5) {                            // water thrown out in rings
    for (int i = 0; i < 3; i++) { float q = out_ - float(i)*.2; float rim = .035*(noise(vec2(a*4. + float(i)*9., k*4.)) - .5)*2.; g += line(r - q + rim, .11*(1. - k) + .02)*step(.02, q)*(1. - .25*float(i)); } hot = g*g*.35; g += .25*smoothstep(out_, 0., r)*noise(p*9. - k*3.);
  } else if (mark == 6) {                            // a crooked bolt from the hand
    for (int i = 0; i < 3; i++) { float f = float(i), y = p.y + (noise(vec2(p.x*5. + f*7., floor(k*14.) + f)) - .5)*.55*(1. - p.x*p.x) ; g += line(y, .05 - .012*f)*smoothstep(1., .8, abs(p.x)); } hot = g*g*.8; g += .8*exp(-7.*length(p - vec2(.75, 0.)));
  } else {                                           // spores and slime flung about
    for (int i = 0; i < 16; i++) { float f = float(i), b = hash(vec2(f, 1.))*6.2832, d = out_*(.35 + .6*hash(vec2(f, 2.))); vec2 q = vec2(cos(b), sin(b))*d - vec2(0., .45*k*k); float z = .035 + .05*hash(vec2(f, 5.)); g += smoothstep(z, z*.2, length(p - q)); } hot = g*.3; g += .35*exp(-5.*r)*(1. - k);
  }
  float A = clamp(g, 0., 1.4)*fade*smoothstep(1.02, .9, r); if (A < .004) discard;
  gl_FragColor = vec4(color*color*A*1.7 + vec3(1., .97, .9)*min(hot, 1.)*fade*.32, A);
  #include <colorspace_fragment>
}`;
const quad = new THREE.PlaneGeometry(1, 1);

class Strike {
  mesh: THREE.Mesh; private t: number; private mat: THREE.ShaderMaterial;
  constructor(private hit: Hit, tall: number, private last = hit.last ?? .6) {
    this.t = -hit.at; const flat = FLAT.has(hit.mark);
    this.mat = new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { k: { value: 0 }, tilt: { value: hit.tilt ?? 0 }, color: { value: new THREE.Color(hit.color) }, mark: { value: MARKS.indexOf(hit.mark) }, size: { value: hit.size * tall }, flat_: { value: flat ? 1 : 0 } } });
    this.mesh = new THREE.Mesh(quad, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; this.mesh.raycast = () => {};
    this.mesh.position.set(0, flat ? .07 : (hit.up ?? .5) * tall, (hit.out ?? 0) * tall);
  }
  tick(dt: number) {
    this.t += dt; const k = this.t / this.last; this.mesh.visible = k >= 0 && k < 1; this.mat.uniforms.k.value = Math.min(1, Math.max(0, k));
    if (k < 1) return true;
    this.mesh.removeFromParent(); this.mat.dispose(); return false;
  }
}

/** Hang this creature's marks on it as its Attack clip starts. Returns their tick functions. */
export function strike(type: UnitType, f: FactionId, on: THREE.Object3D, tall: number) {
  return (HITS[face(f, type)] ?? []).map((x) => { const s = new Strike(x, tall); on.add(s.mesh); return (dt: number) => s.tick(dt); });
}
