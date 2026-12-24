// The Areas as they are painted: which one lies under a point of the map, and a light that fills them up to their borders.
// The outlines come from client/maps/areas-*.png, traced from the boards by tools/trace-areas.py.
import * as THREE from 'three';
import areas3 from './maps/areas-3p.png';
import areas4 from './maps/areas-4p.png';
import type { AreaId, MapId } from '../src/engine/map';

const WEST: AreaId[] = ['NorthAmerica', 'SouthAmerica', 'NorthPacific', 'SouthPacific', 'ArcticOcean', 'NorthAtlantic', 'SouthAtlantic', 'Antarctica', 'Australia', 'IndianOcean'];
/** The number of an Area in the picture is its place here, from 1. Same order as in tools/trace-areas.py. */
const NUMBER: Record<MapId, AreaId[]> = { '4p': [...WEST, 'Europe', 'Scandinavia', 'NorthAsia', 'SouthAsia', 'Arabia', 'WestAfrica', 'EastAfrica'], '3p': [...WEST, 'Europe', 'Asia', 'Africa'] };
const GW = 800, GH = 400;

/** Which Areas to light: those still open to choose, those already chosen, and the one under the pointer. */
export interface Lit { open: AreaId[]; chosen: AreaId[]; over: AreaId | null }

export class Regions {
  private ids: Uint8Array | null = null; private map: MapId | null = null; private key = ''; private want: Lit | null = null; private power = 0;
  private data = new Uint8Array(GW * GH * 4); private tex = new THREE.DataTexture(this.data, GW, GH, THREE.RGBAFormat);
  private u = { mask: { value: this.tex }, power: { value: 0 }, time: { value: 0 } };
  mesh: THREE.Mesh;
  constructor(w: number, h: number) {
    this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter; this.tex.flipY = false;
    const m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: 'varying vec2 at; void main(){ at = vec2(uv.x, 1. - uv.y); gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
      // red and green: the Areas to choose and those chosen, up to their borders; blue and alpha: the same, spread wide, so that the light gathers along the inside of a border
      fragmentShader: `uniform sampler2D mask; uniform float power, time; varying vec2 at;
        void main(){ vec4 m = texture2D(mask, clamp(at, 0., 1.)); float breath = .92 + .08*sin(time*1.6);
          vec2 edge = clamp((m.rg - m.ba)*2.1, 0., 1.), body = m.rg;
          vec3 c = vec3(1., .72, .22)*(body.r*.24 + edge.r*1.75) + vec3(.2, 1., .45)*(body.g*.26 + edge.g*1.6);
          float dark = .55*(1. - clamp(max(body.r, body.g)*1.6, 0., 1.)); // everywhere else steps back
          gl_FragColor = vec4(c*breath*power, dark*power);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); this.mesh.rotation.x = -Math.PI / 2; this.mesh.position.y = .008; this.mesh.visible = false; this.mesh.renderOrder = -1;
  }
  load(map: MapId) {
    if (this.map === map) return; this.map = map; this.ids = null; this.key = '';
    const get = (n: number) => { const img = new Image(); img.onerror = () => setTimeout(() => get(n + 1), Math.min(8000, 400 * 2 ** n)); img.onload = () => {
      if (this.map !== map) return; const c = document.createElement('canvas'); c.width = GW; c.height = GH; const x = c.getContext('2d', { willReadFrequently: true })!; x.drawImage(img, 0, 0); const d = x.getImageData(0, 0, GW, GH).data;
      this.ids = new Uint8Array(GW * GH); for (let i = 0; i < this.ids.length; i++) this.ids[i] = d[i * 4]; if (this.want) this.show(this.want);
    }; img.src = map === '3p' ? areas3 : areas4; };
    get(0);
  }
  /** The Area painted at a point of the 800 by 400 grid; undefined until the outlines have loaded. */
  at(x: number, y: number): AreaId | undefined {
    if (!this.ids || !this.map || x < 0 || y < 0 || x >= GW || y >= GH) return undefined;
    return NUMBER[this.map][this.ids[Math.floor(y) * GW + Math.floor(x)] - 1];
  }
  /** Light these Areas, or none. */
  show(lit: Lit | null) {
    this.want = lit; if (!lit || !this.ids || !this.map) return;
    const key = `${this.map}|${lit.open}|${lit.chosen}|${lit.over}`; if (key === this.key) return; this.key = key;
    const n = NUMBER[this.map], open = new Float32Array(n.length + 1), chosen = new Float32Array(n.length + 1), shine = (a: AreaId) => (a === lit.over ? 1 : .66);
    for (const a of lit.open) open[n.indexOf(a) + 1] = shine(a); for (const a of lit.chosen) chosen[n.indexOf(a) + 1] = shine(a);
    [open, chosen].forEach((v, k) => { const m = new Float32Array(GW * GH); for (let i = 0; i < m.length; i++) m[i] = v[this.ids![i]]; const soft = blur(blur(m, 1), 1), wide = blur(blur(soft, 7), 7); for (let i = 0; i < m.length; i++) { this.data[i * 4 + k] = soft[i] * 255; this.data[i * 4 + 2 + k] = wide[i] * 255; } });
    this.tex.needsUpdate = true;
  }
  tick(dt: number, t: number) {
    const to = this.want ? 1 : 0; this.power += THREE.MathUtils.clamp(to - this.power, -dt * 3, dt * 3); this.u.power.value = this.power * this.power * (3 - 2 * this.power); this.u.time.value = t; this.mesh.visible = this.power > .005 && !!this.ids;
  }
}
/** Box blur, r pixels each way. */
function blur(src: Float32Array, r: number) {
  const mid = new Float32Array(src.length), out = new Float32Array(src.length), n = 2 * r + 1, cx = (x: number) => (x < 0 ? 0 : x >= GW ? GW - 1 : x), cy = (y: number) => (y < 0 ? 0 : y >= GH ? GH - 1 : y);
  for (let y = 0; y < GH; y++) { const o = y * GW; let s = 0; for (let k = -r; k <= r; k++) s += src[o + cx(k)]; for (let x = 0; x < GW; x++) { mid[o + x] = s / n; s += src[o + cx(x + r + 1)] - src[o + cx(x - r)]; } }
  for (let x = 0; x < GW; x++) { let s = 0; for (let k = -r; k <= r; k++) s += mid[cy(k) * GW + x]; for (let y = 0; y < GH; y++) { out[y * GW + x] = s / n; s += mid[cy(y + r + 1) * GW + x] - mid[cy(y - r) * GW + x]; } }
  return out;
}
