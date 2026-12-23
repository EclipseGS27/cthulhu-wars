// A Gate: a torn island of rock with four hollow pillars and a seal cut into its floor. When a faction holds it, the seal burns in its
// colour and a soft light of the same colour stands over each hollow. The cuts are worked out in the shader, so they stay sharp up close.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise } from './vfx';

export const hash = (x: number, y = 0) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
const bump = (x: number, y: number, z: number) => Math.sin(x * 7.1 + 1.7 * Math.sin(y * 5.3 + z * 3.1)) * Math.sin(z * 6.3 + 1.3 * Math.sin(x * 4.7 - y * 6.1)) * .6 + Math.sin(x * 17 + z * 13 + y * 9) * Math.sin(y * 19 - x * 11) * .4;
const WELL = .6, SIZE = .84; // drawn at .86 across the rock's edge, then scaled: keep `GATE` in formation.ts in step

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
/** Where the four hollow pillars stand: the two nearer the camera are broken lower, so whoever holds the Gate stays in view. */
const PILLARS: [deg: number, tall: number, wide: number][][] = [[[-137, .62, .165], [-44, .55, .155], [41, .36, .15], [139, .4, .155]], [[-131, .54, .155], [-49, .64, .165], [46, .4, .155], [134, .34, .15]]];
const REACH = .72, FLOOR = .1;
/** Two casts, so neighbouring Gates are not twins: a torn island of rock with a level floor, four hollow pillars, rubble and a few skulls. `shade` above 1 lies inside a hollow, below 0 is bone. */
const casts: THREE.BufferGeometry[] = [];
function cast(k: number) {
  if (casts[k]) return casts[k]; const V = THREE.Vector3, rad = Math.PI / 180, list: THREE.BufferGeometry[] = [];
  list.push(stone(34, 5, 34, .1, .03, 11 + k * 23, (x, y, z) => { const a = Math.atan2(z, x), m = Math.max(Math.abs(x), Math.abs(z)), edge = .84 + .045 * Math.sin(a * 5 + k * 2) + .035 * Math.sin(a * 11 + k) + .02 * Math.sin(a * 23), down = (1 - y) / 2, r = m * edge * (1 + .06 * down), out = Math.max(0, r - .5);
    return new V(Math.cos(a) * r, FLOOR * (1 - down) + (1 - down) * (.05 * Math.sin(Math.min(1, out * 9) * Math.PI) * (.4 + .6 * Math.sin(a * 9 + k)) - .16 * Math.max(0, out - .2)), Math.sin(a) * r); }));
  PILLARS[k].forEach(([deg, tall, wide], i) => { const a = deg * rad, out = new V(Math.cos(a), 0, Math.sin(a)), side = new V(-out.z, 0, out.x), s = 60 + i * 7.7 + k * 19, turn = (hash(s) - .5) * .5, foot = .02;
    const at = (x: number, z: number, h: number, w: number) => { const cx = x * Math.cos(turn) - z * Math.sin(turn), cz = x * Math.sin(turn) + z * Math.cos(turn); return out.clone().multiplyScalar(REACH + cx * w + .1 * h).addScaledVector(side, cz * w).setY(h); };
    const g = stone(16, 9, 16, .1, .028, s, (x, y, z) => { const t = (y + 1) / 2, in_ = Math.max(Math.abs(x), Math.abs(z)), hollow = y > .97 ? THREE.MathUtils.smoothstep(.7 - in_, 0, .16) : 0, w = wide * (1.12 - .24 * t + .05 * Math.sin(t * 9 + s)); return at(x * (1 - .2 * hollow), z * (1 - .2 * hollow), foot + (tall - foot) * t + .1 * wide * Math.sin(x * 2 + z * 3 + s) * t - hollow * Math.min(.3, tall * .62), w); });
    // whatever sank below the rim is the inside of the hollow
    const q = g.attributes.position, sh = g.attributes.shade as THREE.BufferAttribute, axis = new V(), v = new V(), depth = Math.min(.3, tall * .62); for (let j = 0; j < q.count; j++) { v.fromBufferAttribute(q, j); axis.copy(out).multiplyScalar(REACH + .1 * v.y); const near = Math.hypot(v.x - axis.x, v.z - axis.z); if (near < wide * .74 && v.y < tall - .035 && v.y > tall - depth - .06) sh.setX(j, 1.25 + Math.min(1, (tall - v.y) / depth)); }
    list.push(g);
    // the broken step on its inner side, and a block fallen beside it
    list.push(stone(5, 5, 7, .16, .022, s + 1, (x, y, z) => at(-1.25 + x * .52, z * .8, foot + tall * .52 * (y + 1) / 2 + .02 * x, wide)));
    list.push(stone(4, 4, 4, .22, .02, s + 2, (x, y, z) => at(.1 + x * .5, (i % 2 ? 1.45 : -1.45) + z * .42, foot + (.1 + .07 * hash(s, 3)) * (y + 1) / 2, wide))); });
  for (let i = 0; i < 15; i++) { const s = 200 + i * 3.1 + k * 31, a = i / 15 * 6.283 + hash(s) * .3, r = .62 + .2 * hash(s, 1), w = .035 + .045 * hash(s, 2); list.push(stone(4, 4, 4, .24, .014, s, (x, y, z) => { const b = hash(s, 4) * 6, cx = x * Math.cos(b) - z * Math.sin(b), cz = x * Math.sin(b) + z * Math.cos(b); return new V(Math.cos(a) * r + cx * w * 1.3, .07 + w * (y + 1) * .75, Math.sin(a) * r + cz * w); })); }
  // skulls among the rubble, never in the hollows
  for (const [deg, r, size, tilt] of k ? [[88, .66, .052, .2], [101, .73, .046, -.4], [6, .7, .05, .5], [-8, .77, .042, 0], [-88, .7, .046, .3], [178, .72, .05, -.2]] : [[80, .7, .05, -.3], [92, .64, .046, .3], [104, .74, .05, .1], [-3, .72, .048, .4], [-95, .72, .046, 0], [186, .7, .05, .5], [173, .77, .042, -.3]]) list.push(skull(deg * rad, r, size * 1.2, tilt));
  const g = mergeGeometries(list)!; for (const x of list) x.dispose(); return casts[k] = g;
}
/** One skull: a round brow, a narrow jaw, two dark sockets and the hole of the nose. */
function skull(a: number, r: number, size: number, tilt: number) {
  const g = mergeVertices(((): THREE.BufferGeometry => { const b: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 5); b.deleteAttribute('uv'); b.deleteAttribute('normal'); return b; })(), 1e-4), p = g.attributes.position, shade = new Float32Array(p.count), v = new THREE.Vector3(), out = Math.PI / 2 + tilt; // all look roughly towards the players
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const dent = (y: number, z: number, w: number) => v.x > 0 ? Math.max(0, 1 - Math.hypot(v.y - y, Math.abs(v.z) - z) / w) : 0, eye = dent(.02, .36, .27), nose = dent(-.3, 0, .16), low = THREE.MathUtils.smoothstep(-v.y, .2, .7);
    shade[i] = -(1 - .8 * Math.min(1, 1.7 * Math.max(eye, nose))) * (.72 + .28 * v.y); const x = (v.x * 1.18 - .28 * eye - .15 * nose + .16 * low * Number(v.x > 0)) * (1 - .25 * low), y = v.y * .98, z = v.z * (.92 - .36 * low), lean = .55, X = x * Math.cos(lean) - y * Math.sin(lean), Y = y * Math.cos(lean) + x * Math.sin(lean);
    p.setXYZ(i, Math.cos(a) * r + (X * Math.cos(out) - z * Math.sin(out)) * size, FLOOR + .015 + (Y + .72) * size, Math.sin(a) * r + (X * Math.sin(out) + z * Math.cos(out)) * size); }
  g.setAttribute('shade', new THREE.BufferAttribute(shade, 1)); g.computeVertexNormals(); return g;
}
/** The soft light standing over each hollow. */
const beams: THREE.BufferGeometry[] = [];
function beam(k: number) {
  if (beams[k]) return beams[k]; const list = PILLARS[k].map(([deg, tall, wide]) => { const g = new THREE.CylinderGeometry(wide * .95, wide * .5, .42, 20, 6, true), a = deg * Math.PI / 180, r = REACH + .1 * tall; g.translate(Math.cos(a) * r, tall + .1, Math.sin(a) * r); return g; });
  const g = mergeGeometries(list)!; for (const x of list) x.dispose(); return beams[k] = g;
}
const SHARED = `uniform vec3 tint; uniform float time; uniform sampler2D grain;`;
/** The signs cut into the kerb, one to a stone. */
const SIGNS = `float h1(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5); }
  float sign_(vec2 p, vec2 id){ float d = 9.; for (int i = 0; i < 4; i++) { float q = float(i)*7.; vec2 A = vec2(floor(h1(id + q)*3.), floor(h1(id + q + 1.)*3.))*.5, B = vec2(floor(h1(id + q + 2.)*3.), floor(h1(id + q + 3.)*3.))*.5; if (distance(A, B) < .1) B = vec2(A.y, 1. - A.x); vec2 pa = p - A, ba = B - A; d = min(d, length(pa - ba*clamp(dot(pa, ba)/max(dot(ba, ba), .001), 0., 1.))); } return d; }`;
/** Weathered stone that may carry a glowing cut: `cut` is the distance to it, below .1 inside. */
export function rock(u: Record<string, THREE.IUniform>, o: { key: string; color: string; helper: string; cut: string; glow: string; dye?: string; burn?: string; lit?: string }) {
  const m = new THREE.MeshStandardMaterial({ color: o.color, roughness: .82, metalness: 0 });
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float shade; centroid varying float sShade; centroid varying vec3 sAt, sUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nsShade = shade; sAt = position; sUp = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\ncentroid varying float sShade; centroid varying vec3 sAt, sUp; float vShade; vec3 vAt, vUp; ${SHARED} ${SIGNS} ${o.helper}
        vec4 rough3(vec3 p, vec3 n){ vec3 w = pow(abs(n), vec3(4.)); w /= max(w.x + w.y + w.z, 1e-4); return texture2D(grain, p.yz)*w.x + texture2D(grain, p.xz)*w.y + texture2D(grain, p.xy)*w.z; }`.replace('uniform vec3 tint;', 'uniform vec3 tint; uniform float seed;'))
      // At the rim of a stone seen edge-on the card guesses these far outside it, and one such pixel would light up the whole screen: keep them within what a stone can have.
      .replace('#include <color_fragment>', `#include <color_fragment>
        vShade = clamp(sShade, -1., 2.3); vAt = clamp(sAt, vec3(-1.5, -.4, -1.5), vec3(1.5)); vUp = clamp(sUp, -1., 1.);
        vec4 g0 = rough3(vAt*.9 + seed, vUp), g1 = rough3(vAt*2.7 - seed, vUp); float crackle = smoothstep(.07, .0, abs(g0.b - .52))*smoothstep(.35, .7, g1.r), ao = vShade*vShade*(.55 + .45*smoothstep(-.02, .1, vAt.y)); float cutD = ${o.cut}, px = min(fwidth(cutD), .05) + .001, cut = smoothstep(.1 + px, .1 - px, cutD), lip = smoothstep(.2, .1, cutD)*(1. - cut);
        diffuseColor.rgb *= mix(vec3(.62, .66, .7), vec3(1.18, 1.1, .98), g0.r)*(.55 + .75*g1.r)*(.35 + .75*ao)*(1. - .75*crackle); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.12, .16, .1)*(.5 + g1.r), smoothstep(.52, .68, g0.g*.5 + g1.b*.45)*.55*vUp.y*step(0., vUp.y)); diffuseColor.rgb *= 1. - .85*cut; diffuseColor.rgb += .1*lip; ${o.dye ?? ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { float hgt = (rough3(vAt*2.7 - seed, vUp).r*.6 + rough3(vAt*6.5, vUp).b*.4)*.022 - .02*cut; vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1); vec3 gr = sign(det)*(dFdx(hgt)*R1 + dFdy(hgt)*R2); vec3 bent = abs(det)*normal - gr; float len = length(bent); if (len > 1e-9) normal = bent/len; }`)
      .replace('#include <opaque_fragment>', `{ float r = length(vAt.xz), in_ = clamp(dot(normalize(vUp.xz + 1e-4), -vAt.xz/max(r, .01)), 0., 1.); float beat = .8 + .2*sin(time*2. + atan(vAt.z, vAt.x)*2.);
        outgoingLight += diffuseColor.rgb*tint*in_*${o.lit ?? '1.'}*(3.2*exp(-7.*max(0., r - ${WELL.toFixed(2)}))*exp(-2.2*vAt.y) + .5*exp(-3.*vAt.y)); outgoingLight += (tint*2.1 + .12)*cut*beat${o.burn ?? ''}; outgoingLight += tint*.16*smoothstep(.42, .1, cutD)${o.burn ?? ''}; ${o.glow} }
        #include <opaque_fragment>`); };
  m.customProgramCacheKey = () => o.key; return m;
}
/** The seal in the floor: a rune ring, a five-pointed star drawn in one line, and a diamond in each of its notches. p is in seal radii, 1 at the rim. */
const SEAL = `uniform float held; const float SR = .47;
  float seg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d*clamp(dot(q, d)/dot(d, d), 0., 1.)); }
  float seal_(){ if (vShade < 0. || vShade > 1.01 || vUp.y < .6 || vAt.y > .135) return .6; vec2 p = vAt.xz/SR; float r = length(p); if (r > 1.06) return .6; float d = min(abs(r - .98), abs(r - .8)), a = atan(p.y, p.x);
    for (int i = 0; i < 5; i++) { float q = 1.2566*float(i) - 1.5708, w = q + 2.5133, n = q + .6283; d = min(d, seg(p, vec2(cos(q), sin(q))*.77, vec2(cos(w), sin(w))*.77)); vec2 c = vec2(cos(n), sin(n)), o = vec2(-c.y, c.x), e = vec2(abs(dot(p, c) - .47), abs(dot(p, o))); d = min(d, abs(e.x + e.y - .16)*.7071); }
    d *= 3.4; float cell = a/6.28318*22.; vec2 id = vec2(floor(cell), seed), g = vec2((fract(cell) - .5)*.255 + .05, r - .84)/.1; if (r > .81 && r < .97) d = min(d, sign_(g, id)*.42); return d; }`;
const HOLLOW = `{ float in2 = smoothstep(1.03, 1.3, vShade), low = clamp(vShade - 1.25, 0., 1.); vec3 hot = tint*(.08 + 1.*low*low)*(.8 + .2*sin(time*1.7 + vAt.x*9. + vAt.z*5.)) + .1*low*low; outgoingLight = mix(outgoingLight, outgoingLight*.25 + hot*mix(.3, 1., held), in2); }
  { float r = length(vAt.xz); outgoingLight += diffuseColor.rgb*tint*held*(vShade < 0. ? .35 : 1.)*(1.1*smoothstep(.62, .1, r)*smoothstep(.3, .9, vUp.y)*step(vAt.y, .2) + .5*exp(-5.*max(0., r - .45))*exp(-5.*vAt.y)); outgoingLight *= mix(.8, 1., held); }`;
export function portal(area: string) {
  const n = [...area].reduce((a, c) => a + c.charCodeAt(0), 0), k = n % 2, u = { tint: { value: new THREE.Color() }, time: { value: 0 }, grain: { value: noise() }, seed: { value: (n % 17) * .37 }, held: { value: 0 } }, group = new THREE.Group();
  const stones = new THREE.Mesh(cast(k), rock(u, { key: 'gate-rock', color: '#4d4f55', helper: SEAL, cut: 'seal_()', burn: '*mix(.16, 1., held)', lit: '(.3*held*smoothstep(.25, .7, length(vUp.xz)))', glow: HOLLOW, dye: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3, .59, .11)))*vec3(.95, 1., 1.08), .75); diffuseColor.rgb += .16*smoothstep(.5, .8, g1.r*.6 + g0.r*.4)*ao; if (vShade < 0.) diffuseColor.rgb = vec3(.78, .68, .48)*(.12 + .95*vShade*vShade)*(.8 + .3*g1.r);' }));
  const light = new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 m = modelViewMatrix*vec4(position, 1.); vN = normalMatrix*normal; vV = -m.xyz; gl_Position = projectionMatrix*m; }',
    fragmentShader: `varying vec2 vUv; varying vec3 vN, vV; uniform float held; ${SHARED} void main(){ float face = abs(dot(normalize(vN), normalize(vV))), mist = texture2D(grain, vec2(vUv.x*2., vUv.y*.5 - time*.06)).r, a = pow(clamp(1. - vUv.y, 0., 1.), 2.2)*smoothstep(0., .12, vUv.y)*smoothstep(.05, .85, face)*(.55 + .7*mist); gl_FragColor = vec4(tint*a*.24*held, 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  const shafts = new THREE.Mesh(beam(k), light); stones.castShadow = stones.receiveShadow = true; for (const o of [stones, shafts]) { o.scale.setScalar(SIZE); o.rotation.y = ((n % 7) - 3) * .05; group.add(o); }
  /** k: 0 nobody holds the Gate and the seal lies cold, 1 it burns in its keeper's colour. */
  let up = -1; group.userData.raise = (to: number) => { up = to; u.held.value = to * to * (3 - 2 * to); shafts.visible = to > .01; }; group.userData.raised = () => up; group.userData.raise(0);
  group.userData.portal = light; group.userData.free = () => { light.dispose(); (stones.material as THREE.Material).dispose(); }; return group;
}
