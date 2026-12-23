// The light of the table as something alive: it follows the phase, whose turn it is, a Battle and how near the end is, and never jumps from one state to the next.
import * as THREE from 'three';
import { MOODS, type Mood } from './candles';
import { FACTIONS } from '../src/engine/data';
import type { GameState } from '../src/engine/types';

const HALF_LIFE = 1.5; // how quickly the room settles into a new light (per second)
/** What a phase does to the mood the player chose. key, rim and flame multiply it; smoke and dusk add to it. */
interface Turn { key: number; rim: number; flame: number; smoke: number; dusk: number; hue: string; pull: number }
const PHASE: Record<'gather' | 'doom' | 'action', Turn> = {
  gather: { key: 1.12, rim: .8, flame: 1.3, smoke: -.08, dusk: -.06, hue: '#ffbe62', pull: .55 },  // the candles draw up: gold
  doom: { key: .74, rim: 1.9, flame: .85, smoke: .16, dusk: .16, hue: '#a02a4a', pull: .75 },      // the room leans in: wine red from behind
  action: { key: 1, rim: 1.25, flame: 1, smoke: 0, dusk: 0, hue: '#4d8f90', pull: 0 },              // the rim takes the colour of whoever is playing
};

export class Light {
  readonly key = new THREE.Color(); readonly rim = new THREE.Color(); readonly sky = new THREE.Color(); readonly ground = new THREE.Color();
  keyPower = 1; rimPower = 1; skyPower = 1; flame = 1; smoke = .3; dusk = .4;
  /** x, z, radius, strength: where a Battle has everyone's eyes. */ readonly focus = new THREE.Vector4(0, 0, 4, 0);
  private phase: Turn = PHASE.action; private turn: string | null = null; private omen = 0; private fight: { x: number; z: number } | null = null; private fresh = true;
  /** The game moved on. */
  aim(s: GameState, fight: { x: number; z: number } | null) {
    this.phase = s.phase === 'doom' ? PHASE.doom : s.phase === 'first' ? PHASE.gather : PHASE.action;
    const who = s.queue[0] && 'faction' in s.queue[0] ? s.queue[0].faction : s.current; this.turn = s.phase === 'action' && who ? FACTIONS[who].color : null;
    this.omen = THREE.MathUtils.clamp((Math.max(...s.seats.map((f) => s.f[f].doom)) - 14) / 16, 0, 1);
    if (fight && !this.fight && this.focus.w < .05) { this.focus.x = fight.x; this.focus.y = fight.z; } this.fight = fight;
  }
  private want = new THREE.Color(); private mix = new THREE.Color();
  tick(dt: number, mood: Mood) {
    const m = MOODS[mood], p = this.phase, life = m.life, k = this.fresh ? 1 : 1 - Math.exp(-dt * HALF_LIFE); this.fresh = false; const to = (a: number, b: number) => a + (b - a) * k, sway = (x: number) => 1 + (x - 1) * life;
    this.key.lerp(this.want.set(m.key[0]).lerp(this.mix.set(p.hue), p.pull * .3 * life), k); this.sky.lerp(this.want.set(m.sky[0]), k); this.ground.lerp(this.want.set(m.sky[1]), k);
    this.want.set(m.rim[0]).lerp(this.mix.set(this.turn ?? p.hue), (this.turn ? .7 : p.pull) * life); this.rim.lerp(this.want, k);
    this.keyPower = to(this.keyPower, m.key[1] * sway(p.key) * (1 - .14 * this.omen * life)); this.rimPower = to(this.rimPower, m.rim[1] * sway(p.rim)); this.skyPower = to(this.skyPower, m.sky[2]); this.flame = to(this.flame, sway(p.flame));
    this.smoke = to(this.smoke, (.36 + p.smoke + .14 * this.omen) * life); this.dusk = to(this.dusk, (.42 + p.dusk + .1 * this.omen) * (.4 + .6 * life));
    if (this.fight) { this.focus.x = to(this.focus.x, this.fight.x); this.focus.y = to(this.focus.y, this.fight.z); } this.focus.w = to(this.focus.w, this.fight ? .35 + .65 * life : 0);
  }
}

/** What polished things reflect: four candle groups, a cool window behind, a dark room. Small enough to redraw whenever the mood changes. */
export function room(r: THREE.WebGLRenderer, mood: Mood) {
  const m = MOODS[mood], s = new THREE.Scene(), made: { dispose(): void }[] = [];
  const put = (g: THREE.BufferGeometry, color: string, power: number, x: number, y: number, z: number, side: THREE.Side = THREE.FrontSide) => { const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side }), o = new THREE.Mesh(g, mat); o.position.set(x, y, z); o.lookAt(0, 0, 0); s.add(o); made.push(g, mat); };
  put(new THREE.SphereGeometry(20, 24, 12), m.sky[0], .05, 0, 0, 0, THREE.BackSide);
  for (const [x, z] of [[-11, -4], [-11, 5], [11, -4], [11, 5]]) put(new THREE.SphereGeometry(1.1, 12, 8), m.flame, 11, x, 3.2, z);
  put(new THREE.PlaneGeometry(14, 5), m.rim[0], 1.6, 3, 6, -13, THREE.DoubleSide); put(new THREE.PlaneGeometry(7, 7), m.key[0], 2.2, -7, 12, 5, THREE.DoubleSide);
  const g = new THREE.PMREMGenerator(r), t = g.fromScene(s, .03); g.dispose(); for (const x of made) x.dispose(); return t;
}

/** Dust in the candlelight: it drifts, turns and catches the flame. All of it moves on the card. */
export function motes(n: number, w: number, h: number) {
  const g = new THREE.BufferGeometry(), at = new Float32Array(n * 3), seed = new Float32Array(n);
  for (let i = 0; i < n; i++) { at.set([(Math.random() - .5) * w, Math.random() * 6, (Math.random() - .5) * h], i * 3); seed[i] = Math.random() * 100; }
  g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: { value: 0 }, tint: { value: new THREE.Color() }, tall: { value: 900 }, power: { value: 1 }, wide: { value: new THREE.Vector2(w, h) } },
    vertexShader: `attribute float seed; uniform float time, tall; uniform vec2 wide; varying float glint;
      void main(){ float t = time*.05 + seed; vec3 p = position; p.xz += vec2(sin(t*1.3 + seed), cos(t*.9 + seed*2.))*1.4 + vec2(time*.05, time*.02); p.xz = mod(p.xz + wide*.5, wide) - wide*.5; p.y = .4 + mod(p.y + time*.03*(.4 + fract(seed)), 6.);
        float turn = .5 + .5*sin(time*(.5 + fract(seed*3.)) + seed*7.); vec2 q = abs(p.xz)/(wide*.5); float near = mix(.35, 1., smoothstep(.45, .95, q.x)); glint = near*turn*turn*smoothstep(.4, 1.2, p.y)*smoothstep(6.4, 4.5, p.y);
        vec4 v = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*v; gl_PointSize = clamp((.03 + .04*fract(seed*5.))*tall/-v.z, 1.2, 9.); }`,
    fragmentShader: `uniform vec3 tint; uniform float power; varying float glint; void main(){ float r = length(gl_PointCoord - .5)*2.; gl_FragColor = vec4(tint*glint*power*pow(max(0., 1. - r), 1.6), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}
