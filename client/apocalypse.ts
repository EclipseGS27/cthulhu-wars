// The end of the world. The map splits along jagged seams, the winner's colour wells up between the pieces, the land heaves and drifts apart,
// and the winner's god rises behind it under a turning sky. One clock (t) drives all of it, so it can be skipped to its last frame.
import * as THREE from 'three';
import { noise } from './vfx';

/** Seconds: the first blow, every seam open, the land breaks, the god starts to rise, it roars, the results may appear. */
export const END = { strike: 1.4, open: 4.7, burst: 5, rise: 6, roar: 9, done: 12.2 };
/** When nobody wins the seams open part of the way, then close again. */
export const SPARED = { turn: 3.9, done: 7.4 };

const hash = (x: number, y = 0) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const soft = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - w) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * w; };
const ramp = (a: number, b: number, x: number) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

interface Cell { x: number; z: number; ring: [number, number][]; late: number; lift: number; tilt: number; turn: number }
/** Uneven slabs that fit together exactly: a Voronoi pattern whose straight edges are cut up and pushed about by one shared field. */
function shatter(W: number, H: number, safe: [number, number][]): Cell[] {
  const nx = 15, nz = 8, seeds: [number, number][] = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) if (hash(i * 3.1, j * 7.7) > .14) seeds.push([((i + .5 + (hash(i, j) - .5) * .95) / nx - .5) * W, ((j + .5 + (hash(i + 40, j) - .5) * .95) / nz - .5) * H]);
  const push = (x: number, z: number): [number, number] => { const m = Math.min(1, Math.min(W / 2 - Math.abs(x), H / 2 - Math.abs(z)) / .7), n = (s: number) => (soft(x * 1.1 + s, z * 1.1 - s) - .5) * .8 + (soft(x * 3.7 - s, z * 3.7 + s) - .5) * .36; return m <= 0 ? [x, z] : [x + n(11) * m, z + n(53) * m]; };
  return seeds.map(([x, z], k) => {
    let poly: [number, number][] = [[-W / 2, -H / 2], [W / 2, -H / 2], [W / 2, H / 2], [-W / 2, H / 2]];
    for (const [a, b] of seeds) { if (a === x && b === z) continue; const nxx = a - x, nzz = b - z, c = (a * a + b * b - x * x - z * z) / 2, d = (p: [number, number]) => p[0] * nxx + p[1] * nzz - c, out: [number, number][] = [];
      poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], u = d(p), v = d(q); if (u <= 0) out.push(p); if (u * v < 0) { const m = u / (u - v); out.push([p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m]); } }); poly = out; }
    const ring: [number, number][] = []; poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / .24)); for (let e = 0; e < n; e++) ring.push(push(p[0] + (q[0] - p[0]) * e / n, p[1] + (q[1] - p[1]) * e / n)); });
    const held = safe.some(([a, b]) => Math.hypot(a - x, b - z) < 1.9), sinks = !held && hash(k, 5) < .2;
    return { x, z, ring, late: hash(k, 1) * .35, lift: sinks ? -.55 : .16 + (held ? .3 : .85) * hash(k, 2) ** 1.6, tilt: (held ? .03 : .2) * (hash(k, 3) - .3), turn: hash(k, 4) * 6.283 };
  });
}

const GLOW = `uniform vec3 hue, hue2; uniform sampler2D grain; vec3 tone(vec2 p){ return mix(hue, hue2, smoothstep(.42, .58, texture2D(grain, p*.05).r + p.x*.012)); }`;
const PRE = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, toneMapped: false, fog: false } as const;

export class Apocalypse {
  group = new THREE.Group(); t = 0; private cells: Cell[]; private far: number;
  private u: Record<string, THREE.IUniform>; private rocks: THREE.InstancedMesh; private rock: { x: number; y: number; z: number; s: number; v: number; w: number }[] = [];
  readonly epi: THREE.Vector2; private back = 0;
  constructor(map: THREE.Texture, private W: number, private H: number, epi: [number, number], hues: string[], safe: [number, number][], readonly spared: boolean) {
    this.epi = new THREE.Vector2(...epi); this.cells = shatter(W, H, safe); this.far = Math.max(...this.cells.map((c) => Math.hypot(c.x - epi[0], c.z - epi[1])));
    this.u = { t: { value: 0 }, epi: { value: this.epi }, speed: { value: this.far / (END.open - END.strike - .5) }, hue: { value: new THREE.Color(hues[0]) }, hue2: { value: new THREE.Color(hues[1] ?? hues[0]) }, grain: { value: noise() }, size: { value: new THREE.Vector2(W, H) }, rage: { value: 0 } };
    this.group.add(this.slabs(map), this.molten(), this.curtains());
    this.rocks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#2a2422', roughness: .95, flatShading: true }), 150); this.rocks.frustumCulled = false; this.rocks.count = 0; this.rocks.raycast = () => {};
    for (let i = 0; i < 150; i++) this.rock.push({ x: (hash(i, 1) - .5) * W, y: hash(i, 2) * 7, z: (hash(i, 3) - .5) * H * 1.1 - 1, s: .03 + .15 * hash(i, 4) ** 3, v: .25 + .6 * hash(i, 5), w: hash(i, 6) * 6 }); this.group.add(this.rocks);
    if (!spared) this.group.add(this.sky());
  }
  /** When the running seam reaches a point. */
  reach(x: number, z: number) { return END.strike + Math.hypot(x - this.epi.x, z - this.epi.y) / (this.u.speed.value as number); }
  /** How far the ground under a point has risen. */
  lift(x: number, z: number) {
    let best = this.cells[0], d = 1e9; for (const c of this.cells) { const q = (c.x - x) ** 2 + (c.z - z) ** 2; if (q < d) { d = q; best = c; } }
    return Math.max(-.05, this.raise(best));
  }
  private raise(c: Cell) { const t = this.t - this.back, far = Math.hypot(c.x - this.epi.x, c.z - this.epi.y), h = ramp(0, 2.4, t - END.burst - far * .05 - c.late), j = Math.min(1, Math.max(0, (t - this.reach(c.x, c.z) - c.late) / .34)); return h * (c.lift + .05 * Math.sin(this.t * .8 + c.turn)) + .13 * Math.sin(j * Math.PI); }

  private slabs(map: THREE.Texture) {
    const p: number[] = [], n: number[] = [], uv: number[] = [], mid: number[] = [], own: number[] = [], part: number[] = [];
    const put = (c: Cell, x: number, y: number, z: number, nx: number, ny: number, nz: number, edge: number, wall: number) => { p.push(x, y, z); n.push(nx, ny, nz); uv.push(x / this.W + .5, .5 - z / this.H); mid.push(c.x, c.z); own.push(c.late, c.lift, c.tilt, c.turn); part.push(edge, wall); };
    for (const c of this.cells) c.ring.forEach((a, i) => { const b = c.ring[(i + 1) % c.ring.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * -1, nz = (b[0] - a[0]) / l * -1;
      put(c, c.x, 0, c.z, 0, 1, 0, 0, 0); put(c, b[0], 0, b[1], 0, 1, 0, 1, 0); put(c, a[0], 0, a[1], 0, 1, 0, 1, 0);
      const A = () => put(c, a[0], 0, a[1], nx, 0, nz, 1, .001), B = () => put(c, b[0], 0, b[1], nx, 0, nz, 1, .001), C = () => put(c, a[0] * .94 + c.x * .06, -.7, a[1] * .94 + c.z * .06, nx, 0, nz, 1, 1), D = () => put(c, b[0] * .94 + c.x * .06, -.7, b[1] * .94 + c.z * .06, nx, 0, nz, 1, 1);
      A(); B(); C(); B(); D(); C(); });
    const g = new THREE.BufferGeometry(); for (const [k, v, s] of [['position', p, 3], ['normal', n, 3], ['uv', uv, 2], ['mid', mid, 2], ['own', own, 4], ['part', part, 2]] as [string, number[], number][]) g.setAttribute(k, new THREE.Float32BufferAttribute(v, s));
    const m = new THREE.MeshStandardMaterial({ map, roughness: .78, side: THREE.DoubleSide });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.u);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
        attribute vec2 mid, part; attribute vec4 own; uniform float t, speed; uniform vec2 epi; varying vec2 vPart, vFlat; varying float vHeat, vHeave; float heave, crackT; mat3 lean;`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float away = distance(mid, epi); crackT = t - ${END.strike.toFixed(2)} - away/speed - own.x; heave = smoothstep(0., 2.4, t - ${END.burst.toFixed(2)} - away*.05 - own.x);
        float an = own.z*heave + .035*sin(t*.7 + own.w)*heave, ca = cos(an), sa = sin(an); vec3 ax = vec3(cos(own.w), 0., sin(own.w)); float o1 = 1. - ca;
        lean = mat3(o1*ax.x*ax.x + ca, ax.z*sa, o1*ax.z*ax.x, -ax.z*sa, ca, ax.x*sa, o1*ax.z*ax.x, -ax.x*sa, o1*ax.z*ax.z + ca); objectNormal = lean*objectNormal;`)
        .replace('#include <begin_vertex>', `vFlat = position.xz; vPart = part; vHeave = heave; vHeat = smoothstep(0., .5, crackT);
        vec3 rel = position - vec3(mid.x, 0., mid.y); float gap = .04*smoothstep(0., 1.1, crackT) + .075*heave; rel.xz -= normalize(rel.xz + 1e-5)*min(gap, length(rel.xz)*.5)*part.x;
        float j = clamp(crackT/.34, 0., 1.); vec3 transformed = lean*rel + vec3(mid.x, heave*(own.y + .05*sin(t*.8 + own.w)) + .13*sin(j*3.1416), mid.y);`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n varying vec2 vPart, vFlat; varying float vHeat, vHeave; uniform float t, rage; ${GLOW}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
          float g1 = texture2D(grain, vFlat*.16).r, g2 = texture2D(grain, vFlat*.55 + .3).b; float rim = smoothstep(.62, 1., vPart.x + (g1 - .5)*.5), char_ = clamp(rim*vHeat*.8 + vHeave*smoothstep(.62, .4, g1)*.75, 0., .9); bool wall = vPart.y > 0.;
          if (wall) diffuseColor.rgb = vec3(.035, .028, .026)*(.5 + g2); else diffuseColor.rgb *= 1. - char_;`)
        .replace('#include <opaque_fragment>', `vec3 hot = tone(vFlat); float pulse = .8 + .2*sin(t*2.6 + g1*20.);
          if (wall) outgoingLight += hot*(.12 + 2.2*pow(vPart.y, 1.3)*(.4 + g2))*vHeat*pulse*(1. + .6*rage);
          else { float lip = smoothstep(.93, 1., vPart.x + (g2 - .5)*.07); outgoingLight += hot*lip*vHeat*1.5*pulse + hot*pow(max(0., vPart.x), 7.)*.32*vHeat*(1. + rage); float vein = smoothstep(.035, 0., abs(g1 - .5))*smoothstep(.5, .75, g2); outgoingLight += hot*vein*vHeave*1.4*pulse; }
          #include <opaque_fragment>`);
    };
    const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.frustumCulled = false; o.raycast = () => {}; return o;
  }
  /** What lies under the world. */
  private molten() {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(this.W, this.H), new THREE.ShaderMaterial({ uniforms: this.u, toneMapped: false, vertexShader: 'varying vec2 q; uniform vec2 size; void main(){ q = vec2(uv.x - .5, .5 - uv.y)*size; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: `varying vec2 q; uniform float t, speed, rage; uniform vec2 epi; ${GLOW}
        void main(){ float on = smoothstep(-.1, .5, t - ${END.strike.toFixed(2)} - distance(q, epi)/speed); vec2 w = vec2(texture2D(grain, q*.07 + t*.012).r, texture2D(grain, q*.07 - t*.015 + .5).r) - .5; float a = texture2D(grain, q*.11 + w*.5 + vec2(t*.02, 0.)).b, b = texture2D(grain, q*.29 - w*.7 - vec2(0., t*.035)).r, k = pow(a, 2.2)*1.5*(.5 + b);
          vec3 c = tone(q)*(.16 + 1.75*k)*(1. + .5*rage) + (tone(q)*.4 + .6)*pow(k, 4.)*.9; gl_FragColor = vec4(c*on, 1.);
          #include <colorspace_fragment>
        }` })); m.rotation.x = -Math.PI / 2; m.position.y = -.05; m.raycast = () => {}; return m;
  }
  /** Light standing up out of every seam. */
  private curtains() {
    const p: number[] = [], a: number[] = [], own: number[] = []; let run = 0;
    for (const c of this.cells) c.ring.forEach((q, i) => { const b = c.ring[(i + 1) % c.ring.length], l = Math.hypot(b[0] - q[0], b[1] - q[1]); if (Math.abs(q[0]) > this.W / 2 - .02 && Math.abs(b[0]) > this.W / 2 - .02 || Math.abs(q[1]) > this.H / 2 - .02 && Math.abs(b[1]) > this.H / 2 - .02) return;
      for (const [v, y] of [[q, 0], [b, 0], [q, 1], [b, 0], [b, 1], [q, 1]] as [[number, number], number][]) { p.push(v[0], 0, v[1]); a.push(run + (v === b ? l : 0), y); own.push(c.late); } run += l; });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(a, 2)); g.setAttribute('late', new THREE.Float32BufferAttribute(own, 1));
    const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, ...PRE, side: THREE.DoubleSide,
      vertexShader: `attribute vec2 at; attribute float late; uniform float t, speed, rage; uniform vec2 epi; uniform sampler2D grain; varying vec2 a, q; varying float on; void main(){ q = position.xz; a = at; float c = t - ${END.strike.toFixed(2)} - distance(q, epi)/speed - late; on = smoothstep(0., .35, c)*(.45 + 1.1*exp(-2.2*max(0., c)));
        float n = texture2D(grain, q*.13 + t*.03).r, h = (.35 + 1.5*exp(-1.8*max(0., c)))*smoothstep(0., .25, c) + (1.5*rage + .7*smoothstep(0., 1., t - ${END.burst.toFixed(2)}))*n; gl_Position = projectionMatrix*modelViewMatrix*vec4(position + vec3(0., at.y*h, 0.), 1.); }`,
      fragmentShader: `varying vec2 a, q; varying float on; uniform float t, rage; ${GLOW} void main(){ float s = texture2D(grain, vec2(a.x*.21, a.y*.12 - t*.16)).b, f = pow(clamp(1. - a.y, 0., 1.), 2.2), low = 1. - .5*smoothstep(${END.rise.toFixed(2)}, ${END.roar.toFixed(2)}, t); gl_FragColor = vec4(tone(q)*f*on*low*(.1 + .75*s*s)*(.55 + .4*rage), 0.);
        #include <colorspace_fragment>
      }` })); o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = 4; return o;
  }
  /** The stars are right: a storm turning around an open eye. */
  private sky() {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(190, 95), new THREE.ShaderMaterial({ uniforms: this.u, ...PRE, vertexShader: 'varying vec2 v; void main(){ v = (uv - vec2(.5, .42))*vec2(2., 1.); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform float t, rage; ${GLOW} float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
        void main(){ float r = length(v*vec2(1., 1.25)), a = atan(v.y, v.x), on = smoothstep(${END.burst.toFixed(2)}, ${(END.roar - .4).toFixed(2)}, t), l = log(r + .03); vec2 s = vec2(a/6.2832*3. + l*.62 - t*.02, l*.55 + t*.035);
          float seam = smoothstep(0., .04, .5 - abs(a/6.2832)); float c1 = mix(.45, texture2D(grain, s).r, 1.), c2 = texture2D(grain, vec2(a/6.2832*6. + l*1.3 - t*.035, l*1.2 + t*.05)).b, cloud = pow(max(0., c1*.75 + c2*.45 - .3), 1.7)*2.2;
          float eye = smoothstep(.04, .17, r), halo = exp(-9.*abs(r - .15))*.85, fade = smoothstep(.95, .25, r)*smoothstep(-.095, .16, v.y); vec2 g = floor(v*170.), gf = fract(v*170.) - .5; float st = step(.985, h(g))*smoothstep(.2 + .2*h(g + 9.), 0., length(gf))*(.5 + .5*sin(t*3. + h(g + 3.)*40.))*smoothstep(.55, .2, cloud);
          vec3 c = hue*(cloud*.5*eye + halo*(.35 + c2))*(1. + .8*rage) + vec3(.8, .88, 1.)*st*.8 + (hue*.5 + .5)*exp(-70.*r*r)*.55*(.5 + rage); gl_FragColor = vec4(c*on*fade, 0.);
          #include <colorspace_fragment>
        }` })); o.position.set(0, 17, -46); o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = -1; return o;
  }
  tick(dt: number) {
    this.t += dt; const t = this.t; if (this.spared && t > SPARED.turn) this.back = (t - SPARED.turn) * 1.9;
    this.u.t.value = t - (this.spared ? this.back : 0); this.u.rage.value = this.spared ? 0 : .85 * Math.exp(-1.3 * Math.max(0, t - END.burst)) * (t > END.burst ? 1 : 0) + ramp(END.roar - .5, END.roar + .1, t) * (.35 + .65 * Math.exp(-.8 * Math.max(0, t - END.roar)));
    const up = this.spared ? 0 : ramp(END.burst, END.burst + 2, t); this.rocks.count = up > 0 ? 150 : 0; if (!up) return;
    const o = new THREE.Object3D(), q = Math.max(0, t - END.burst); this.rock.forEach((r, i) => { const y = (r.y + q * r.v) % 7.5; o.position.set(r.x + .4 * Math.sin(t * .3 + r.w), y - .2, r.z + .4 * Math.cos(t * .26 + r.w)); o.rotation.set(t * .4 * r.v + r.w, t * .5 + r.w, r.w); o.scale.setScalar(Math.max(.0001, r.s * up * ramp(0, 1, y) * (1 - ramp(6, 7.4, y)))); o.updateMatrix(); this.rocks.setMatrixAt(i, o.matrix); }); this.rocks.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.group.removeFromParent(); this.group.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); this.rocks.dispose(); }
}
