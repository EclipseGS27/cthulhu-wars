// The awakening of a Great Old One: a seven second scene on the board itself. Each god tears its own way into the world.
import * as THREE from 'three';
import type { UnitType } from '../src/engine/data';

type Ground = 0 | 1 | 2 | 3 | 4; // whirlpool, void, bleeding cracks, the wind's sign, the golden court
interface Rite {
  ground: Ground; accent: string; dark: string; how: 'rise' | 'form';
  tentacles?: { n: number; color: string; tall: number; ring: number };
  motes: { n: number; swirl: number; up: number; r0: number; r1: number; size: number; color: string };
  rags?: { n: number; a: string; b: string; gather: boolean };
  bolts?: number[]; pillar?: boolean;
}
export const RITES: Partial<Record<UnitType, Rite>> = {
  Cthulhu: { ground: 0, accent: '#5dffb4', dark: '#03211d', how: 'rise', tentacles: { n: 9, color: '#2c5b43', tall: 2.3, ring: 1.75 }, motes: { n: 700, swirl: 2.2, up: 2.6, r0: 2, r1: .9, size: .05, color: '#b6ffe6' }, bolts: [1.05, 1.9, 2.75] },
  Nyarlathotep: { ground: 1, accent: '#6d8bff', dark: '#02020a', how: 'rise', motes: { n: 800, swirl: -3.4, up: 4.4, r0: 1.7, r1: .35, size: .045, color: '#8ea6ff' }, bolts: [.5, 1.1, 1.6, 2, 2.35, 2.7, 3.1] },
  ShubNiggurath: { ground: 2, accent: '#ff3b2a', dark: '#120204', how: 'rise', tentacles: { n: 14, color: '#3a1a18', tall: 1.9, ring: 1.6 }, motes: { n: 520, swirl: .5, up: 1.7, r0: 1.9, r1: 1.6, size: .06, color: '#ff7a4a' } },
  Hastur: { ground: 3, accent: '#ffd84a', dark: '#191203', how: 'form', rags: { n: 260, a: '#a8842f', b: '#2c210c', gather: false }, motes: { n: 700, swirl: 6, up: 3.6, r0: .5, r1: 2.2, size: .04, color: '#ffe48a' }, bolts: [1.4, 2.4, 3.2] },
  KingInYellow: { ground: 4, accent: '#ffc93a', dark: '#1a1002', how: 'form', rags: { n: 230, a: '#c98f1c', b: '#4a2c07', gather: true }, motes: { n: 420, swirl: 1.2, up: 1.5, r0: 1.7, r1: .7, size: .05, color: '#ffe9a0' }, pillar: true },
  YogSothoth: { ground: 1, accent: '#a24dff', dark: '#050109', how: 'form', motes: { n: 900, swirl: 4.2, up: 1.4, r0: 2.4, r1: .3, size: .055, color: '#cf9bff' }, bolts: [.9, 1.8, 2.6, 3.4], pillar: true },
  Tsathoggua: { ground: 2, accent: '#ff7a1c', dark: '#140802', how: 'rise', motes: { n: 420, swirl: .3, up: 1.1, r0: 1.9, r1: 1.7, size: .06, color: '#ffa04a' } },
  RhanTegoth: { ground: 2, accent: '#7fd6f2', dark: '#04141c', how: 'rise', motes: { n: 620, swirl: .9, up: 1.5, r0: 2.1, r1: 1.4, size: .045, color: '#e4f8ff' }, bolts: [2.1, 3] },
  Ithaqua: { ground: 0, accent: '#8fd4ea', dark: '#0a1c26', how: 'form', rags: { n: 230, a: '#dff2f8', b: '#5d8b9c', gather: true }, motes: { n: 1100, swirl: 7, up: 3.8, r0: 2.2, r1: .6, size: .05, color: '#f2fcff' } },
};
/** Seconds: the ground opens, the god comes, it roars, the camera leaves. */
export const BEAT = { come: 1.5, there: 3.7, roar: 3.85, leave: 5.9, end: 7 };
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const groundFrag = `varying vec2 v; uniform float t, open; uniform vec3 accent, dark; uniform int kind;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float s = 0., a = .5; for (int i = 0; i < 4; i++) { s += a*noise(p); p = p*2.03 + 7.1; a *= .5; } return s; }
float line(float d, float w){ return smoothstep(w, w*.25, abs(d)); }
vec2 crack(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), o = vec2(hash(i+g), hash(i+g+17.)); float d = length(g+o-f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(a, b - a); }
void main(){
  float r = length(v), a = atan(v.y, v.x); vec3 c = dark; float alpha = 0.;
  if (kind == 0) {                                  // the sea opens
    float s = a*2. + 9.*log(r + .06) - t*3.4, foam = fbm(vec2(s*1.3, r*9. - t*.6)), arms = pow(.5 + .5*sin(s), 3.);
    float edge = .93*open + .05*sin(a*5. + t*2.) - .05*fbm(vec2(a*3., t));
    c = mix(dark, accent*.28, smoothstep(0., .8, r)) + accent*.55*arms*smoothstep(.1, .6, r) + vec3(.75, 1., .92)*pow(foam, 4.)*3.2*smoothstep(.15, .7, r);
    c += vec3(.8, 1., .95) * line(r - edge + .03, .06) * (.5 + foam); alpha = smoothstep(edge, edge - .06, r);
  } else if (kind == 1) {                           // a hole with stars in it
    vec2 w0 = vec2(cos(a), sin(a)); float jag = .8*open*(.72 + .55*fbm(w0*2.1 + t*.12) + .34*pow(noise(w0*7. + 5. + t*.3), 3.) - .16*noise(w0*13. - t*.4)); vec2 q = v*(3. + 1.5*r); float w = fbm(q + vec2(t*.25, -t*.2) + 1.6*fbm(q*1.3 - t*.15));
    c = dark + accent*.5*pow(w, 3.)*2.4 + vec3(.55, .2, .9)*.35*pow(fbm(q*1.7 + 9.), 3.)*3.; float st = hash(floor(v*70.)); c += step(.985, st) * (.4 + .6*sin(t*6. + st*900.)) * vec3(.9, .95, 1.);
    c += (accent*1.6 + .4) * line(r - jag, .035) + accent * exp(-18.*abs(r - jag)) * .9; alpha = smoothstep(jag + .11, jag, r);
  } else if (kind == 2) {                           // the soil splits and bleeds
    vec2 k = crack(v*4.6); float reach = open*1.02, near = smoothstep(reach, reach - .35, r + .25*(fbm(v*3.) - .5)), w = mix(.02, .16, near)*(1.3 - r); float slit = smoothstep(w, w*.3, k.y)*near;
    float pit = smoothstep(.5*open, .36*open, r + .16*(fbm(v*4. + 2.) - .5)), beat = .75 + .25*sin(t*5.2);
    c = mix(dark, accent*(1.1 + .8*fbm(v*9. - t*.7))*beat, slit*(1. - pit)); c = mix(c, accent*.16 + accent*.5*pow(fbm(v*6. + vec2(t*.5, -t*.3)), 2.5)*2.2*beat, pit);
    alpha = max(max(slit, pit), .55*near*(1. - smoothstep(.6, 1., r)));
  } else {                                          // drawn signs of light
    float turn = kind == 3 ? t*.9 : t*.22, b = a + turn, g = 0., R = r/max(.02, open);
    g += line(R - .92, .02) + line(R - .84, .008) + .8*line(R - .5, .012);
    if (kind == 3) {                                // three hooked arms chase each other
      float arm = mod(b*3./6.2831853 + 1.15*log(R + .12), 1.) - .5; g += line(arm, .07*(1.1 - R) + .012)*smoothstep(.06, .12, R)*smoothstep(.84, .8, R);
      g += .7*step(.55, sin(a*30. - turn*2.))*step(.86, R)*step(R, .905); g += .5*pow(fbm(vec2(a*2. + t*3., r*7.)), 3.)*smoothstep(1., .3, R);
    } else {                                        // sun rays, crown points and a chequered floor
      g += line(sin(b*8.), .2*(1. - R) + .05)*smoothstep(.5, .54, R)*smoothstep(.84, .8, R); float pt = abs(mod(b*16./6.2831853, 1.) - .5)*2.; g += .9*line(R - .5 + .13*pt, .012);
      vec2 q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn))*v/max(.05, open)*7.; g += .3*step(0., sin(q.x*3.1416)*sin(q.y*3.1416))*step(R, .36);
    }
    float halo = exp(-3.2*R)*.7; c = accent*(1.5*g + halo) + .5*g; alpha = clamp(g + halo + .6*smoothstep(1., .75, R), 0., 1.)*smoothstep(1.02, .95, R); c += dark*(1. - g);
  }
  gl_FragColor = vec4(c, alpha * smoothstep(0., .12, open));
  #include <colorspace_fragment>
}`;
const discVert = `varying vec2 v; void main(){ v = uv*2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;

/** A cloud of sparks that spirals, all on the graphics card. */
export function motes(o: Rite['motes'], tall: number) {
  const g = new THREE.BufferGeometry(), seed = new Float32Array(o.n * 3); for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
  g.setAttribute('position', new THREE.BufferAttribute(seed, 3));
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, amount: { value: 0 }, tall: { value: tall }, k: { value: new THREE.Vector4(o.swirl, o.up, o.r0, o.r1) }, size: { value: o.size }, color: { value: new THREE.Color(o.color) } },
    vertexShader: `uniform float t, amount, tall, size; uniform vec4 k; varying float f;
      void main(){ float life = fract(position.y + t*k.y*(.6 + .8*position.z)/tall), ang = position.x*6.2832 + (t*k.x*(.6 + .8*position.z)) + life*k.x*.8;
        float r = mix(k.z, k.w, life)*(.55 + .7*position.z); vec3 p = vec3(cos(ang)*r, life*life*tall*.4 + life*tall*.6, sin(ang)*r);
        f = step(fract(position.x*7.3 + position.y*3.1), amount) * smoothstep(0., .1, life) * smoothstep(1., .55, life); vec4 mv = modelViewMatrix*vec4(p, 1.); gl_Position = projectionMatrix*mv; gl_PointSize = size*(.5 + position.z)*1400./-mv.z; }`,
    fragmentShader: `uniform vec3 color; varying float f; void main(){ float d = length(gl_PointCoord - .5)*2., a = exp(-4.5*d*d)*f; if (a < .01) discard; gl_FragColor = vec4(color*1.4, a); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const p = new THREE.Points(g, m); p.frustumCulled = false; return p;
}

function limb(color: string, seed: number, grow: { value: number }, clock: { value: number }) {
  const g = new THREE.CylinderGeometry(.018, .15, 1, 9, 30).translate(0, .5, 0), m = new THREE.MeshStandardMaterial({ color, roughness: .38, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.grow = grow; s.uniforms.clock = clock; s.uniforms.seed = { value: seed };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float grow, clock, seed;').replace('#include <begin_vertex>', `
      float q = position.y, live = clamp(grow*1.25 - .25*fract(seed*.37), 0., 1.); vec3 transformed = vec3(position.x, 0., position.z)*(1. + .1*sin(q*70.))*smoothstep(0., .25, live);
      float curl = q*q*(1.5 + .5*sin(clock*1.3 + seed)); transformed += vec3(.62*sin(curl)*q + .16*q*sin(clock*2.1 + q*5. + seed), q*live*(1. - .22*q*sin(curl)), .2*q*cos(clock*1.7 + q*4. + seed*2.));`);
  };
  m.customProgramCacheKey = () => 'rite-limb'; const o = new THREE.Mesh(g, m); o.castShadow = true; o.frustumCulled = false; return o;
}

function rags(o: NonNullable<Rite['rags']>, tall: number) {
  const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1, 3, 6); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv);
  const seed = new Float32Array(o.n * 4); for (let i = 0; i < seed.length; i++) seed[i] = Math.random(); g.setAttribute('seed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = o.n;
  const m = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, amount: { value: 0 }, gather: { value: 0 }, tall: { value: tall }, a: { value: new THREE.Color(o.a) }, b: { value: new THREE.Color(o.b) } },
    vertexShader: `attribute vec4 seed; uniform float t, amount, gather, tall; varying vec2 u; varying float s, k;
      void main(){ u = uv; k = seed.w; float h = fract(seed.y + t*.16*(1. + seed.z)), ang = seed.x*6.2832 - t*(3.4 + 2.*seed.z)*(1. - .4*h), r = mix(.55 + 1.5*h*(.5 + seed.w), .12 + .3*seed.w, gather);
        vec3 c = vec3(cos(ang)*r, h*tall*1.12 + .1, sin(ang)*r), side = vec3(-sin(ang), .25, cos(ang)), up = normalize(vec3(cos(ang)*.35*sin(t*3. + seed.z*9.), 1., sin(ang)*.35));
        float flap = sin(uv.x*4. + t*9. + seed.x*30.)*.09*uv.x, big = amount*step(seed.z, amount*1.2)*(.32 + .5*seed.w)*smoothstep(0., .08, h)*smoothstep(1., .85, h)*(1. - .55*gather);
        vec3 out_ = vec3(cos(ang), 0., sin(ang)); vec3 p = c + (side*position.x*1.55 + up*(position.y*.34*(1.15 - uv.x*.75) + .16*sin(uv.x*3. + t*5. + seed.x*20.)*uv.x) + out_*flap*1.6)*big; s = .55 + .45*sin(uv.x*4. + t*9. + seed.x*30. + 1.); gl_Position = projectionMatrix*modelViewMatrix*vec4(p, 1.); }`,
    fragmentShader: `uniform vec3 a, b; varying vec2 u; varying float s, k; float hash(float x){ return fract(sin(x*91.7)*4375.5); }
      void main(){ float torn = .08 + .16*hash(floor(u.y*11.) + k*50.) + .06*sin(u.y*40. + k*9.); if (u.x > 1. - torn || u.y < .5*torn*(1. + sin(u.x*23.)) || u.y > 1. - .5*torn*(1. + sin(u.x*17. + k))) discard;
        float weave = .9 + .1*sin(u.x*160.)*sin(u.y*120.); gl_FragColor = vec4(mix(b, a, s*s)*weave*(.75 + .5*hash(k*13.)), 1.);
        #include <colorspace_fragment>
      }`, side: THREE.DoubleSide,
  });
  const o3 = new THREE.Mesh(g, m); o3.frustumCulled = false; return o3;
}

function bolt(color: string) {
  const pts: THREE.Vector3[] = []; let x = (Math.random() - .5) * 3, z = (Math.random() - .5) * 2; const tx = (Math.random() - .5) * 2, tz = (Math.random() - .5) * 1.6, n = 16;
  for (let i = 0; i <= n; i++) { const k = i / n, w = Math.sin(k * Math.PI) * .55; pts.push(new THREE.Vector3(x + (tx - x) * k + (Math.random() - .5) * w, 10 * (1 - k), z + (tz - z) * k + (Math.random() - .5) * w)); }
  const g = new THREE.Group(), add = (p: THREE.Vector3[], r: number, c: THREE.Color, o: number) => { const curve = new THREE.CurvePath<THREE.Vector3>(); for (let i = 1; i < p.length; i++) curve.add(new THREE.LineCurve3(p[i - 1], p[i])); g.add(new THREE.Mesh(new THREE.TubeGeometry(curve as never, p.length * 2, r, 4), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false }))); };
  const c = new THREE.Color(color); add(pts, .025, new THREE.Color('#ffffff'), 1); add(pts, .11, c, .4);
  for (let b = 0; b < 3; b++) { const i = 3 + Math.floor(Math.random() * 9), q = [pts[i].clone()]; for (let j = 1; j < 5; j++) q.push(q[j - 1].clone().add(new THREE.Vector3((Math.random() - .5) * .9, -.5, (Math.random() - .5) * .7))); add(q, .014, c, .9); }
  return g;
}

export interface Actor { body: () => THREE.Object3D | null; props: THREE.Object3D[]; reveal: (y: number) => void; roar: () => void }
export class Summoning {
  group = new THREE.Group(); t = 0; over = false; shake = 0; readonly rite: Rite; private said = new Set<string>();
  private floor: THREE.ShaderMaterial; private sparks; private grow = { value: 0 }; private clock = { value: 0 }; private cloth?: THREE.Mesh; private lamp: THREE.PointLight; private ring: THREE.Mesh; private beam?: THREE.Mesh;
  private flash: { o: THREE.Group; t: number }[] = []; private struck = 0;
  constructor(readonly type: UnitType, readonly tall: number, spot: THREE.Vector3, private actor: Actor, private say: (beat: 'start' | 'bolt' | 'roar' | 'end') => void, private pace = 1) {
    const r = this.rite = RITES[type]!, accent = new THREE.Color(r.accent); this.group.position.copy(spot);
    this.floor = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, open: { value: 0 }, accent: { value: accent }, dark: { value: new THREE.Color(r.dark) }, kind: { value: r.ground } }, vertexShader: discVert, fragmentShader: groundFrag, transparent: true, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), this.floor); disc.rotation.x = -Math.PI / 2; disc.position.y = .05; disc.renderOrder = 2; this.group.add(disc);
    this.sparks = motes(r.motes, tall * 1.25); this.group.add(this.sparks);
    if (r.tentacles) for (let i = 0; i < r.tentacles.n; i++) {
      const a = (i + Math.random() * .5) / r.tentacles.n * Math.PI * 2, d = r.tentacles.ring * (.75 + Math.random() * .4), o = limb(r.tentacles.color, i * 2.4 + 1, this.grow, this.clock), s = r.tentacles.tall * (.7 + Math.random() * .5);
      o.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); o.rotation.y = -a + (Math.random() - .5); o.scale.set(s * .75, s, s * .75); this.group.add(o);
    }
    if (r.rags) { this.cloth = rags(r.rags, tall); this.group.add(this.cloth); }
    this.lamp = new THREE.PointLight(accent, 0, 14, 1.3); this.lamp.position.set(.6, 1.2, 2.4); this.group.add(this.lamp);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.955, 1, 96), new THREE.MeshBasicMaterial({ color: accent, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = .09; this.group.add(this.ring);
    if (r.pillar) {
      this.beam = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 11, 40, 1, true).translate(0, 5.5, 0), new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, amount: { value: 0 }, accent: { value: accent } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
        fragmentShader: 'varying vec2 u; uniform float t, amount; uniform vec3 accent; void main(){ float s = .5 + .5*sin(u.x*50. + t*.8)*sin(u.x*23. - t*1.3); gl_FragColor = vec4(accent*(.35 + .6*s), amount*.34*pow(1. - u.y, 1.5)*(.4 + s)); }', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      this.group.add(this.beam);
    }
    for (const p of actor.props) p.visible = false; this.pose(0);
  }
  private once(beat: 'start' | 'roar' | 'end') { if (!this.said.has(beat)) { this.said.add(beat); this.say(beat); } }
  /** Where the god is at this moment of the rite. */
  private pose(t: number) {
    const k = step(BEAT.come, BEAT.there, t), b = this.actor.body();
    if (b) { b.visible = t > BEAT.come * .9; b.position.y = .04 + (this.rite.how === 'rise' ? -(1 - k) * this.tall * 1.08 : (1 - k) * .5); }
    this.actor.reveal(this.rite.how === 'form' && k < 1 ? -.3 + k * (this.tall * 1.45) : 1e3);
  }
  skip() { if (this.t < BEAT.leave) { this.t = BEAT.leave; this.said.add('roar'); this.pose(99); this.finishBody(); } }
  private finishBody() { for (const p of this.actor.props) p.visible = true; }
  tick(dt: number) {
    if (this.over) return; const t = this.t += dt * this.pace; this.once('start');
    const open = step(0, 1.35, t) * (1 - step(BEAT.leave - .5, BEAT.end - .1, t)), alive = step(.2, 1.4, t) * (1 - step(BEAT.there + .3, BEAT.leave, t)), since = t - BEAT.roar;
    this.floor.uniforms.t.value = t; this.floor.uniforms.open.value = open; this.sparks.material.uniforms.t.value = t; this.sparks.material.uniforms.amount.value = alive;
    this.clock.value = t; this.grow.value = step(.7, 2, t) * (1 - step(BEAT.there + .5, BEAT.leave - .1, t));
    if (this.cloth) { const u = (this.cloth.material as THREE.ShaderMaterial).uniforms; u.t.value = t; u.amount.value = step(.3, 1.6, t) * (1 - step(BEAT.there - .1, BEAT.there + 1.1, t)); u.gather.value = this.rite.rags!.gather ? step(1.7, BEAT.there, t) : 0; }
    if (this.beam) { const u = (this.beam.material as THREE.ShaderMaterial).uniforms; u.t.value = t; u.amount.value = step(.5, 1.7, t) * (1 - step(BEAT.there + .4, BEAT.leave, t)); }
    for (const at of (this.rite.bolts ?? []).slice(this.struck)) if (t >= at) { this.struck++; const o = bolt(this.rite.accent); this.group.add(o); this.flash.push({ o, t: 0 }); this.say('bolt'); }
    let glare = 0;
    for (const f of this.flash) { f.t += dt; const v = f.t < .07 || (f.t > .11 && f.t < .2); f.o.visible = v; if (v) glare = 1; }
    for (const f of this.flash.filter((x) => x.t > .22)) { this.drop(f.o); this.group.remove(f.o); } this.flash = this.flash.filter((x) => x.t <= .22);
    if (since > 0) { this.once('roar'); if (!this.ring.userData.on) { this.ring.userData.on = 1; this.finishBody(); this.actor.roar(); } const k = Math.min(1, since / .95); this.ring.scale.setScalar(.6 + 6 * (1 - (1 - k) ** 2)); (this.ring.material as THREE.MeshBasicMaterial).opacity = .85 * (1 - k); }
    this.lamp.intensity = 7 * open + 60 * glare + (since > 0 ? 26 * Math.exp(-since * 3) : 0); this.lamp.position.y = 1 + this.tall * .5 * step(BEAT.come, BEAT.there, t);
    this.shake = .035 * step(BEAT.come - .3, BEAT.come + .4, t) * (1 - step(BEAT.there - .3, BEAT.there, t)) + (since > .75 ? .16 * Math.exp(-(since - .75) * 5) : 0) + .05 * glare;
    if (t <= BEAT.roar) this.pose(t); else if (!this.ring.userData.set) { this.ring.userData.set = 1; this.pose(99); this.finishBody(); }
    if (t >= BEAT.end) { this.over = true; this.once('end'); }
  }
  /** 0 to 1: how far the camera has come down to the rite. */
  get closeness() { return step(0, 1.25, this.t) * (1 - step(BEAT.leave, BEAT.end, this.t)); }
  private drop(o: THREE.Object3D) { o.traverse((x) => { const m = x as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); }
  dispose() { this.drop(this.group); this.group.removeFromParent(); }
}
/** Lesser arrivals: a puff of coloured sparks at the Gate. */
export function puff(color: string) {
  const p = motes({ n: 90, swirl: 3, up: 2.6, r0: .5, r1: .28, size: .045, color }, 1.7); let t = 0;
  return { obj: p, tick(dt: number) { t += dt; p.material.uniforms.t.value = t; p.material.uniforms.amount.value = step(0, .15, t) * (1 - step(.45, 1.1, t)); if (t < 1.15) return true; p.geometry.dispose(); p.material.dispose(); p.removeFromParent(); return false; } };
}
