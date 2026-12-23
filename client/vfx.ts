// The effects engine. Everything a blow throws into the air is one of a few primitives, layered by the recipes in strikes.ts:
// simulated smoke, fire, ink and water (flipbooks baked by tools/fluid), stretched sparks, tumbling debris, blade trails swept
// along the real path of a claw, broken ground, growths, bolts, funnels, orbs, light, air shock and camera trauma.
// Particles move on the graphics card: the page only writes the moment and place they were born.
import * as THREE from 'three';

export type V3 = THREE.Vector3;
export const v3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a = 1, b?: number) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const hdr = (c: string, k = 1) => new THREE.Color(c).multiplyScalar(k);
const NONE = () => {};
const now = { value: 0 };

/** Four tiling noises in one texture: clouds, cells, ridges, fine grain. */
let noiseTex: THREE.DataTexture | null = null;
export function noise() {
  if (noiseTex) return noiseTex;
  const N = 256, d = new Uint8Array(N * N * 4), h = (x: number, y: number, s: number) => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
  const val = (x: number, y: number, p: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g), q = (a: number, b: number) => h((a + p) % p, (b + p) % p, s); return (q(i, j) * (1 - u) + q(i + 1, j) * u) * (1 - w) + (q(i, j + 1) * (1 - u) + q(i + 1, j + 1) * u) * w; };
  const cell = (x: number, y: number, p: number) => { let a = 9; for (let b = -1; b <= 1; b++) for (let c = -1; c <= 1; c++) { const i = Math.floor(x) + c, j = Math.floor(y) + b, k = (i + p) % p, l = (j + p) % p; a = Math.min(a, Math.hypot(i + h(k, l, 3) - x, j + h(k, l, 8) - y)); } return a; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, w = y / N, o = (y * N + x) * 4; let a = 0, r = 0, k = .5; for (let p = 4, i = 0; i < 5; i++, p *= 2, k /= 2) { const n = val(u * p, w * p, p, i); a += n * k; r += (1 - Math.abs(2 * val(u * p, w * p, p, i + 20) - 1)) * k; }
    d[o] = a * 262; d[o + 1] = Math.min(255, cell(u * 9, w * 9, 9) * 255); d[o + 2] = Math.min(255, r * 262); d[o + 3] = val(u * 64, w * 64, 64, 40) * 255;
  }
  noiseTex = new THREE.DataTexture(d, N, N); noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = noiseTex.minFilter = THREE.LinearFilter; noiseTex.needsUpdate = true; return noiseTex;
}

/** A ring of instances whose data is written once, when they are born. */
class Ring {
  geo = new THREE.InstancedBufferGeometry(); private at = 0; private lo = 1e9; private hi = -1; private a: THREE.InstancedBufferAttribute[]; busyUntil = 0; mesh!: THREE.Mesh;
  constructor(base: THREE.BufferGeometry, readonly max: number, sizes: Record<string, number>) {
    this.geo.index = base.index; for (const k in base.attributes) this.geo.setAttribute(k, base.attributes[k]);
    this.a = Object.entries(sizes).map(([k, n]) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); b.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute(k, b); return b; }); this.geo.instanceCount = max;
    this.a[0].array.fill(-99);
  }
  put(life: number, ...rows: number[][]) { const i = this.at; this.at = (i + 1) % this.max; rows.forEach((r, k) => (this.a[k].array as Float32Array).set(r, i * r.length)); this.lo = Math.min(this.lo, i); this.hi = Math.max(this.hi, i); this.busyUntil = Math.max(this.busyUntil, now.value + life); }
  flush() {
    this.mesh.visible = now.value < this.busyUntil; if (this.hi < 0) return;
    for (const b of this.a) { b.clearUpdateRanges(); b.addUpdateRange(this.lo * b.itemSize, (this.hi - this.lo + 1) * b.itemSize); b.needsUpdate = true; } this.lo = 1e9; this.hi = -1;
  }
}
const quad = new THREE.PlaneGeometry(1, 1);
const only = (m: THREE.Mesh, order: number) => { m.frustumCulled = false; m.raycast = NONE; m.renderOrder = order; return m; };

// ---------------------------------------------------------------- smoke, fire, ink, water
export type Book = 'blast' | 'dust' | 'jet' | 'ink' | 'splash';
const BOOKS: Book[] = ['blast', 'dust', 'jet', 'ink', 'splash'];
export interface Puff { life?: number; size?: number; grow?: number; vel?: V3; drag?: number; rise?: number; color?: string; alpha?: number; heat?: string; power?: number; turn?: number; spin?: number; start?: number }
function smokeMaterial() {
  const load = new THREE.TextureLoader(), maps = Object.fromEntries(BOOKS.map((b) => { const t = load.load(`./fx/${b}.webp`); t.colorSpace = THREE.NoColorSpace; t.premultiplyAlpha = false; t.generateMipmaps = true; return ['b' + BOOKS.indexOf(b), { value: t }]; }));
  return new THREE.ShaderMaterial({
    uniforms: { ...maps, now, key: { value: new THREE.Color(1.15, 1.05, .92) }, cool: { value: new THREE.Color(.32, .44, .6) } },
    vertexShader: `attribute vec4 p0, p1, p2, p3, p4, p5; uniform float now; varying vec2 u; varying float k, high; varying vec4 tint, hot; flat varying int book; flat varying float seed;
      void main(){ float t = now - p0.w; k = t/p1.w; if (k < 0. || k >= 1.) { gl_Position = vec4(2.); return; }
        vec3 c = p0.xyz + p1.xyz*(1. - exp(-p5.x*t))/p5.x + vec3(0., .5*p5.y*t*t, 0.); float s = mix(p2.x, p2.y, 1. - pow(1. - k, 2.2)), a = p2.z + p5.z*t; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a))*position.xy*s;
        vec4 mv = viewMatrix*vec4(c, 1.); mv.xy += q; mv.z += s*.42; u = vec2(p5.w > 0. ? uv.x : 1. - uv.x, uv.y); book = int(p2.w + .5); tint = p3; hot = p4; seed = fract(p0.w*7.3 + p0.x);
        vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); high = c.y + q.y*up.y; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: `uniform sampler2D b0, b1, b2, b3, b4; uniform vec3 key, cool; varying vec2 u; varying float k, high; varying vec4 tint, hot; flat varying int book; flat varying float seed;
      vec4 look(vec2 q){ return book == 0 ? texture2D(b0, q) : book == 1 ? texture2D(b1, q) : book == 2 ? texture2D(b2, q) : book == 3 ? texture2D(b3, q) : texture2D(b4, q); }
      vec4 page(float f){ f = min(f, 63.); vec2 c = vec2(mod(f, 8.), floor(f/8.)); return look(vec2((c.x + clamp(u.x, .004, .996))/8., 1. - (c.y + 1. - clamp(u.y, .004, .996))/8.)); }
      void main(){ float f = pow(k, .82)*60., i = floor(f); vec4 s = mix(page(i), page(i + 1.), f - i); float floor_ = smoothstep(0., .22, high), end = smoothstep(1., .72, k);
        float a = s.a*tint.a*floor_*end; vec3 c, h;
        if (book == 4) { c = tint.rgb*(.25 + 1.1*s.r*key + .5*s.b*cool); h = (hot.rgb*.5 + .3)*s.g*hot.a*.55*end*floor_; }
        else { c = tint.rgb*(.1 + 1.25*s.r*key + .9*s.b*cool); float g = s.g*end*floor_; h = hot.rgb*g*hot.a*.62 + (hot.rgb*.6 + .4)*pow(max(g, 0.), 3.)*hot.a*.6; c += hot.rgb*s.g*.35*min(1., hot.a); }
        if (a + h.r + h.g + h.b < .004) discard; gl_FragColor = vec4(c*a + h, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false });
}

// ---------------------------------------------------------------- sparks: drawn stretched between where they are and where they just were
export interface Sparks { n: number; color: string; power?: number; speed?: number; spread?: number; dir?: V3; life?: number; size?: number; drag?: number; fall?: number; stretch?: number; from?: number; up?: number }
const sparkMaterial = () => new THREE.ShaderMaterial({
  uniforms: { now },
  vertexShader: `attribute vec4 p0, p1, p2, p3; uniform float now; varying vec2 u; varying vec3 tint; varying float k, len;
    vec3 where(float t, float life){ if (p3.w > .5) { float q = clamp(t/life, 0., 1.), e = q*q*(1.6 - .6*q), a = p3.y*(1. - e); vec3 d = (p0.xyz - p1.xyz)*(1. - e); return p1.xyz + vec3(d.x*cos(a) - d.z*sin(a), d.y, d.x*sin(a) + d.z*cos(a)); }
      vec3 p = p0.xyz + p1.xyz*(1. - exp(-p3.x*t))/p3.x - vec3(0., .5*p3.y*t*t, 0.); if (p.y < .03 && p3.y > 0.) p.y = .03 + .25*abs(p.y - .03)*step(0., 1.); return p; }
    void main(){ float life = p3.z, t = now - p0.w; k = t/life; if (k < 0. || k >= 1.) { gl_Position = vec4(2.); return; }
      vec3 a = where(t, life), b = where(max(0., t - .001 - p1.w*.03), life); vec4 A = viewMatrix*vec4(a, 1.), B = viewMatrix*vec4(b, 1.); vec2 d = A.xy - B.xy; len = length(d); vec2 n = len > 1e-4 ? d/len : vec2(1., 0.); float w = p2.w*(p3.w > .5 ? .4 + .6*k : 1. - .6*k);
      vec4 m = mix(B, A, uv.x); m.xy += n*(uv.x - .5)*w*2. + vec2(-n.y, n.x)*(uv.y - .5)*w*2.; u = uv; tint = p2.rgb; gl_Position = projectionMatrix*m; }`,
  fragmentShader: `varying vec2 u; varying vec3 tint; varying float k, len; void main(){ float across = clamp(1. - abs(u.y - .5)*2., 0., 1.), along = smoothstep(0., .75, u.x)*smoothstep(1., .86, u.x); float a = pow(across, 1.6)*along*smoothstep(1., .6, k)*smoothstep(0., .04, k); float core = pow(across, 6.)*along;
      vec3 c = tint*a + (tint*.6 + .3)*core*(1. - k); if (c.r + c.g + c.b < .004) discard; gl_FragColor = vec4(c, 0.);
      #include <colorspace_fragment>
    }`, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, side: THREE.DoubleSide, toneMapped: false });

// ---------------------------------------------------------------- debris: thrown, bounced twice, left lying, gone
export type Bit = 'rock' | 'ice' | 'rag' | 'gob';
function bitShape(kind: Bit) {
  if (kind === 'rag') return new THREE.PlaneGeometry(1, .5, 3, 1);
  const g = (kind === 'ice' ? new THREE.CylinderGeometry(.12, .3, 1.5, 5, 1) : new THREE.IcosahedronGeometry(.5, kind === 'gob' ? 2 : 0)).toNonIndexed(), p = g.attributes.position;
  if (kind !== 'gob') { for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 9.1 + y * 5.3) * Math.cos(z * 7.7 + y * 3.1); p.setXYZ(i, x * (1 + .28 * n), y * (1 + .2 * Math.sin(x * 11 + z * 5)), z * (1 - .25 * n)); } g.computeVertexNormals(); }
  return g;
}
export interface Bits { n: number; kind: Bit; color: string; speed?: number; up?: number; spread?: number; dir?: V3; size?: number; life?: number; glow?: string; from?: number; power?: number }
function bitMaterial(kind: Bit) {
  const m = new THREE.MeshStandardMaterial({ roughness: kind === 'ice' ? .15 : kind === 'gob' ? .2 : .9, metalness: 0, side: kind === 'rag' ? THREE.DoubleSide : THREE.FrontSide, flatShading: false });
  m.onBeforeCompile = (s) => {
    s.uniforms.now = now;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute vec4 p0, p1, p2, p3; uniform float now; varying vec3 bitTint, bitGlow; mat3 bitTurn; float bitK;
      vec3 bitWhere(float t){ ${kind === 'rag' ? `float w = p3.x; vec3 q = p0.xyz + p1.xyz*(1. - exp(-2.2*t))/2.2; q.y -= .55*t*t*.6; q += .16*vec3(sin(t*4. + w*40.), 0., cos(t*3.3 + w*30.))*t; q.y = max(q.y, .04); return q;`
      : `float g = 9.5, y0 = max(0., p0.y - .04), t1 = (p1.y + sqrt(p1.y*p1.y + 2.*g*y0))/g; vec2 h = p1.xz; if (t < t1) return vec3(p0.x + h.x*t, p0.y + p1.y*t - .5*g*t*t, p0.z + h.y*t); float v = .34*(g*t1 - p1.y), t2 = 2.*v/g, q = t - t1, y = .04, far = t1 + .5*min(q, t2);
        if (q < t2) y += v*q - .5*g*q*q; else { float v2 = .3*v, t3 = 2.*v2/g, r = q - t2; if (r < t3) y += v2*r - .5*g*r*r; far += .2*min(r, t3); } return vec3(p0.x + h.x*far, y, p0.z + h.y*far);`} }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        float bt = now - p0.w; bitK = bt/p1.w; { vec3 ax = normalize(vec3(p3.x - .5, p3.y - .5, p3.z - .5) + .001); float still = ${kind === 'rag' ? 'bt' : 'min(bt, (p1.y + sqrt(p1.y*p1.y + 19.*max(0., p0.y)))/9.5*1.5)'}, an = p3.w*still + p3.x*6.28, c = cos(an), s_ = sin(an), o = 1. - c;
        bitTurn = mat3(o*ax.x*ax.x + c, o*ax.x*ax.y + ax.z*s_, o*ax.z*ax.x - ax.y*s_, o*ax.x*ax.y - ax.z*s_, o*ax.y*ax.y + c, o*ax.y*ax.z + ax.x*s_, o*ax.z*ax.x + ax.y*s_, o*ax.y*ax.z - ax.x*s_, o*ax.z*ax.z + c); }
        objectNormal = bitTurn*objectNormal; bitTint = p2.rgb; bitGlow = vec3(0.);`)
      .replace('#include <begin_vertex>', `float live = step(0., bitK)*step(bitK, 1.)*smoothstep(1., .8, bitK)*smoothstep(0., .02, bitK);
        vec3 transformed = bitTurn*(position*p2.w*live${kind === 'gob' ? '*vec3(1., 1. + .5*sin(p3.x*20. + bt*14.), 1.)' : ''}) + bitWhere(bt);`)
      .replace('#include <project_vertex>', 'vec4 mvPosition = viewMatrix*vec4(transformed, 1.); gl_Position = live > 0. ? projectionMatrix*mvPosition : vec4(2.);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 bitTint;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= bitTint;')
      .replace('#include <opaque_fragment>', kind === 'ice' ? 'outgoingLight += bitTint*(.25 + 1.2*pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.));\n#include <opaque_fragment>' : '#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'bit-' + kind; return m;
}

// ---------------------------------------------------------------- one-off meshes, each with its own clock
interface Live { o: THREE.Object3D; t: number; life: number; tick?: (t: number, k: number) => void; end?: () => void }
const NOISE = `uniform sampler2D grain; float fog(vec2 p){ return texture2D(grain, p).r; } `;
const flatVert = 'varying vec2 v; void main(){ v = uv*2. - 1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }';
const PREMUL = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false } as const;
export type Ground = 'crack' | 'frost' | 'void' | 'water' | 'sigil' | 'gore';
const GROUNDS: Ground[] = ['crack', 'frost', 'void', 'water', 'sigil', 'gore'];
const groundFrag = `varying vec2 v; uniform float k, t, seed, fine; uniform vec3 color; uniform int kind; ${NOISE}
  float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
  vec3 cells(vec2 p, float wrap){ vec2 i = floor(p), f = fract(p); float a = 9., b = 9., id = 0.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(x, y), c = i + g; c.y = mod(c.y, wrap); vec2 o = vec2(h1(c + seed), h1(c + seed + 17.)); float d = length(g + o - f); if (d < a) { b = a; a = d; id = h1(c + 3.); } else if (d < b) b = d; } return vec3(a, b - a, id); }
  void main(){ float r = length(v), a = atan(v.y, v.x), pop = 1. - pow(1. - min(1., t/.16), 3.), cool = exp(-2.6*t), out_ = smoothstep(1., .62, k); vec3 c = vec3(0.); float A = 0.; float n = fog(v*.6 + seed), n2 = fog(v*1.7 - seed);
    if (kind == 0 || kind == 5) {
      float N = 13.; vec3 q = cells(vec2(log(r + .05)*2.3 + (n - .5)*1.6, (a/6.2832 + .5)*N + (n2 - .5)*1.1), N); float reach = pop*(.62 + .36*q.z), in_ = smoothstep(reach, reach - .1, r), w = mix(.2, .015, smoothstep(0., reach, r))*(1. - .5*k); float slit = smoothstep(w, w*.35, q.y)*in_;
      float dent = smoothstep(.34*pop, 0., r); A = max(slit, dent*.55 + .3*in_*(1. - r)*n2)*out_; c = vec3(.012, .01, .01)*A; float heart = smoothstep(w*.6, 0., q.y)*in_; c += color*heart*(3.4*cool + .35*out_)*(1. - .55*r)*(.7 + .6*n2)*out_ + color*exp(-9.*r)*cool*1.4;
      if (kind == 5) { float pool = smoothstep(.12, 0., r - pop*(.42 + .5*(n - .35))); vec3 wet = color*.13*(.4 + 1.3*pow(n2, 2.)); c = mix(c, wet, pool*.92*out_); A = max(A, pool*.92*out_); }
    } else if (kind == 1) {
      float s = abs(fract(a/6.2832*6. + .5) - .5)*2., arm = abs(s*r*1.3), br = abs(fract((r*7. - s*2.6*r)) - .5), fern = smoothstep(.09, .0, arm - .02) + smoothstep(.16, .02, br)*smoothstep(.55, .05, s*r*1.4)*.8; float reach = pop*(.6 + .55*n); float in_ = smoothstep(reach, reach - .22, r);
      float g = texture2D(grain, v*1.1 + seed).b; A = in_*(.34 + .45*g + .5*fern*step(.02, r))*smoothstep(0., .5, 1. - k + .5*(n2 - .3)); A = clamp(A, 0., .92); c = mix(color*.75, vec3(.86, .95, 1.), .25 + .5*fern*g)*A*(.35 + .5*g) + color*fern*in_*cool*1.2;
    } else if (kind == 2) {
      float edge = pop*.86*smoothstep(1., .55, k)*(.8 + .38*fog(vec2(a*.32, t*.1 + seed)) ) , R = r/max(.02, edge); float sw = fog(vec2(a*.159*2. + log(r + .05)*.55 + t*.55, log(r + .05)*.7 + t*.35)); float in_ = smoothstep(1., .93, R);
      c = color*(.05 + 2.*pow(sw, 3.5)*R)*in_ + step(.988, h1(floor(v*44.)))*in_*vec3(.8, .85, 1.)*(.6 + .6*sin(t*9. + v.x*40.)); c += (color*2. + .15)*smoothstep(.055, 0., abs(R - .97))*(.5 + sw) + color*exp(-11.*abs(R - 1.))*.8; A = max(in_, .4*exp(-7.*max(0., R - 1.)));
    } else if (kind == 3) {
      float rip = 0.; for (int i = 0; i < 3; i++) { float q = pop*0. + (1. - exp(-2.4*max(0., t - float(i)*.13)))*(1. - .13*float(i)); float g = fog(vec2(a*.9 + float(i), r*1.3 + seed)); rip += smoothstep(.055*(1. - k) + .01, 0., abs(r - q + .16*(n - .5)))*smoothstep(.42, .68, g)*(1. - .25*float(i)); } float foam = pow(fog(v*2.3 + vec2(t*.12, -t*.1)), 2.5)*3.; float pool = smoothstep(1., .5, r + .25*(n - .4) + k*.5);
      A = clamp(pool*.55 + rip*.7*(1. - k)*(1. - k), 0., .95)*out_; c = (mix(vec3(.01, .05, .05), color*.35, .4 + .6*n2)*pool*.55 + (color*.35 + .3)*rip*(.25 + foam)*(1. - k)*(1. - k) + color*.28*foam*pool)*out_;
    } else {
      float R = r*1.04, turn = t*.9, b = a + turn, on = smoothstep(0., 1., pop*1.4 - fract(a/6.2832 + .5)*.4), g = smoothstep(.02, 0., abs(R - .93)) + smoothstep(.011, 0., abs(R - .83)) + .8*smoothstep(.012, 0., abs(R - .48));
      float s7 = 0.; for (int i = 0; i < 7; i++) { float q = float(i)*.8976 - turn*.6; vec2 d = vec2(cos(q), sin(q)), e = vec2(cos(q + 2.693), sin(q + 2.693)); vec2 A0 = d*.83, B0 = e*.83, pa = v - A0, ba = B0 - A0; s7 = max(s7, smoothstep(.014, 0., length(pa - ba*clamp(dot(pa, ba)/dot(ba, ba), 0., 1.)))); }
      float gl = step(.5, h1(floor(vec2(b*8.9126*fine, R*22.*fine)) + seed))*step(.845, R)*step(R, .915); if (fine > 1.) { // seen large, the band carries written signs: three strokes each between points of a small grid
        vec2 w = vec2((b/6.2832 + .5)*44., (R - .845)/.07), id = vec2(mod(floor(w.x), 44.), seed), p = vec2(fract(w.x)*1.7 - .35, w.y); gl = 0.; for (int i = 0; i < 4; i++) { float q = float(i)*7.; vec2 A1 = vec2(floor(h1(id + q)*3.), floor(h1(id + q + 1.)*3.))*.34 + .16, B1 = vec2(floor(h1(id + q + 2.)*3.), floor(h1(id + q + 3.)*3.))*.34 + .16, pa = p - A1, ba = B1 - A1; gl = max(gl, smoothstep(.1, .03, length(pa - ba*clamp(dot(pa, ba)/max(dot(ba, ba), .001), 0., 1.)))); } }
      g += .75*s7 + .8*gl; float burn = smoothstep(k*1.5 - .55, k*1.5 - .35, n*.6 + n2*.5); g *= on*burn; c = color*g*(1.15 + 2.4*cool) + color*.22*exp(-2.6*R)*burn*smoothstep(1., .8, R)*(.4 + cool); A = clamp(g*.5, 0., 1.)*.6;
    }
    float rim = smoothstep(1., .94, r); gl_FragColor = vec4(c*rim, A*rim);
    #include <colorspace_fragment>
  }`;

export interface Sweep { points: Float32Array; n: number } // n pairs of (inner, tip) in the creature's own space
export class Vfx {
  group = new THREE.Group(); trauma = 0; ripples: { p: V3; t: number; life: number; size: number; power: number }[] = []; impact = 0; on = true;
  private smokes: Ring; private sparkle: Ring; private bits: Record<Bit, Ring>; private live: Live[] = []; private lamps: { l: THREE.PointLight; t: number; life: number; power: number }[] = []; private later: { t: number; f: () => void }[] = [];
  constructor() {
    this.smokes = new Ring(quad, 480, { p0: 4, p1: 4, p2: 4, p3: 4, p4: 4, p5: 4 }); this.group.add(this.smokes.mesh = only(new THREE.Mesh(this.smokes.geo, smokeMaterial()), 8));
    this.sparkle = new Ring(quad, 3600, { p0: 4, p1: 4, p2: 4, p3: 4 }); this.group.add(this.sparkle.mesh = only(new THREE.Mesh(this.sparkle.geo, sparkMaterial()), 9));
    this.bits = Object.fromEntries((['rock', 'ice', 'rag', 'gob'] as Bit[]).map((k) => { const r = new Ring(bitShape(k), k === 'rag' ? 220 : 300, { p0: 4, p1: 4, p2: 4, p3: 4 }); this.group.add(r.mesh = only(new THREE.Mesh(r.geo, bitMaterial(k)), 3)); return [k, r]; })) as Record<Bit, Ring>;
    for (let i = 0; i < 3; i++) { const l = new THREE.PointLight('#fff', 0, 9, 1.6); this.group.add(l); this.lamps.push({ l, t: 1, life: 1, power: 0 }); }
    for (const r of [this.smokes, this.sparkle, ...Object.values(this.bits)]) r.mesh.visible = false;
  }
  private share = 1;
  /** Fewer particles and no lamps of its own, for weaker machines. */
  lean(share: number, lamps: boolean) { this.share = share; this.lamps.forEach((x, i) => { x.l.visible = lamps || !i; }); }
  get clock() { return now.value; }
  /** Drop whatever has not begun yet. */
  forget() { this.later = []; }
  after(s: number, f: () => void) { this.later.push({ t: now.value + s, f }); }
  smoke(book: Book, at: V3, o: Puff = {}) {
    const c = hdr(o.color ?? '#6a6460'), h = hdr(o.heat ?? '#000'), v = o.vel ?? v3(), life = (o.life ?? 1.2) * rnd(.88, 1.12), s = o.size ?? 1;
    this.smokes.put(life, [at.x, at.y, at.z, now.value], [v.x, v.y, v.z, life], [s, s * (o.grow ?? 1.5), o.turn ?? 0, BOOKS.indexOf(book)], [c.r, c.g, c.b, o.alpha ?? .85], [h.r, h.g, h.b, o.heat ? o.power ?? 2 : 0], [o.drag ?? 2.5, o.rise ?? 0, o.spin ?? 0, Math.random() - .5]);
  }
  /** A low wall of dust rolling out from a point. */
  dust(at: V3, r: number, color = '#5c544c', n = 7, heat?: string) {
    this.smoke('dust', v3(at.x, .16 * r, at.z), { size: r * 1.5, grow: 1.7, life: 1.25, color, alpha: .8, heat, power: .8 });
    for (let i = 0; i < n; i++) { const a = (i + rnd()) / n * 6.283, d = v3(Math.cos(a), 0, Math.sin(a)); this.smoke('blast', at.clone().addScaledVector(d, r * .3).setY(.1 * r + .08), { size: r * rnd(.4, .65), grow: 1.9, life: rnd(.8, 1.4), color, alpha: .6, vel: d.multiplyScalar(r * rnd(2.2, 3.6)).setY(rnd(.1, .5)), drag: 4.2, turn: rnd(-.5, .5), spin: rnd(-.8, .8) }); }
  }
  sparks(at: V3, o: Sparks) {
    const c = hdr(o.color, o.power ?? 3), dir = o.dir?.clone().normalize(), wide = o.spread ?? 1, d = v3(), many = o.n < 6 ? o.n : Math.ceil(o.n * this.share);
    for (let i = 0; i < many; i++) {
      do d.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)); while (d.lengthSq() > 1); d.normalize(); if (dir) d.multiplyScalar(wide * .6).add(dir).normalize(); else d.y = Math.abs(d.y) * .8 + (o.up ?? .1);
      const s = (o.speed ?? 4) * Math.pow(Math.random(), 1.4) * 1.3 + .3, life = (o.life ?? .6) * rnd(.45, 1.25), k = rnd(.6, 1.2), from = (o.from ?? .05) * rnd();
      this.sparkle.put(life, [at.x + d.x * from, Math.max(.04, at.y + d.y * from), at.z + d.z * from, now.value], [d.x * s, d.y * s, d.z * s, o.stretch ?? 1], [c.r * k, c.g * k, c.b * k, (o.size ?? .035) * rnd(.5, 1.3)], [o.drag ?? 2.4, o.fall ?? 5, life, 0]);
    }
  }
  /** Light drawn in to a point: the breath before the blow. */
  gather(at: V3, color: string, r: number, life = .5, n = 60, swirl = 2.5) {
    const c = hdr(color, 2.6); n = Math.ceil(n * this.share);
    for (let i = 0; i < n; i++) { const a = rnd(6.283), y = rnd(-.5, 1), q = r * rnd(.5, 1.1), L = life * rnd(.55, 1), late = life - L; this.sparkle.put(life, [at.x + Math.cos(a) * q, Math.max(.05, at.y + y * r * .8), at.z + Math.sin(a) * q, now.value + late], [at.x, at.y, at.z, 2.2], [c.r, c.g, c.b, .03 * rnd(.6, 1.4) * Math.max(1, r * .6)], [1, swirl, L, 1]); }
  }
  debris(at: V3, o: Bits) {
    const c = hdr(o.color), dir = o.dir?.clone().normalize(), many = Math.ceil(o.n * this.share);
    for (let i = 0; i < many; i++) {
      const a = rnd(6.283), s = (o.speed ?? 3) * rnd(.35, 1.2), d = v3(Math.cos(a) * s, (o.up ?? 4) * rnd(.45, 1.15), Math.sin(a) * s); if (dir) d.multiplyScalar(o.spread ?? .5).addScaledVector(dir, s); const life = (o.life ?? 1.6) * rnd(.7, 1.2), k = rnd(.65, 1.25), from = o.from ?? .2;
      this.bits[o.kind].put(life, [at.x + Math.cos(a) * from * rnd(), Math.max(.05, at.y), at.z + Math.sin(a) * from * rnd(), now.value], [d.x, d.y, d.z, life], [c.r * k, c.g * k, c.b * k, (o.size ?? .12) * rnd(.4, 1.3)], [rnd(), rnd(), rnd(), rnd(-14, 14)]);
    }
  }
  light(at: V3, color: string, power = 30, life = .5, reach = 9) { const s = this.lamps.filter((x) => x.l.visible).reduce((a, b) => (b.t / b.life > a.t / a.life ? b : a)); s.l.color.set(color); s.l.position.copy(at); s.l.distance = reach; s.t = 0; s.life = life; s.power = power * .5; }
  /** The air itself is hit: a lens that runs outward, bending what is behind it. */
  ripple(p: V3, size = 3, power = 1, life = .42) { if (this.ripples.length < 4) this.ripples.push({ p: p.clone(), t: 0, life, size, power }); }
  quake(k: number) { this.trauma = Math.min(1, Math.max(this.trauma, k)); }
  add(o: THREE.Object3D, life: number, tick?: Live['tick'], end?: () => void, parent: THREE.Object3D = this.group) { o.traverse((x) => { x.raycast = NONE; x.frustumCulled = false; }); parent.add(o); this.live.push({ o, t: 0, life, tick, end }); tick?.(0, 0); }
  ground(kind: Ground, at: V3, r: number, color: string, life = 2.4, fine = 1) {
    const u = { fine: { value: fine }, k: { value: 0 }, t: { value: 0 }, seed: { value: rnd(9) }, color: { value: hdr(color) }, kind: { value: GROUNDS.indexOf(kind) }, grain: { value: noise() } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, vertexShader: flatVert, fragmentShader: groundFrag, ...PREMUL, polygonOffset: true, polygonOffsetFactor: -2 })); m.rotation.x = -Math.PI / 2; m.rotation.z = rnd(6.28); m.scale.setScalar(r * 2); m.position.set(at.x, .035 + rnd(.01), at.z); m.renderOrder = 2;
    this.add(m, life, (t, k) => { u.t.value = t; u.k.value = k; });
  }
  /** The mark a claw or blade leaves in the air, following the exact arc it travelled. */
  slash(s: Sweep, on: THREE.Object3D, o: { color: string; edge?: string; life?: number; draw?: number; claws?: number; power?: number; wide?: number }) {
    const g = new THREE.BufferGeometry(), N = s.n, M = 6, p = new Float32Array(N * (M + 1) * 3), uv = new Float32Array(N * (M + 1) * 2), ix: number[] = [], w = o.wide ?? 1;
    // measured along the way the tip travelled, not by time: a limb is slow at the start of a swing and would leave a blunt block there
    const run = [0]; for (let i = 1; i < N; i++) { const a = i * 6; run.push(run[i - 1] + Math.hypot(s.points[a + 3] - s.points[a - 3], s.points[a + 4] - s.points[a - 2], s.points[a + 5] - s.points[a - 1])); } const all = run[N - 1] || 1, from = Math.max(0, all - 1.15);
    for (let i = 0; i < N; i++) for (let j = 0; j <= M; j++) { const q = i * (M + 1) + j, k = j / M, a = i * 6; for (let c = 0; c < 3; c++) p[q * 3 + c] = s.points[a + c] + (s.points[a + 3 + c] - s.points[a + c]) * (1 - (1 - k) * w); uv[q * 2] = (run[i] - from) / (all - from); uv[q * 2 + 1] = k; if (i < N - 1 && j < M) ix.push(q, q + 1, q + M + 1, q + 1, q + M + 2, q + M + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
    const u = { head: { value: 0 }, k: { value: 0 }, claws: { value: o.claws ?? 0 }, color: { value: hdr(o.color, o.power ?? 2) }, edge: { value: hdr(o.edge ?? '#ffffff', 1.6) }, seed: { value: rnd(9) }, grain: { value: noise() } }, draw = o.draw ?? .12, life = o.life ?? .46;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, ...PREMUL, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      fragmentShader: `varying vec2 u; uniform float head, k, claws, seed; uniform vec3 color, edge; ${NOISE}
        float h(float x){ return fract(sin(x*91.7 + seed*13.)*4375.5); }
        void main(){ float back = head*1.02 - u.x; if (back < 0. || u.x < 0.) discard; float along = clamp(u.x/max(head, .02), 0., 1.), full = pow(max(0., sin(3.1416*pow(along, 1.7))), 1.1); // a crescent: nothing at the tail, fattest two thirds along, a point at the front
          float streak = texture2D(grain, vec2(u.x*.42 - k*.3 + seed, u.y*1.6 + seed)).b, fine = texture2D(grain, vec2(u.x*.9 - k*.4, u.y*4.1 + seed)).r, body = 0., sharp = 0.;
          if (claws > .5) { for (int i = 0; i < 5; i++) { float f = float(i); if (f >= claws) break; float c = (f + .5)/claws + .16/claws*(h(f) - .5) + .05*(fine - .5), late = .32*h(f + 7.), T = full*smoothstep(late, late + .3, along), w = max(1e-4, .34/claws*T*(.45 + .85*h(f + 3.))); float d = abs(u.y - c)/w; body = max(body, smoothstep(1., .1, d)); sharp = max(sharp, smoothstep(.34, 0., d)*step(.02, T)); } body = max(body, .1*full*smoothstep(0., .5, u.y)*smoothstep(1., .8, u.y)); }
          else { float w = max(1e-4, full*.92), q = clamp((u.y - 1. + w)/w, 0., 1.); body = pow(q, 1.7)*step(.01, full); sharp = smoothstep(.9, .985, q)*step(.05, full); }
          float eat = k*1.35 + back*.35 - .12, live = smoothstep(eat - .14, eat + .12, streak*.8 + fine*.4); float a = body*live; vec3 c = color*a*(.25 + 1.1*streak*streak) + mix(color, edge, .55)*sharp*live*(.35 + 1.3*exp(-7.*back))*(1. - k);
          gl_FragColor = vec4(c*(1. - k*k), a*.45*(1. - k));
          #include <colorspace_fragment>
        }` })); m.renderOrder = 10;
    this.add(m, draw + life, (t) => { u.head.value = Math.min(1, t / draw); u.k.value = Math.max(0, (t - draw * .8) / (life + draw * .2)); }, undefined, on);
  }
  /** Things that come up out of the ground: ice, roots, tentacles, bone. */
  spikes(kind: 'ice' | 'root' | 'tentacle' | 'bone', at: V3, o: { n: number; r: number; tall: number; color: string; glow?: string; life?: number; lean?: number; dir?: V3 }) {
    const g = new THREE.Group(), life = o.life ?? 1.5, soft = kind === 'tentacle' || kind === 'root', u = { grow: { value: 0 }, clock: { value: 0 } }, glow = hdr(o.glow ?? '#000');
    const shape = soft ? new THREE.CylinderGeometry(.004, .1, 1, 8, 22).translate(0, .5, 0) : kind === 'ice' ? new THREE.CylinderGeometry(.07, .17, 1, 6, 3).translate(0, .5, 0).toNonIndexed() : new THREE.CylinderGeometry(.004, .11, 1, 7, 10).translate(0, .5, 0);
    if (kind === 'ice') { const p = shape.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > .99) p.setXYZ(i, p.getX(i) * .1 + .03, 1 + p.getX(i) * .8, p.getZ(i) * .1); shape.computeVertexNormals(); }
    const mat = new THREE.MeshStandardMaterial({ color: o.color, roughness: kind === 'ice' ? .12 : soft ? .35 : .55, metalness: 0, transparent: kind === 'ice', opacity: kind === 'ice' ? .9 : 1 });
    mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, u, { glow: { value: glow } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float clock, grow; varying float up_;').replace('#include <begin_vertex>', `vec3 transformed = position; up_ = position.y; float sd = modelMatrix[3][0]*3.1 + modelMatrix[3][2]*5.7;
        ${soft ? `float q = position.y; transformed.xz *= 1. + .16*sin(q*60.)*${kind === 'root' ? '1.4' : '.6'}; transformed.x += .55*q*q*sin(sd) + ${kind === 'tentacle' ? '.3*q*q*sin(clock*7. - q*4. + sd)' : '.12*q*sin(q*9. + sd)'}; transformed.z += .3*q*q*cos(sd*1.7) + ${kind === 'tentacle' ? '.24*q*q*cos(clock*6. - q*5. + sd)' : '.1*q*cos(q*11. + sd)'};` : kind === 'bone' ? 'transformed.x += .22*position.y*position.y*sin(sd); transformed.xz *= 1. + .12*sin(position.y*22.);' : ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 glow; uniform float clock; varying float up_;').replace('#include <opaque_fragment>', `float fr = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), ${kind === 'ice' ? '1.6' : '3.'}); outgoingLight += glow*(fr*${kind === 'ice' ? '1.1' : '.8'} + 2.2*exp(-5.*clock)*(1. - up_*.6)${kind === 'ice' ? ' + .22' : ''});\n#include <opaque_fragment>`); };
    mat.customProgramCacheKey = () => 'spike-' + kind;
    const list: { m: THREE.Mesh; s: number; w: number; d: number }[] = [];
    for (let i = 0; i < o.n; i++) {
      const a = (i + rnd(.8)) / o.n * 6.283, q = o.r * Math.sqrt((i + .5) / o.n) * rnd(.8, 1.15), m = new THREE.Mesh(shape, mat), s = o.tall * rnd(.55, 1.1) * (1.15 - .5 * q / o.r); m.position.set(Math.cos(a) * q, -.03, Math.sin(a) * q);
      const lean = (o.lean ?? .45) * (q / o.r) + rnd(.12), d = o.dir ? o.dir.clone().setY(0).normalize() : v3(Math.cos(a), 0, Math.sin(a)); m.rotation.set(d.z * lean, rnd(6.28), -d.x * lean); m.castShadow = true; g.add(m); list.push({ m, s, w: s * rnd(.75, 1.15), d: q / o.r * .1 + rnd(.05) });
    }
    g.position.set(at.x, 0, at.z);
    this.add(g, life, (t, k) => { u.clock.value = t; for (const x of list) { const q = Math.max(0, t - x.d), up = q < .1 ? 1.18 * (1 - (1 - q / .1) ** 3) : 1 + .18 * Math.exp(-(q - .1) * 14) * Math.cos((q - .1) * 30), down = kind === 'ice' ? (k > .985 ? 0 : 1) : 1 - Math.min(1, Math.max(0, (k - .68) / .3)) ** 2; x.m.scale.set(x.w * Math.min(1, up) * (.4 + .6 * down), Math.max(.001, x.s * up * down), x.w * Math.min(1, up) * (.4 + .6 * down)); } },
      kind === 'ice' ? () => { this.debris(g.position.clone().setY(o.tall * .35), { n: Math.min(26, o.n * 3), kind: 'ice', color: o.color, speed: o.r * 2.6, up: 2.6, size: o.tall * .13, from: o.r, life: 1.1 }); this.smoke('dust', g.position.clone().setY(.2), { size: o.r * 2.2, grow: 1.4, life: .8, color: '#cfe6ee', alpha: .5 }); } : undefined);
  }
  /** Lightning: redrawn from scratch every few hundredths, never the same twice. */
  bolt(a: V3, b: V3, color: string, o: { life?: number; wild?: number; width?: number; forks?: number } = {}) {
    const g = new THREE.Group(), life = o.life ?? .28, wide = o.width ?? .03, core = new THREE.MeshBasicMaterial({ color: hdr(color, 1.5).lerp(new THREE.Color(6, 6, 6), .6), toneMapped: false }), sheath = new THREE.MeshBasicMaterial({ color: hdr(color, 1.5), transparent: true, opacity: .4, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); let drawn = -1;
    const strand = (p: V3, q: V3, w: number, depth: number) => {
      const n = 12, len = p.distanceTo(q), pts = [p.clone()], wild = (o.wild ?? .16) * len, side = v3(); for (let i = 1; i < n; i++) { const k = i / n; side.set(rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)).multiplyScalar(wild * Math.sin(k * 3.14) * rnd(.3, 1)); pts.push(p.clone().lerp(q, k).add(side)); } pts.push(q.clone());
      const path = new THREE.CurvePath<V3>(); for (let i = 1; i < pts.length; i++) path.add(new THREE.LineCurve3(pts[i - 1], pts[i])); g.add(new THREE.Mesh(new THREE.TubeGeometry(path as never, n * 2, w, 4), core), new THREE.Mesh(new THREE.TubeGeometry(path as never, n * 2, w * 3.6, 5), sheath));
      if (depth) for (let f = 0; f < (o.forks ?? 2); f++) { const i = 3 + Math.floor(rnd(7)), e = pts[i].clone().add(v3(rnd(-1, 1), rnd(-.8, .5), rnd(-1, 1)).multiplyScalar(len * .28)); strand(pts[i], e, w * .55, 0); }
    };
    this.add(g, life, (t, k) => { const step = Math.floor(t / .045); if (step !== drawn) { drawn = step; for (const c of [...g.children]) { (c as THREE.Mesh).geometry.dispose(); g.remove(c); } if (step % 3 !== 2) strand(a, b, wide * (1 - .6 * k), 1); } sheath.opacity = .4 * (1 - k); });
  }
  /** A standing whirl of wind, fire or nothing. */
  funnel(at: V3, o: { r: number; tall: number; color: string; dark?: string; life?: number; spin?: number; flare?: number; alpha?: number }) {
    const g = new THREE.Group(), life = o.life ?? 1.4, us: Record<string, THREE.IUniform>[] = [];
    for (const [i, s] of [1, .72, 1.3].entries()) {
      const u = { t: now, k: { value: 0 }, dir: { value: (o.spin ?? 1) * (1 + i * .35) }, seed: { value: rnd(9) }, color: { value: hdr(o.color) }, dark: { value: hdr(o.dark ?? '#10141a') }, alpha: { value: o.alpha ?? 1 }, flare: { value: o.flare ?? .55 }, grain: { value: noise() }, thin: { value: i === 2 ? .5 : 1 } }; us.push(u);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40, 14, true).translate(0, .5, 0), new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, ...PREMUL,
        vertexShader: `varying vec2 u; varying float face; uniform float t, flare, k, seed; void main(){ u = uv; float y = uv.y, r = mix(flare, 1., pow(y, 1.4)) + .07*sin(y*9. - t*7. + seed); vec3 p = position; p.xz *= r; p.x += .13*sin(y*5. + t*4. + seed)*y; p.z += .13*cos(y*4.3 + t*3.6 + seed)*y; vec3 n = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(p, 1.); face = abs(dot(n, normalize(mv.xyz))); gl_Position = projectionMatrix*mv; }`,
        fragmentShader: `varying vec2 u; varying float face; uniform float t, k, dir, seed, alpha, thin; uniform vec3 color, dark; ${NOISE}
          void main(){ vec2 q = vec2(u.x*2. + u.y*.9*sign(dir) + t*.62*dir, u.y*.75 - t*.42 + seed); float a = texture2D(grain, q).r, b = texture2D(grain, q*vec2(2., 2.6) + .37*a).b, s = a*.62 + b*.5; float gate = .5 + .55*max(smoothstep(.2, 0., k), smoothstep(.55, 1., k)); float m = smoothstep(gate - .1, gate + .13, s)*smoothstep(0., .1, u.y)*smoothstep(1., .72, u.y)*smoothstep(.05, .5, face)*thin;
            float hot = smoothstep(gate + .1, gate + .34, s); vec3 c = mix(dark, color, .15 + .6*b)*m*.55 + color*hot*m*.55; gl_FragColor = vec4(c*alpha, m*.5*alpha);
            #include <colorspace_fragment>
          }` })); m.scale.set(o.r * s, o.tall * (i === 1 ? 1.12 : i === 2 ? .7 : 1), o.r * s); m.renderOrder = 7; g.add(m);
    }
    g.position.set(at.x, .02, at.z); this.add(g, life, (_t, k) => { for (const u of us) u.k.value = k; const p = 1 - (1 - Math.min(1, k * 5)) ** 3; g.scale.set(p * (1 + .25 * k), .5 + .5 * p, p * (1 + .25 * k)); });
  }
  /** A ball of something: 'void' swallows light, 'fire' gives it. follow(): where it is now. */
  orb(kind: 'void' | 'fire', o: { r: number; color: string; life: number; follow: () => V3; shape?: (k: number) => number }) {
    const u = { t: now, k: { value: 0 }, color: { value: hdr(o.color) }, hollow: { value: kind === 'void' ? 1 : 0 }, grain: { value: noise() } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, ...PREMUL, vertexShader: 'varying vec2 v; void main(){ v = uv*2. - 1.; vec4 c = modelViewMatrix*vec4(0., 0., 0., 1.); c.xy += position.xy*length(modelMatrix[0].xyz)*2.; c.z += .3; gl_Position = projectionMatrix*c; }',
      fragmentShader: `varying vec2 v; uniform float t, k, hollow; uniform vec3 color; ${NOISE}
        void main(){ float r = length(v)*1.9, a = atan(v.y, v.x)/6.2832; float w = texture2D(grain, vec2(a*2. + t*.5 + r*.35, r*.5 - t*.8)).b, w2 = texture2D(grain, vec2(a*3. - t*.7, r*.3 - t*.5)).r; vec3 c; float A;
          if (hollow > .5) { float in_ = smoothstep(.62, .55, r); float ring = smoothstep(.16, 0., abs(r - .64 - .06*(w2 - .5))); c = color*(ring*(1.6 + 3.*w) + pow(w, 3.)*2.2*smoothstep(1.7, .6, r)*(1. - in_)) + vec3(1.)*ring*ring*w*1.4; A = max(in_, .55*smoothstep(1.5, .6, r)); }
          else { float body = smoothstep(.95, .1, r + .5*(w - .5)); c = color*body*(1. + 2.6*w) + vec3(1., .95, .85)*pow(max(0., 1. - r), 2.)*4.; c += color*exp(-2.6*r)*.8; A = body*.4; }
          float e = smoothstep(1.9, 1.2, r); gl_FragColor = vec4(c*e, A*e);
          #include <colorspace_fragment>
        }` })); m.renderOrder = 9;
    this.add(m, o.life, (_t, k) => { m.position.copy(o.follow()); m.scale.setScalar(Math.max(.001, o.r * (o.shape ? o.shape(k) : Math.min(1, k * 4) * (k > .85 ? (1 - k) / .15 : 1)))); u.k.value = k; });
  }
  /** A shaft of light torn up out of the ground, ragged at the edges. */
  beam(at: V3, r: number, tall: number, color: string, life = 1.4) {
    const u = { t: now, k: { value: 0 }, color: { value: hdr(color) }, seed: { value: rnd(9) }, grain: { value: noise() }, size: { value: new THREE.Vector2(r * 2, tall) } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, ...PREMUL, side: THREE.DoubleSide, vertexShader: `varying vec2 v; uniform vec2 size; void main(){ v = vec2(uv.x*2. - 1., uv.y); vec3 c = modelMatrix[3].xyz, r = normalize(vec3(viewMatrix[0][0], 0., viewMatrix[2][0])); gl_Position = projectionMatrix*viewMatrix*vec4(c + r*position.x*size.x + vec3(0., uv.y*size.y, 0.), 1.); }`,
      fragmentShader: `varying vec2 v; uniform float t, k, seed; uniform vec3 color; ${NOISE}
        void main(){ float up = 1. - pow(1. - min(1., k*5.), 3.), n = texture2D(grain, vec2(v.x*.35 + seed, v.y*.55 - t*.9)).b, n2 = texture2D(grain, vec2(v.x*.9 - seed, v.y*1.3 - t*1.6)).r, w = (.34 + .5*n)*(1. - .55*k)*(1.15 - .5*v.y), x = abs(v.x)/max(w, .01);
          float body = smoothstep(1., .1, x), core = exp(-16.*x*x), end = smoothstep(-.004, .05, v.y - .035*x*x)*smoothstep(up, up - .3, v.y)*pow(1. - v.y, .7), eat = smoothstep(k*1.25 - .3, k*1.25 + .05, n*.7 + n2*.45); vec3 c = color*(body*(.35 + 1.3*n*n2*2.) + core*1.3) + (color*.5 + .5)*core*n2*1.1; gl_FragColor = vec4(c*end*eat*(1. - k*k), body*end*eat*.25*(1. - k));
          #include <colorspace_fragment>
        }` })); m.position.set(at.x, .03, at.z); m.renderOrder = 9; this.add(m, life, (_t, k) => { u.k.value = k; });
  }
  /** Rays standing out of a point, for things too bright to look at. */
  rays(at: V3, r: number, color: string, life = .6, n = 9) {
    const u = { t: now, k: { value: 0 }, n: { value: n }, color: { value: hdr(color, 1.05) }, seed: { value: rnd(9) }, grain: { value: noise() } };
    const m = new THREE.Mesh(quad, new THREE.ShaderMaterial({ uniforms: u, ...PREMUL, vertexShader: 'varying vec2 v; void main(){ v = uv*2. - 1.; vec4 c = modelViewMatrix*vec4(0., 0., 0., 1.); c.xy += position.xy*length(modelMatrix[0].xyz); c.z += .4; gl_Position = projectionMatrix*c; }',
      fragmentShader: `varying vec2 v; uniform float t, k, n, seed; uniform vec3 color; ${NOISE}
        void main(){ float r = length(v), a = atan(v.y, v.x)/6.2832; float s = texture2D(grain, vec2(a*n*.111 + seed, seed + t*.05)).b, s2 = texture2D(grain, vec2(a*n*.25 - seed, seed*2. - t*.08)).a; float out_ = 1. - pow(1. - min(1., k*3.2), 3.), len = out_*(.35 + .75*s*s2*1.6); float ray = pow(s, 5.)*2.8*(.4 + s2)*smoothstep(len, len*.15, r)*smoothstep(0., .06, r - k*.35);
          float heart = exp(-18.*r)*1.6*(1. - k); vec3 c = color*(ray + heart) + vec3(1.)*(pow(ray, 2.)*.25 + heart*.6); gl_FragColor = vec4(c*(1. - k)*(1. - k)*smoothstep(1., .8, r), 0.);
          #include <colorspace_fragment>
        }` })); m.position.copy(at); m.scale.setScalar(r * 2); m.renderOrder = 10; this.add(m, life, (_t, k) => { u.k.value = k; });
  }
  tick(dt: number) {
    now.value += dt; for (const x of this.later.filter((q) => q.t <= now.value)) x.f(); this.later = this.later.filter((q) => q.t > now.value);
    this.smokes.flush(); this.sparkle.flush(); for (const r of Object.values(this.bits)) r.flush();
    for (const s of this.lamps) { s.t += dt; const k = s.t / s.life; s.l.intensity = k < 1 ? s.power * (1 - k) ** 2 * (.85 + .15 * Math.sin(s.t * 70)) : 0; }
    for (const x of this.live) { x.t += dt; if (x.t < x.life) x.tick?.(x.t, x.t / x.life); }
    for (const x of this.live.filter((q) => q.t >= q.life)) { x.end?.(); x.o.removeFromParent(); x.o.traverse((o) => { const m = o as THREE.Mesh; if (m.geometry && m.geometry !== quad) m.geometry.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); }
    this.live = this.live.filter((q) => q.t < q.life);
    for (const r of this.ripples) r.t += dt; this.ripples = this.ripples.filter((r) => r.t < r.life);
    this.trauma = Math.max(0, this.trauma - dt * 1.9); this.impact = Math.max(0, this.impact - dt / .09);
  }
}
