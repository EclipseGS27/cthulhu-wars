// A Gate: a kerb of cut stones carved with signs, horns of rock leaning in from behind, and a well that really goes down. Everything is
// worked out in the shader, so it stays sharp however close the camera comes. The stones and the well share one colour and one clock.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise } from './vfx';

export const hash = (x: number, y = 0) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const bump = (x: number, y: number, z: number) => Math.sin(x * 7.1 + 1.7 * Math.sin(y * 5.3 + z * 3.1)) * Math.sin(z * 6.3 + 1.3 * Math.sin(x * 4.7 - y * 6.1)) * .6 + Math.sin(x * 17 + z * 13 + y * 9) * Math.sin(y * 19 - x * 11) * .4;
const STONES = 13, WELL = .6;

/** A stone with worn corners. `place` puts a point of the cube (-1 to 1 each way) where it belongs. */
export function stone(nx: number, ny: number, nz: number, worn: number, rough: number, seed: number, place: (x: number, y: number, z: number) => THREE.Vector3) {
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(2, 2, 2, nx, ny, nz); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-4);
  const p = g.attributes.position, shade = new Float32Array(p.count), q = new THREE.Vector3(), inner = new THREE.Vector3(), lim = 1 - worn, tight = (v: number) => Math.sign(v) * Math.abs(v) ** .62; // more points near the corners
  for (let i = 0; i < p.count; i++) {
    q.set(tight(p.getX(i)), tight(p.getY(i)), tight(p.getZ(i))); inner.copy(q).clampScalar(-lim, lim); const out = q.clone().sub(inner); if (out.lengthSq()) out.setLength(worn); q.copy(inner).add(out);
    const at = place(q.x, q.y, q.z), n = bump(at.x * 2.4 + seed, at.y * 2.4, at.z * 2.4 - seed), chip = Math.max(0, bump(at.x * 5 - seed, at.y * 5 + seed, at.z * 5) - .42) * 1.6, m = place(q.x * .8, q.y * .8, q.z * .8).sub(at).normalize();
    at.addScaledVector(m, rough * (.5 * n + chip)); p.setXYZ(i, at.x, Math.max(-.02, at.y), at.z); shade[i] = Math.min(1, .35 + .65 * (q.y + 1) / 1.1) * (1 - .3 * Math.abs(q.z) ** 6);
  }
  g.setAttribute('shade', new THREE.BufferAttribute(shade, 1)); g.computeVertexNormals(); return g;
}
/** Two casts, so neighbouring Gates are not twins. Horns stand at the back and sides: the front stays open for whoever holds the Gate. */
const casts: THREE.BufferGeometry[] = [];
function cast(k: number) {
  if (casts[k]) return casts[k]; const list: THREE.BufferGeometry[] = [], turn = Math.PI * 2 / STONES;
  for (let i = 0; i < STONES; i++) { const s = i * 3.7 + k * 41, a = i * turn, w = turn * (.5 - .035 - .03 * hash(s)), high = .1 + .05 * hash(s, 1), far = .82 + .05 * hash(s, 2), tip = (hash(s, 3) - .5) * .035, off = (hash(s, 4) - .5) * .02;
    list.push(stone(8, 5, 9, .2, .02, s, (x, y, z) => { const r = WELL - .015 + off + (far - WELL) * (x + 1) / 2, b = a + z * w; return new THREE.Vector3(Math.cos(b) * r, high * (y + 1) / 2 + tip * x * (y + 1) / 2, Math.sin(b) * r); })); }
  const horns: [deg: number, tall: number, thick: number, broken: number][] = k ? [[-120, .84, .1, 0], [-63, 1.0, .11, 0], [-165, .56, .09, 0], [-18, .22, .1, 1], [148, .13, .08, 1], [28, .16, .08, 1]] : [[-115, 1.02, .11, 0], [-59, .82, .1, 0], [-13, .58, .09, 0], [-160, .26, .1, 1], [30, .12, .08, 1], [152, .17, .08, 1]];
  horns.forEach(([deg, tall, thick, broken], i) => { const a = deg * Math.PI / 180, s = 90 + i * 5.3 + k * 17, out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)), side = new THREE.Vector3(-out.z, 0, out.x);
    list.push(stone(5, 16, 5, .3, .03, s, (x, y, z) => { const t = (y + 1) / 2, slim = broken ? 1 - .3 * t : (1 - t) ** .85 * .97 + .03, twist = t * .9 * (hash(s) - .5), cx = x * Math.cos(twist) - z * Math.sin(twist), cz = x * Math.sin(twist) + z * Math.cos(twist), lean = .9 + .1 * Math.sin(t * 2.8) - (broken ? .03 : .2) * t * t, slope = broken ? .16 * x * t * thick * 4 : 0;
      return out.clone().multiplyScalar(lean + cx * thick * slim).addScaledVector(side, cz * thick * 1.12 * slim + .05 * (hash(s, 2) - .5) * t).setY(tall * t + slope); })); });
  const g = mergeGeometries(list)!; for (const x of list) x.dispose(); return casts[k] = g;
}

/** What the keeper stands on: a slab torn from the same rock, held up by nothing, with a few stones that came up with it. */
let slab: THREE.BufferGeometry | null = null;
function dais() {
  if (slab) return slab; const list = [stone(12, 5, 12, .16, .03, 31, (x, y, z) => { const a = Math.atan2(z, x), r = Math.max(Math.abs(x), Math.abs(z)) * (.325 + .035 * Math.sin(a * 3 + 1) + .02 * Math.sin(a * 7)), down = (1 - y) / 2; return new THREE.Vector3(Math.cos(a) * r * (1 - .45 * down), .075 - .2 * down, Math.sin(a) * r * (1 - .45 * down)); })];
  for (const [deg, r, size] of [[64, .455, .05], [97, .47, .036], [205, .46, .042], [318, .45, .034], [20, .465, .028]]) { const a = deg * Math.PI / 180; list.push(stone(4, 4, 4, .3, .012, deg, (x, y, z) => new THREE.Vector3(Math.cos(a) * r + x * size * 1.25, .045 + y * size * .6, Math.sin(a) * r + z * size))); }
  const g = mergeGeometries(list)!; for (const x of list) x.dispose(); return slab = g;
}
const SHARED = `uniform vec3 tint; uniform float time; uniform sampler2D grain;`;
/** The signs cut into the kerb, one to a stone. */
const SIGNS = `float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
  float sign_(vec2 p, vec2 id){ float d = 9.; for (int i = 0; i < 4; i++) { float q = float(i)*7.; vec2 A = vec2(floor(h1(id + q)*3.), floor(h1(id + q + 1.)*3.))*.5, B = vec2(floor(h1(id + q + 2.)*3.), floor(h1(id + q + 3.)*3.))*.5; if (distance(A, B) < .1) B = vec2(A.y, 1. - A.x); vec2 pa = p - A, ba = B - A; d = min(d, length(pa - ba*clamp(dot(pa, ba)/max(dot(ba, ba), .001), 0., 1.))); } return d; }`;
const KERB = `cutAt_()`;
/** Weathered stone that may carry a glowing cut: `cut` is the distance to it, below .1 inside. */
export function rock(u: Record<string, THREE.IUniform>, o = { key: 'gate-rock', color: '#7d7a74', helper: '', cut: KERB, glow: '' }) {
  const m = new THREE.MeshStandardMaterial({ color: o.color, roughness: .82, metalness: 0 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; varying float vShade; varying vec3 vAt, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvShade = shade; vAt = position; vUp = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vShade; varying vec3 vAt, vUp; ${SHARED} ${SIGNS} ${o.helper}
        vec4 rough3(vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.)); w /= w.x + w.y + w.z; return texture2D(grain, p.yz)*w.x + texture2D(grain, p.xz)*w.y + texture2D(grain, p.xy)*w.z; }
        float cutAt_(){ float r = length(vAt.xz), a = atan(vAt.z, vAt.x)/6.28318*${STONES}.; vec2 id = vec2(floor(a + .5), seed), p = vec2((a - floor(a + .5))*.36*r/.7 + .06, (r - .645)*1.) / .12; return vUp.y < .4 || r > .8 || vAt.y > .2 ? .6 : sign_(p, id); }`.replace('uniform vec3 tint;', 'uniform vec3 tint; uniform float seed;'))
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 g0 = rough3(vAt*.9 + seed, vUp), g1 = rough3(vAt*2.7 - seed, vUp); float crackle = smoothstep(.07, .0, abs(g0.b - .52))*smoothstep(.35, .7, g1.r), ao = vShade*vShade*(.55 + .45*smoothstep(-.02, .1, vAt.y)); float cutD = ${o.cut}, px = min(fwidth(cutD), .05) + .001, cut = smoothstep(.1 + px, .1 - px, cutD), lip = smoothstep(.2, .1, cutD)*(1. - cut);
        diffuseColor.rgb *= mix(vec3(.62, .66, .7), vec3(1.18, 1.1, .98), g0.r)*(.55 + .75*g1.r)*(.35 + .75*ao)*(1. - .75*crackle); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .16, .1)*(.5 + g1.r), smoothstep(.52, .68, g0.g*.5 + g1.b*.45)*.55*vUp.y*step(0., vUp.y)); diffuseColor.rgb *= 1. - .85*cut; diffuseColor.rgb += .1*lip;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hgt = (rough3(vAt*2.7 - seed, vUp).r*.6 + rough3(vAt*6.5, vUp).b*.4)*.022 - .02*cut; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1); vec3 gr = sign(det)*(dFdx(hgt)*R1 + dFdy(hgt)*R2); normal = normalize(abs(det)*normal - gr); }`)
      .replace('#include <opaque_fragment>', `{ float r = length(vAt.xz), in_ = clamp(dot(normalize(vUp.xz + 1e-4), -vAt.xz/max(r, .01)), 0., 1.); float beat = .8 + .2*sin(time*2. + atan(vAt.z, vAt.x)*2.);
        outgoingLight += diffuseColor.rgb*tint*in_*(3.2*exp(-7.*max(0., r - ${WELL.toFixed(2)}))*exp(-2.2*vAt.y) + .5*exp(-3.*vAt.y)); outgoingLight += (tint*2.1 + .12)*cut*beat; outgoingLight += tint*.16*smoothstep(.42, .1, cutD); ${o.glow} }
        #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => o.key; return m;
}
const mouth = new THREE.CircleGeometry(WELL + .03, 48);
/** The well: each pixel follows its line of sight down until it meets the turning wall. */
const well = (u: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ uniforms: u,
  vertexShader: 'varying vec3 at, eye; void main(){ at = vec3(position.x, 0., -position.y); eye = (inverse(modelMatrix)*vec4(cameraPosition, 1.)).xyz; eye = vec3(eye.x, eye.z, -eye.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
  fragmentShader: `varying vec3 at, eye; uniform float seed, held; ${SHARED} float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
    float wide(float d){ return ${WELL.toFixed(2)}*(.07 + .95*exp(-2.5*d)); }
    void main(){ vec3 v = normalize(at - eye); vec2 run = v.xz/max(-v.y, .3)*.62; float d = 0., was = 0.; bool hit = false; for (int i = 0; i < 20; i++) { was = d; d += .055; if (length(at.xz + run*d) > wide(d)) { hit = true; break; } }
      if (hit) for (int i = 0; i < 5; i++) { float m = (was + d)*.5; if (length(at.xz + run*m) > wide(m)) d = m; else was = m; }
      vec2 p = at.xz + run*d; float r = length(p), a = atan(p.y, p.x); vec3 c;
      float twist = a*3. - d*8.5 + time*1.6, n = texture2D(grain, vec2(a/6.28318*2. - d*.5 + time*.09, d*.8 - time*.12 + seed)).b, n2 = texture2D(grain, vec2(a/6.28318*4. - d*1.1 + time*.16, d*1.7 - time*.2)).r;
      float arm = .5 + .5*sin(twist + (n - .5)*2.6), edge = pow(arm, 5.), body = pow(arm, 1.6), deep = smoothstep(0., .9, d);
      if (hit) { c = tint*(.02 + 1.05*body*(.3 + n) + .16*n2*n2) + (tint*1.7 + .38)*edge*(.4 + 1.1*n); c *= smoothstep(-.02, .12, d)*(1. - .8*smoothstep(.55, 1.05, d)); }
      else { float q = r/wide(d), s2 = texture2D(grain, p*1.6 + time*.05).r; c = tint*(.08 + .4*s2) + (tint + .8)*pow(max(0., 1. - q), 2.)*1.2; }
      vec2 g = floor(p*26.), f = fract(p*26.) - .5; c += step(.93, h1(g))*smoothstep(.3, .05, length(f))*(.5 + .5*sin(time*4. + h1(g + 2.)*40.))*(tint + .5)*.7*deep;
      float R = length(at.xz); vec2 under = at.xz + run*.16; c *= 1. - .82*held*smoothstep(.43, .2, length(under)); // the slab's shadow falls down the well
      c += (tint*1.6 + .25)*smoothstep(.02, 0., abs(R - ${(WELL - .025).toFixed(3)}))*(.45 + .8*n2);
      c *= 1. - .5*smoothstep(.12, .75, dot(tint, vec3(.3, .59, .11))); // pale colours would drown the spiral
      gl_FragColor = vec4(c, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
export function portal(area: string) {
  const n = [...area].reduce((a, c) => a + c.charCodeAt(0), 0), u = { tint: { value: new THREE.Color() }, time: { value: 0 }, grain: { value: noise() }, seed: { value: (n % 17) * .37 }, held: { value: 0 } }, group = new THREE.Group();
  const hole = well(u), disk = new THREE.Mesh(mouth, hole), stones = new THREE.Mesh(cast(n % 2), rock(u)); disk.rotation.x = -Math.PI / 2; disk.position.y = .03; stones.castShadow = stones.receiveShadow = true; stones.rotation.y = ((n % 7) - 3) * .07; for (const o of [disk, stones]) { o.scale.setScalar(1.12); group.add(o); }
  // carved with one ring; its broken sides catch the light from below
  const top = new THREE.Mesh(dais(), rock(u, { key: 'gate-dais', color: '#8a8680', helper: '', cut: 'vUp.y < .5 || length(vAt.xz) > .36 ? .6 : abs(length(vAt.xz) - .262)*7.', glow: 'outgoingLight += diffuseColor.rgb*tint*2.6*smoothstep(.55, -.2, vUp.y)*smoothstep(.09, -.05, vAt.y);' })); top.castShadow = top.receiveShadow = true; top.scale.setScalar(1.12); top.rotation.y = n * 1.3; group.add(top);
  /** k: 0 the well stands open, 1 the slab is up. */
  let up = -1; group.userData.raise = (k: number, t: number) => { up = k; u.held.value = k; top.visible = k > .01; const e = 1 - (1 - k) ** 3; top.position.y = -.34 * (1 - e) + .006 * Math.sin(t * 1.3 + n) * k; top.rotation.y = n * 1.3 + (1 - e) * 1.6; }; group.userData.raised = () => up; group.userData.raise(0, 0);
  group.userData.portal = hole; group.userData.free = () => { hole.dispose(); (stones.material as THREE.Material).dispose(); (top.material as THREE.Material).dispose(); }; return group;
}
