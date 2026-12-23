// Desecrated land: a stain of rot and gold creeps out through the map, a black altar slab has broken up through it with a three-armed sign
// cut into its face, and two crooked stakes fly the King's rags. It all grows out of the ground when the Area falls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { noise } from './vfx';
import { hash, rock, stone } from './gate';

export const GOLD = '#ffb21a';
let slab: THREE.BufferGeometry | null = null, stakes: THREE.BufferGeometry | null = null;
/** Three pieces of one round slab, heaved apart, with rubble at the edge. */
function slabShape() {
  if (slab) return slab; const list: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) { const a0 = i * 2.094 + .35 + .2 * hash(i, 3), a1 = (i + 1) * 2.094 + .35 + .2 * hash((i + 1) % 3, 3), mid = (a0 + a1) / 2, tilt = .05 + .09 * hash(i, 5), out = .022;
    list.push(stone(12, 4, 14, .1, .022, 7 + i * 9.1, (x, y, z) => { const r = .015 + .53 * (x + 1) / 2 * (1 + .07 * Math.sin((mid + z) * 5 + i)), b = mid + z * (a1 - a0) * .485, px = Math.cos(b) * r + Math.cos(mid) * out, pz = Math.sin(b) * r + Math.sin(mid) * out; return new THREE.Vector3(px, .15 * (y + 1) / 2 + (y > 0 ? tilt * r * Math.cos(b - mid) : 0), pz); })); }
  for (let i = 0; i < 7; i++) { const a = i * .9 + hash(i) * .5, r = .6 + .16 * hash(i, 1), s = .035 + .05 * hash(i, 2); list.push(stone(5, 5, 5, .22, .04, 60 + i * 3, (x, y, z) => new THREE.Vector3(Math.cos(a) * r + x * s * 1.2, s * (y + .8), Math.sin(a) * r + z * s))); }
  slab = mergeGeometries(list)!; for (const g of list) g.dispose(); return slab;
}
const POSTS: [x: number, z: number, tall: number, lean: number, turn: number][] = [[-.5, -.3, 1.18, -.13, .25], [.47, -.38, .92, .17, -.3]];
function stakeShape() {
  if (stakes) return stakes; const list = POSTS.flatMap(([x, z, tall, lean], k) => [
    stone(3, 12, 3, .3, .012, 80 + k * 7, (u, v, w) => { const t = (v + 1) / 2, r = .028 * (1.15 - .7 * t); return new THREE.Vector3(x + u * r + lean * t + .02 * Math.sin(t * 7 + k), t * tall, z + w * r); }),
    stone(8, 3, 3, .3, .01, 95 + k * 7, (u, v, w) => new THREE.Vector3(x + lean * .86 + u * .2, tall * .86 + v * .016 + u * .025 * (k ? -1 : 1), z + w * .016))]);
  stakes = mergeGeometries(list)!; for (const g of list) g.dispose(); return stakes;
}
/** Distance to the sign: a triskele of hooked arms around an eye. p is in slab radii. */
const SIGN = `float seg_(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, d = b - a; return length(q - d*clamp(dot(q, d)/dot(d, d), 0., 1.)); }
  float mark_(vec2 p){ float d = abs(length(p) - .13); for (int i = 0; i < 3; i++) { float a = float(i)*2.0944 + .3; vec2 q = mat2(cos(a), -sin(a), sin(a), cos(a))*p; d = min(d, min(min(seg_(q, vec2(.0, .14), vec2(.05, .4)), seg_(q, vec2(.05, .4), vec2(.22, .62))), min(seg_(q, vec2(.22, .62), vec2(.47, .58)), seg_(q, vec2(.47, .58), vec2(.5, .4))))); d = min(d, max(0., length(q - vec2(-.2, .52)) - .035)); } return d; }`;

export function desecration(area: string) {
  const n = [...area].reduce((a, c) => a + c.charCodeAt(0), 0), g = new THREE.Group(), body = new THREE.Group(), u = { tint: { value: new THREE.Color(GOLD) }, time: { value: n % 20 }, grain: { value: noise() }, seed: { value: (n % 13) * .41 }, grow: { value: 1 } };
  const stoneMat = rock({ ...u, tint: { value: new THREE.Color('#ffb000').multiplyScalar(.6) } }, { key: 'altar', color: '#34302f', helper: SIGN, cut: 'vUp.y < .4 || length(vAt.xz) > .54 ? .6 : mark_(vAt.xz/.6)*2.3', glow: '' }), wood = new THREE.MeshStandardMaterial({ color: '#33271a', roughness: .9 });
  const altar = new THREE.Mesh(slabShape(), stoneMat), posts = new THREE.Mesh(stakeShape(), wood); for (const m of [altar, posts]) { m.castShadow = m.receiveShadow = true; body.add(m); }
  // rags: eaten away from below, always in a wind nobody else feels
  const cloth = new THREE.MeshStandardMaterial({ color: '#e0a526', roughness: .85, side: THREE.DoubleSide, emissive: '#6b4300', emissiveIntensity: .5 });
  cloth.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time; varying vec2 vRag;').replace('#include <begin_vertex>', `vRag = uv; vec3 transformed = position; float dn = 1. - uv.y, ph = time*2.3 + modelMatrix[3].x*3. + uv.x*2.; transformed.z += dn*(.1*sin(ph - dn*4.) + .05*sin(ph*1.9 + uv.x*5.) + .12*dn); transformed.x += dn*dn*.06*sin(ph*.7);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRag; uniform sampler2D grain; uniform float seed;').replace('#include <color_fragment>', `#include <color_fragment>
      float strip = texture2D(grain, vec2(vRag.x*.55 + seed, seed)).b, hole = texture2D(grain, vRag*vec2(.5, .8) + seed).r; if (vRag.y < strip*1.05 - .2 + .16*(hole - .5) || hole < .3) discard; float weave = texture2D(grain, vRag*vec2(3., 4.)).a; diffuseColor.rgb *= (.5 + .7*hole)*(.8 + .3*weave)*mix(.4, 1.05, smoothstep(0., .8, vRag.y));`); };
  cloth.customProgramCacheKey = () => 'rag'; const cloths: THREE.Mesh[] = [];
  for (const [x, z, tall, lean, turn] of POSTS) { const h = tall * .62, m = new THREE.Mesh(new THREE.PlaneGeometry(.34, h, 8, 12).translate(0, -h / 2, 0), cloth); m.position.set(x + lean * .86, tall * .86, z + .025); m.rotation.y = turn; m.castShadow = true; body.add(m); cloths.push(m); }
  // the stain: withered ground, then gold running through it like veins
  const stain = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, polygonOffset: true, polygonOffsetFactor: -1,
    vertexShader: 'varying vec2 v; void main(){ v = uv*2. - 1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; uniform float time, seed, grow; uniform vec3 tint; uniform sampler2D grain;
      void main(){ float r = length(v), n = texture2D(grain, v*.42 + seed).r, n2 = texture2D(grain, v*1.1 - seed).r; vec2 w = v + (vec2(n, texture2D(grain, v*.42 + seed + .5).r) - .5)*.34; float reach = grow*(.62 + .75*(n - .4)), in_ = smoothstep(reach, reach - .2, r); if (in_ < .004) discard;
        float ridge = texture2D(grain, w*.36 + seed*2.).r, fine = texture2D(grain, w*.95 - seed).r, px = length(vec2(length(dFdx(w)), length(dFdy(w)))) + 1e-5, g1 = length(vec2(dFdx(ridge), dFdy(ridge)))/px, g2 = length(vec2(dFdx(fine), dFdy(fine)))/px, thin = .013 + .02*(1. - r); // width of a vein measured across it, so none swells into a puddle
        float vein = smoothstep(thin, thin*.35, abs(ridge - .5)/max(g1, .5)) + .55*smoothstep(thin*.6, thin*.2, abs(fine - .5)/max(g2, 1.))*smoothstep(reach*.95, reach*.4, r);
        float beat = .55 + .45*sin(time*1.7 - r*9.), front = smoothstep(.06, 0., abs(r - reach + .08))*(1. - smoothstep(.85, 1., grow)); float rot = in_*(.62 + .36*n2);
        vec3 c = mix(vec3(.028, .02, .008), vec3(.1, .07, .015), n2)*rot; c += tint*vein*in_*(.28 + .75*beat*smoothstep(reach, .1, r)) + tint*front*.8*n2 + tint*.16*exp(-5.*r)*in_*(.7 + .5*beat); gl_FragColor = vec4(c, clamp(rot + vein*in_*.4, 0., .93));
        #include <colorspace_fragment>
      }` })); stain.rotation.x = -Math.PI / 2; stain.position.y = .004; stain.renderOrder = 1; stain.raycast = () => {}; g.add(stain, body); body.rotation.y = ((n % 9) - 4) * .06; g.scale.setScalar(.72);
  /** born: seconds since the Area fell. */
  g.userData.tick = (t: number, born: number) => { u.time.value = t + n % 20; const e = (a: number, b: number) => { const k = Math.min(1, Math.max(0, (born - a) / (b - a))); return 1 - (1 - k) ** 3; }; u.grow.value = Math.max(.001, e(0, 2.2)); const up = e(.35, .8), over = born < 1.4 ? .12 * Math.sin(Math.min(1, Math.max(0, (born - .5) / .6)) * Math.PI) : 0; altar.position.y = -.4 * (1 - up) + over; altar.visible = posts.visible = up > 0; posts.position.y = -1.4 * (1 - e(.6, 1.1)); cloths.forEach((m, i) => { m.scale.y = Math.max(.001, e(.95 + i * .15, 1.6 + i * .15)); m.visible = m.scale.y > .01; }); };
  g.userData.free = () => { for (const m of [stoneMat, wood, cloth, stain.material as THREE.Material]) m.dispose(); for (const m of cloths) m.geometry.dispose(); stain.geometry.dispose(); };
  g.userData.tick(0, 9); return g;
}
