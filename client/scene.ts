import { reduced } from './motion';
// 3D tabletop: board, Gates, miniatures. Purely a view of the engine state.
import { Strike, HUES, type Score } from './strikes';
import { Vfx } from './vfx';
import { Lens } from './post';
import { Governor, type Level } from './quality';
import { face } from './cards';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FACTIONS, UNIT_DEFS, type FactionId, type UnitType } from '../src/engine/data';
import { MAPS, type AreaId, type MapId } from '../src/engine/map';
import type { GameState } from '../src/engine/types';
import { withModel, writhe, preload, Creature } from './models';
import { withProps, prop, frame, relics } from './props';
import { portal } from './gate';
import { desecration, GOLD } from './desecration';
import { Candles, MOODS, type Mood } from './candles';
import { Light, motes, room } from './light';
import type { Air, Glow } from './post';
import board4 from '../reference/tts-assets/images/386_4_Player_Board_A.jpeg'; // dev art, private
import board3 from '../reference/tts-assets/images/385_3_Player_Board.jpeg';

/** The smaller pieces of the oceans that wrap around the board, on the 800 by 400 grid. */
const TWINS: Partial<Record<AreaId, [number, number]>> = { NorthPacific: [779, 97], IndianOcean: [28, 247] };
const BOARD_IMG: Record<MapId, string> = { '3p': board3, '4p': board4 };
/** The painted map. A download that fails is tried again, quickly at first and then every few seconds, so the table never stays blank. */
const pictures = new Map<MapId, THREE.Texture>();
export function mapPicture(id: MapId) {
  const had = pictures.get(id); if (had) return had; const t = new THREE.Texture(); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; pictures.set(id, t);
  const get = (n: number) => { const img = new Image(); img.onload = () => { t.image = img; t.needsUpdate = true; }; img.onerror = () => { console.warn(`The map did not load (try ${n + 1})`); setTimeout(() => get(n + 1), Math.min(8000, 400 * 2 ** n)); }; img.src = n ? `${BOARD_IMG[id]}${BOARD_IMG[id].includes('?') ? '&' : '?'}try=${n}` : BOARD_IMG[id]; };
  get(0); return t;
}
const W = 30, H = 30 * 1497 / 3000;
const FIG = 1; // standee scale
const DEEP = '#0c6b55', SINK = 1.9, SWELL = .85, LEAP = .95; // seconds: Cthulhu going under, the water rising before him, and his leap out of it
import {Regions,type Lit} from './regions';
import {zone,formation,height,areaAt,spread,type Stand} from './formation';
import { Summoning, RITES } from './summon';
import {isArea} from '../src/engine/map';
import { Apocalypse, END, SPARED } from './apocalypse';
const point=(x:number,y:number)=>new THREE.Vector3((x/800-.5)*W,0,(y/400-.5)*H);
// ------------------------------------------------------------ standee bases and board markers

const geo = {
  robe: new THREE.ConeGeometry(0.13, 0.32, 10), head: new THREE.SphereGeometry(0.07, 12, 10),
  blob: new THREE.IcosahedronGeometry(0.2, 1), body: new THREE.CapsuleGeometry(0.11, 0.22, 4, 10),
  tent: new THREE.ConeGeometry(0.035, 0.28, 6), wing: new THREE.ConeGeometry(0.12, 0.42, 3),
  base: new THREE.CylinderGeometry(0.16, 0.18, 0.04, 20), bigBase: new THREE.CylinderGeometry(0.42, 0.46, 0.06, 32),
  disk: new THREE.CylinderGeometry(0.16, 0.16, 0.04, 6), crown: new THREE.TorusGeometry(0.1, 0.025, 6, 12),
  torus: new THREE.TorusGeometry(0.55, 0.085, 12, 40), ring: new THREE.RingGeometry(0.75, 0.95, 48),
};

/** Four gold arcs around a selected Unit. */
const pickRing = (() => { const g = new THREE.BufferGeometry(), p: number[] = []; for (let k = 0; k < 4; k++) for (let i = 0; i < 12; i++) { const a = k * Math.PI / 2 + i * .1, b = a + .1, q = (r: number, x: number) => [Math.cos(x) * r, Math.sin(x) * r, 0]; p.push(...q(.84, a), ...q(1.06, a), ...q(1.06, b), ...q(.84, a), ...q(1.06, b), ...q(.84, b)); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); return g; })();
const mats = new Map<string, THREE.MeshStandardMaterial>();
function mat(color: string, emissive = 0, rough = 0.55): THREE.MeshStandardMaterial {
  const k = `${color}|${emissive}|${rough}`;
  if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.1, emissive: new THREE.Color(color), emissiveIntensity: emissive }));
  return mats.get(k)!;
}

function part(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0, s = 1, rx = 0, rz = 0) {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.set(rx, 0, rz);
  o.castShadow = true; o.receiveShadow = true; return o;
}

// Painted standees (art in client/public/units, cut out by tools/cutout.py).
const loader = new THREE.TextureLoader();
const texCache = new Map<string, THREE.Texture>();
function tex(name: string) {
  if (!texCache.has(name)) {
    const t = loader.load(`./units/${name}.webp`, (t) => { t.userData.ready = true; });
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; texCache.set(name, t);
  }
  return texCache.get(name)!;
}
const plane = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0);
const hitShape = new THREE.CylinderGeometry(.5, .5, 1, 8).translate(0, .5, 0);
const hitMaterial = new THREE.MeshBasicMaterial({ visible: false });
const UP = new THREE.Vector3(0, 1, 0);
const figureTint = { value: new THREE.Color('#ffffff') };

function sculpt(type: UnitType, f: FactionId, ghost = false): THREE.Group {
  const c = FACTIONS[f].color;
  const goo = UNIT_DEFS[type].kind === 'goo';
  const g = new THREE.Group();
  const baseScale = goo ? .8 + height[type] * .55 : Math.min(1.78,.52+height[type]*.4);
  const rim = part(new THREE.TorusGeometry(0.17, 0.018, 8, 32), mat(c, 0.8), 0, 0.02, 0, baseScale, Math.PI / 2); rim.scale.z *= .6; rim.castShadow = false; g.add(rim); // whose it is: a thin ring on the ground
  const name = face(f, type);
  const t = tex(name);
  const h = height[type];
  const m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide }); // painted art is shown unlit
  m.color = figureTint.value; // shared: the mood tints every standee
  const card = new THREE.Mesh(plane, m);
  card.castShadow = true;
  const fit = () => { const img = t.image as { width: number; height: number } | undefined; if (img?.width) card.scale.set(h * img.width / img.height, h, 1); };
  card.scale.set(h * 0.65, h, 1); fit(); if (!t.userData.ready) card.onBeforeRender=()=>{ if(t.image){fit();card.onBeforeRender=()=>{};} };
  g.add(card); g.userData.body = card;
  withModel(name, h, c, (model) => {
    g.remove(card); g.add(model.root); g.userData.model = model; g.userData.body = model.root;
    // pointer hits use a simple column, not thousands of skinned triangles
    const hit = new THREE.Mesh(hitShape, hitMaterial); hit.scale.set(h * .5, h, h * .5); g.add(hit);
  }, ghost);
  if (goo && !ghost) g.userData.glow = { color: c, high: h * .9 };
  return g;
}

function mist() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!;
  for (let i = 0; i < 70; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.save(); x.translate(Math.random() * 512, Math.random() * 256); x.scale(40 + Math.random() * 90, 18 + Math.random() * 40); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore(); }
  return c;
}
// ------------------------------------------------------------ scene

/** Windwalker's Ice Age token: shards of ice around a taller spire, on a sheet of frost. */
function iceAge() {
  const g = new THREE.Group(), ice = new THREE.MeshPhysicalMaterial({ color: '#4fb0d2', roughness: .16, transparent: true, opacity: .93, emissive: '#0d4a66', emissiveIntensity: .55, flatShading: true, clearcoat: 1, clearcoatRoughness: .1 });
  const frost = new THREE.Mesh(new THREE.CircleGeometry(1.25, 48), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 v; void main(){ v = uv*2. - 1.; gl_Position = projectionMatrix*modelViewMatrix*vec4(position, 1.); }',
    fragmentShader: `varying vec2 v; void main(){ float r = length(v), a = atan(v.y, v.x), e = 0.; for (int i = 1; i < 5; i++) { float f = float(i); e += abs(sin(a*(5. + f*4.) + r*(9. + f*5.) + f*2.))/f; } float k = smoothstep(1., .15, r + .13*e); gl_FragColor = vec4(.82, .95, 1., k*(.5 + .4*smoothstep(1.35, 1.9, e))); }` }));
  frost.rotation.x = -Math.PI / 2; frost.position.set(.5, .02, .42); g.add(frost);
  // each shard: a leaning prism with a chipped, off-centre point
  for (const [x, z, h, r, tx, tz] of [[0, 0, .92, .15, .06, -.08], [.19, .07, .6, .11, -.1, -.34], [-.2, .06, .5, .12, .14, .4], [.05, .22, .36, .09, .5, -.1], [-.1, -.17, .66, .1, -.24, .14], [.32, -.1, .32, .08, -.2, -.62], [-.35, -.06, .26, .08, -.1, .7], [.2, .27, .2, .07, .6, -.5], [-.22, .27, .22, .07, .7, .4]] as const) {
    const geo = new THREE.CylinderGeometry(r * .62, r, h, 6, 2), at = geo.attributes.position; geo.translate(0, h / 2, 0);
    for (let i = 0; i < at.count; i++) { const y = at.getY(i) / h, tip = y > .9 ? .08 : 1, chip = y > .9 ? r * .5 : 0, w = 1 + .3 * Math.sin(x * 40 + Math.round(Math.atan2(at.getZ(i), at.getX(i)) * 2) * 2.3); at.setXYZ(i, at.getX(i) * tip * w + chip, at.getY(i) + (y > .3 && y < .7 ? h * .22 : 0), at.getZ(i) * tip * w - chip * .4); }
    const flat = geo.toNonIndexed(); flat.computeVertexNormals(); const c = new THREE.Mesh(flat, ice); c.position.set(x, -.03, z); c.rotation.set(tx, 0, tz); c.castShadow = true; g.add(c);
  }
  return g;
}

interface Fig { obj: THREE.Group; target: THREE.Vector3; area: string; dying: boolean; linger?: number; born: number; kind: string; emerge?: THREE.Vector3; size: number; rite?: Summoning; death?: number; landed?: boolean; name: string; ash?: number; yaw?: number; flight?: { start: THREE.Vector3; elapsed:number }; hop?: number; hue?: string; /** Going under, or coming up: seconds, below zero while it waits its turn. */ dive?: number; rise?: number; wet?: number }
// Safe rect for the board (screen px at 1920x1080, scaled to the canvas): HUD bands live above and below it.
export const SAFE = { x0: 20 / 1920, x1: 1900 / 1920, y0: 128 / 1080, y1: 796 / 1080 };
const SIDE = { x0: 14 / 1920, x1: 1612 / 1920, y0: 180 / 1080, y1: 806 / 1080 }; // faction boards down the right edge
export type Facing = 'action' | 'camera';

export class BoardScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  board!: THREE.Mesh;
  mapId: MapId | null = null;
  figs = new Map<string, Fig>();
  gates = new Map<string, THREE.Group>();
  private ice?: THREE.Group;
  marks = new Map<string, THREE.Object3D>();
  rings = new Map<string, THREE.Mesh>();
  ray = new THREE.Raycaster();
  hovered: AreaId | null = null;
  clock = new THREE.Clock();

  private panKeys = new Set<string>();
  private panCamera(dt: number) {
    const keys = this.panKeys;
    if (!keys.size || this.cata) return;
    if (document.querySelector('dialog[open], body.title, body.paused, body.handoff, #aid.show, .decree, input:focus')) {
      keys.clear();
      return;
    }
    const x = Number(keys.has('d')) - Number(keys.has('a'));
    const z = Number(keys.has('w')) - Number(keys.has('s'));
    const delta = new THREE.Vector3(x, 0, -z).normalize()
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), this.controls.getAzimuthalAngle())
      .multiplyScalar(dt * this.controls.getDistance() * 0.55);
    this.tween = null;
    const target = this.controls.target;
    delta.x = THREE.MathUtils.clamp(target.x + delta.x, -W / 2, W / 2) - target.x;
    delta.z = THREE.MathUtils.clamp(target.z + delta.z, -H / 2, H / 2) - target.z;
    this.camera.position.add(delta);
    target.add(delta);
    if (this.hovered) { this.hovered = null; this.hoverUnit = null; this.onHover(null, 0, 0); }
  }

  constructor(private el: HTMLElement, private onClick: (a: AreaId) => void, private onHover: (a: AreaId | null, x: number, y: number) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(this.renderer.domElement);
    this.overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    el.appendChild(this.overlay);
    this.renderer.domElement.addEventListener('pointerleave',()=>{this.hoverUnit=null;this.hovered=null;this.onHover(null,0,0);});

    this.scene.background = new THREE.Color('#050607');
    this.scene.fog = new THREE.Fog('#07080b', 30, 70);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.camera.position.set(0, 21, 15);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, minDistance: 6, maxDistance: 34, minPolarAngle: 0.15, maxPolarAngle: 1.15, screenSpacePanning: false });
    this.controls.target.set(0, 0, 0);
    this.controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE }; // the left button only ever plays
    this.controls.addEventListener('start', () => { this.tween = null; });
    this.renderer.domElement.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); }); // no browser auto-scroll

    this.scene.add(this.sky);
    const key = this.key;
    key.position.set(-10, 20, 8); key.castShadow = true;
    key.shadow.mapSize.setScalar(this.quality.level.shadow);
    Object.assign(key.shadow.camera, { left: -18, right: 18, top: 12, bottom: -12, near: 1, far: 60 });
    this.scene.add(key);
    this.rim.position.set(12, 8, -12); this.scene.add(this.rim);

    // the ritual table: painted basalt under the board, dark stone beyond it
    const far = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: '#07090a', roughness: 0.95 }));
    far.rotation.x = -Math.PI / 2; far.position.y = -0.09; far.receiveShadow = true; this.scene.add(far);
    const tableTex = loader.load('./hud/ui/table.webp'); tableTex.colorSpace = THREE.SRGBColorSpace; tableTex.anisotropy = 8;
    const table = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.7, W * 1.7 * 1152 / 2048), new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.85 }));
    table.rotation.x = -Math.PI / 2; table.position.y = -0.07; table.receiveShadow = true; this.scene.add(table);
    this.scene.add(this.candles.group, this.dust); this.scene.environmentIntensity = .55;
    withProps(() => this.scene.add(frame(W, H), relics()));
    // drifting mist over the board
    const fogTex = new THREE.CanvasTexture(mist()); fogTex.wrapS = fogTex.wrapT = THREE.MirroredRepeatWrapping; // mirrored, or the edge of the picture slides over the map as a line fogTex.repeat.set(2, 1);
    this.mist = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: 0.06, depthWrite: false, color: '#9fd6c8' }));
    this.mist.rotation.x = -Math.PI / 2; this.mist.position.y = 0.35; this.scene.add(this.mist);

    const ro = new ResizeObserver(() => this.resize()); ro.observe(el);
    this.renderer.domElement.addEventListener('pointermove', (e) => this.pointer(e, false));
    let down = { x: 0, y: 0 };
    this.renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    this.renderer.domElement.addEventListener('pointerup', (e) => { if (e.button === 0 && Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) this.pointer(e, true); });
    window.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || !/^[wasd]$/i.test(e.key) ||
          (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]'))) return;
      this.panKeys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', e => this.panKeys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.panKeys.clear());
    this.scene.add(this.v.group); this.lens = new Lens(this.renderer, this.scene, this.camera); if (new URLSearchParams(location.search).has('plain')) this.lens.on = false;
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight('#fff', 0, 6, 2); this.scene.add(l); this.glows.push(l); }
    mapPicture('4p'); mapPicture('3p'); // ready before the first game
    this.renderer.shadowMap.autoUpdate = false; this.regrade(this.quality.level);
    this.renderer.setAnimationLoop((now) => { if (!this.asleep && this.quality.due(now)) this.tick(); });
  }

  /** The menu covers the table: nothing to draw. */
  asleep = false; readonly quality = new Governor((l) => this.regrade(l));
  // Great Old Ones light the ground around them. The lamps are always there and only move, because adding a light makes the card rebuild every shader.
  private glows: THREE.PointLight[] = []; private frame = 0; private seat = new THREE.Vector3();
  private regrade(l: Level) {
    this.lens.on = l.lens && !new URLSearchParams(location.search).has('plain'); this.lens.samples(l.samples); this.v.lean(l.bits, l.lamps); this.dust.visible = l.lens; this.scene.environment = l.mirror ? this.reflections?.texture ?? null : null;
    for (const g of this.glows) g.visible = l.lamps; Creature.loose = l.loose;
    if (this.key.shadow.mapSize.x !== l.shadow) { this.key.shadow.mapSize.setScalar(l.shadow); this.key.shadow.map?.dispose(); this.key.shadow.map = null; } this.resize();
  }
  candles = new Candles(); private light = new Light(); private dust = motes(420, W * 1.35, H * 1.5); private reflections: THREE.WebGLRenderTarget | null = null;
  private air: Air = { glows: [], focus: this.light.focus, smoke: 0, dusk: 0, shade: this.light.rim, time: 0, half: new THREE.Vector2(W / 2, H / 2), table: 1 };
  /** Gates and Great Old Ones, as lights on the ground. */
  private shine(t: number) {
    const out: Glow[] = this.air.glows; out.length = 0; const put = (x: number, z: number, reach: number, power: number, c: THREE.ColorRepresentation) => { power *= 1 - .75 * this.candles.blaze; if (power > .01) out.push({ at: new THREE.Vector4(x, z, reach, power), hue: new THREE.Color(c) }); };
    if (this.cata) return; let i = 0;
    for (const g of this.gates.values()) { const c = g.userData.color as THREE.ColorRepresentation | null, born = g.scale.x; put(g.position.x, g.position.z, 3.5 * born, (c ? 3.4 : 1.2) * (1 + .16 * Math.sin(t * .9 + i++ * 1.7)) * Math.min(1, born), c ?? '#b9c6d8'); }
    for (const f of this.figs.values()) if (f.kind === 'goo' && !f.dying) { const g = f.obj.userData.glow as { color: string } | undefined; if (g) put(f.obj.position.x, f.obj.position.z, 3.6, 1.9 * (1 + .2 * Math.sin(t * .6 + f.target.x)), g.color); }
  }
  private sky = new THREE.HemisphereLight('#8aa0c0', '#1a1208', 0.7);
  private key = new THREE.DirectionalLight('#ffe2b8', 2.2);
  private rim = new THREE.DirectionalLight('#57aeae', 0.8);
  /** Light the table: every mood sets the key, rim and sky light, the flames and the mist. */
  setMood(m: Mood) {
    const p = MOODS[m]; this.candles.mood = m;
    const was = this.reflections; this.reflections = room(this.renderer, m); this.scene.environment = this.quality.level.mirror ? this.reflections.texture : null; was?.dispose();
    (this.mist.material as THREE.MeshBasicMaterial).color.set(p.mist);
    figureTint.value.set(p.figures);
  }
  /** The flames turn to a faction's colour and the room darkens while its Great Old One rises. */
  flare(color: string, hold?: number) { this.candles.flare(color, hold); }
  mist!: THREE.Mesh;
  onUnit: ((id: string) => boolean) | null = null;
  hoverUnit: string | null = null;
  battleArea: string | null = null;
  battleSides: { attacker: FactionId; defender: FactionId } | null = null;
  /** 'action': face the march and the enemy. 'camera': always face the player. */
  facing: Facing = 'action';
  /** The nearest enemy in this Battle, as a direction. */
  private facingFoe(f: Fig, id: string) {
    const w = this.war!, foe = id.startsWith(w.attacker) ? w.defender : w.attacker; let best = Infinity, yaw: number | null = null;
    for (const [other, g] of this.figs) if (g.area === f.area && !g.dying && other.startsWith(foe)) { const dx = g.target.x - f.target.x, dz = g.target.z - f.target.z, d = dx * dx + dz * dz; if (d < best) { best = d; yaw = Math.atan2(dx, dz); } }
    return yaw;
  }
  /** Slow motion, for filming. */
  pace = 1;
  private overlay = document.createElement('canvas');
  private selected = new Set<string>(); private picks: THREE.Mesh[] = [];
  private routes: {from:AreaId; to:AreaId; preview:boolean; count:number}[] = [];
  private reduced = reduced;
  plan(s:GameState, picked:Set<string>, moves:{unit:string;to:AreaId}[], hover:AreaId|null) {
    this.selected = new Set(picked);
    this.routes = [];
    const add = (unit:string,to:AreaId,preview:boolean) => {
      const from = s.units[unit].loc as AreaId;
      const same = this.routes.find(r=>r.from===from && r.to===to && r.preview===preview);
      if (same) same.count++;
      else this.routes.push({from,to,preview,count:1});
    };
    const ghostList:{unit:string;to:AreaId;preview:boolean}[]=[];
    for (const m of moves) if (!hover || !picked.has(m.unit)) { add(m.unit,m.to,false); ghostList.push({unit:m.unit,to:m.to,preview:false}); }
    if (hover) for (const id of picked) if (s.units[id].loc!==hover) { add(id,hover,true); ghostList.push({unit:id,to:hover,preview:true}); }
    this.setGhosts(s, ghostList);
  }

  /** Translucent standees at each march destination: committed moves solid-ish, hover previews fainter. */
  private ghosts = new THREE.Group();
  private ghostKey = '';
  private setGhosts(s:GameState, list:{unit:string;to:AreaId;preview:boolean}[]) {
    const key = list.map(g=>g.unit+'>'+g.to+(g.preview?'?':'')).join(',');
    if (key===this.ghostKey) return;
    this.ghostKey = key;
    if (!this.ghosts.parent) this.scene.add(this.ghosts);
    for (const c of [...this.ghosts.children]) { this.ghosts.remove(c); c.traverse(o=>{ const m=(o as THREE.Mesh).material as THREE.Material|undefined; if (m && (m as any).userData?.ghost) m.dispose(); }); }
    const byArea = new Map<AreaId,typeof list>();
    for (const g of list) (byArea.get(g.to) ?? byArea.set(g.to,[]).get(g.to)!).push(g);
    for (const [area, gs] of byArea) {
      const centre = this.toWorld(area);
      gs.forEach((g,k)=>{
        const u = s.units[g.unit];
        const obj = sculpt(u.type, u.faction, true);
        const lights: THREE.Object3D[] = [];
        obj.traverse(o=>{
          if ((o as THREE.Light).isLight) { lights.push(o); return; }
          const mesh = o as THREE.Mesh; if (!mesh.isMesh) return;
          const m = (mesh.material as THREE.Material).clone() as THREE.MeshBasicMaterial;
          m.transparent = true; m.opacity = g.preview ? 0.6 : 0.8; m.depthWrite = false; m.alphaTest = 0.05;
          if ((m as any).color && !m.map) m.color.set('#ffda89');
          m.userData.ghost = true; mesh.material = m; mesh.castShadow = false;
        });
        lights.forEach(l=>l.parent?.remove(l));
        const glow = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color: FACTIONS[u.faction].color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
        glow.material.userData.ghost = true; glow.material.userData.ring = true;
        glow.rotation.x = -Math.PI / 2; glow.scale.setScalar(0.32); glow.position.y = 0.02; obj.add(glow);
        // a fan behind the route marker, so the marker never hides them
        const n = gs.length, spread = Math.min(0.42, 0.9 / Math.max(1, n - 1)), x0 = -spread * (n - 1) / 2;
        obj.position.copy(centre).add(new THREE.Vector3(x0 + spread * k, 0, -0.55 - (k % 2) * 0.12));
        obj.userData.ghost = { preview: g.preview, phase: k*0.7 };
        this.ghosts.add(obj);
      });
    }
  }

  private paintRoutes() {
    const canvas = this.overlay;
    if (!this.routes.length && !this.wraps.length) { canvas.hidden=true; return; }
    canvas.hidden=false;
    const w=this.el.clientWidth, h=this.el.clientHeight, scale=this.renderer.getPixelRatio();
    if (canvas.width!==Math.round(w*scale) || canvas.height!==Math.round(h*scale)) {
      canvas.width=Math.round(w*scale); canvas.height=Math.round(h*scale);
    }
    const ctx=canvas.getContext('2d')!;
    ctx.setTransform(scale,0,0,scale,0,0); ctx.clearRect(0,0,w,h);
    const screen=(v:THREE.Vector3)=>{ const p=v.project(this.camera); return new THREE.Vector2((1+p.x)*w/2,(1-p.y)*h/2); };
    // both pieces of a wrapping ocean point off the board at each other
    for (const a of this.wraps) for (const [x,y] of [zone(this.mapId!,a),TWINS[a]!]) {
      const p=screen(point(x<400?Math.min(x,24):Math.max(x,776),y)), q=screen(point(x<400?-34:834,y)), n=q.clone().sub(p).normalize(), side=new THREE.Vector2(-n.y,n.x);
      ctx.save(); ctx.lineCap='round'; ctx.setLineDash([3,11]); ctx.lineDashOffset=-performance.now()/45;
      for (const [c,wide] of [['#071618',8],['#bdf3e0',4]] as [string,number][]) { ctx.strokeStyle=c; ctx.lineWidth=wide; ctx.beginPath(); ctx.moveTo(p.x,p.y); ctx.lineTo(q.x,q.y); ctx.stroke(); }
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(q.x+n.x*15,q.y+n.y*15); ctx.lineTo(q.x+side.x*10,q.y+side.y*10); ctx.lineTo(q.x-side.x*10,q.y-side.y*10); ctx.closePath(); ctx.strokeStyle='#071618'; ctx.lineWidth=4; ctx.stroke(); ctx.fillStyle='#bdf3e0'; ctx.fill(); ctx.restore();
    }
    // a march over the edge of the board leaves on one side and comes in on the other
    const legs=this.routes.flatMap((r)=>{
      const mainA=zone(this.mapId!,r.from), mainB=zone(this.mapId!,r.to), P=(z:number[])=>({x:z[0],y:z[1]}), far=(p:{x:number;y:number},q:{x:number;y:number})=>Math.hypot(p.x-q.x,p.y-q.y);
      const starts=[{p:P(mainA),twin:false},...(TWINS[r.from]?[{p:P(TWINS[r.from]!),twin:true}]:[])], ends=[{p:P(mainB),twin:false},...(TWINS[r.to]?[{p:P(TWINS[r.to]!),twin:true}]:[])];
      let best={a:starts[0],b:ends[0]}, len=Infinity; for(const a of starts) for(const b of ends){ const d=far(a.p,b.p)+(a.twin?60:0)+(b.twin?30:0); if(d<len){len=d;best={a,b}} }
      const at=(p:{x:number;y:number})=>screen(point(p.x,p.y)), edge=(p:{x:number;y:number})=>at({x:p.x<400?-26:826,y:p.y}), out:{a:THREE.Vector2;b:THREE.Vector2;preview:boolean;count:number}[]=[];
      if(best.a.twin) out.push({a:at(P(mainA)),b:edge(P(mainA)),preview:r.preview,count:1});
      out.push({a:at(best.a.p),b:at(best.b.p),preview:r.preview,count:r.count});
      if(best.b.twin) out.push({a:edge(P(mainB)),b:at(P(mainB)),preview:r.preview,count:1});
      return out;
    });
    for (const r of legs) {
      const a=r.a, b=r.b, d=a.distanceTo(b);
      if(d<3) continue;
      const angle=Math.atan2(b.y-a.y,b.x-a.x);
      if(r.preview) {
        ctx.save(); ctx.translate(b.x,b.y); ctx.globalAlpha=.82;
        ctx.fillStyle='#102126';ctx.strokeStyle='#ffda89';ctx.lineWidth=2;
        ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.fill();ctx.stroke();
        ctx.fillStyle='#ffda89';
        ctx.beginPath();ctx.moveTo(0,-11);ctx.lineTo(8,8);ctx.lineTo(-8,8);ctx.closePath();ctx.fill();
        ctx.fillStyle='#102126';ctx.beginPath();ctx.arc(0,0,3,0,Math.PI*2);ctx.fill();ctx.restore();
      }
      ctx.save(); ctx.translate(a.x,a.y); ctx.rotate(angle);
      const pad=Math.min(29,d*.21), bend=Math.min(64,d*.27);
      ctx.beginPath(); ctx.moveTo(pad,0); ctx.quadraticCurveTo(d/2,-bend,d-pad,0);
      ctx.strokeStyle='#071618'; ctx.lineWidth=7; ctx.stroke();
      if(r.preview) ctx.setLineDash([8,6]);
      ctx.strokeStyle='#ffda89'; ctx.lineWidth=3; ctx.stroke(); ctx.setLineDash([]);
      ctx.translate(d-pad,0); ctx.rotate(Math.atan2(bend,d/2-pad));
      ctx.beginPath(); ctx.moveTo(5,0); ctx.lineTo(-12,-8); ctx.lineTo(-9,0); ctx.lineTo(-12,8); ctx.closePath();
      ctx.strokeStyle='#071618'; ctx.stroke(); ctx.fillStyle='#ffda89'; ctx.fill(); ctx.restore();
      if(r.count>1){
        const x=(a.x+b.x+Math.sin(angle)*bend)/2,y=(a.y+b.y-Math.cos(angle)*bend)/2;
        ctx.fillStyle='#071618'; ctx.fillRect(x-15,y-10,30,20);
        ctx.font='bold 14px serif'; ctx.textAlign='center'; ctx.fillStyle='#ffda89'; ctx.fillText('×'+r.count,x,y+5);
      }
    }
  }
  private toWorld(a:AreaId){const [x,y]=zone(this.mapId!,a);return point(x,y)}
  framed = false;
  resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt(this.quality.level.pixels * 1e6 / Math.max(1, w * h)))); this.renderer.setSize(w, h); this.lens?.size(w, h); this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, this.offsetX, this.offsetY, w, h); this.camera.updateProjectionMatrix();
    if (this.framed || !w) return;
    this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
    // fit the tilted board into the safe rect between the HUD bands, then shift the view so it is centred there
    this.framed = true;
    const dir = new THREE.Vector3(0, 0.86, 0.52).normalize(), target = new THREE.Vector3(0, 0, 0);
    const SAFE_ = this.side ? SIDE : SAFE, corners = [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const box = (d: number) => {
      this.camera.position.copy(target).addScaledVector(dir, d); this.camera.lookAt(target); this.camera.updateMatrixWorld();
      const ps = corners.map((c) => c.clone().project(this.camera));
      const xs = ps.map((p) => (p.x + 1) / 2 * w), ys = ps.map((p) => (1 - p.y) / 2 * h);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    const sw = (SAFE_.x1 - SAFE_.x0) * w, sh = (SAFE_.y1 - SAFE_.y0) * h;
    let lo = 4, hi = 120;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, b = box(m); if (b.x1 - b.x0 <= sw && b.y1 - b.y0 <= sh) hi = m; else lo = m; }
    const b = box(hi);
    this.offsetY = (b.y0 + b.y1) / 2 - (SAFE_.y0 + SAFE_.y1) / 2 * h; this.offsetX = (b.x0 + b.x1) / 2 - (SAFE_.x0 + SAFE_.x1) / 2 * w;
    this.camera.setViewOffset(w, h, this.offsetX, this.offsetY, w, h); this.camera.updateProjectionMatrix();
    this.controls.target.copy(target); this.home = { pos: this.camera.position.clone(), target: target.clone() };
    this.controls.maxDistance = hi * 1.3;
  }
  private offsetY = 0; private offsetX = 0; private side = false;
  /** Leave room for faction boards along the right edge, or not. */
  setSide(on: boolean) { if (this.side === on) return; this.side = on; this.framed = false; this.resize(); }
  home: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  setMap(id: MapId) {
    if (this.mapId === id) return;
    this.mapId = id;
    for (const mark of this.marks.values()) { this.scene.remove(mark); mark.userData.free(); }
    this.marks.clear();
    if (this.board) this.scene.remove(this.board);
    const tex = mapPicture(id);
    this.board = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, H), [
      mat('#2b1d12'), mat('#2b1d12'), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }), mat('#2b1d12'), mat('#2b1d12'), mat('#2b1d12'),
    ]);
    this.board.position.y = -0.06; this.board.receiveShadow = true;
    this.scene.add(this.board); this.scene.add(this.regions.mesh); this.regions.load(id);
    for (const r of this.rings.values()) { this.scene.remove(r); if (r.userData.far) this.scene.remove(r.userData.far); }
    this.rings.clear();
    for (const a of MAPS[id].areas) {
      const r = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.copy(this.toWorld(a)).setY(0.02);
      this.scene.add(r); this.rings.set(a, r);
      if (TWINS[a]) { const far = r.clone(); far.position.copy(point(...TWINS[a]!)).setY(.02); far.scale.setScalar(.62); r.userData.far = far; this.scene.add(far); } // shares the material, so both light up together
    }
  }

  readonly v = new Vfx(); private lens!: Lens; private strikes: Strike[] = []; private freeze = 0; private thawed = 0;
  private kinds = new Map<string, UnitType>(); private graves = 0;
  private war: { area: string; attacker: FactionId; defender: FactionId } | null = null;
  /** Both armies strike while the dice fall: weakest first, the gods last. Returns how long until the last blow has landed, in milliseconds. */
  clash(area: string, sides: FactionId[], who?: FactionId) {
    const all = [...this.figs].filter(([id, f]) => f.area === area && !f.dying && sides.some((x) => id.startsWith(x))).map(([id, f]) => ({ id, f, side: sides.find((x) => id.startsWith(x))!, type: this.kinds.get(id)! }));
    all.sort((a, b) => height[a.type] - height[b.type]); const gap = Math.min(260, 1300 / Math.max(1, all.length)), loud = Math.min(1, 1.5 / Math.sqrt(all.length));
    const acting = who ? all.filter((x) => x.side === who) : all;
    acting.forEach((me, i) => { const foes = all.filter((x) => x.side !== me.side), foe = foes[i % Math.max(1, foes.length)]; this.perform(me.f, me.type, me.side, foe?.f, 120 + gap * i, loud); });
    return Math.max(0, ...acting.map((me, i) => 120 + gap * i + 1000 * ((me.f.obj.userData.model as Creature | undefined)?.hits.at(-1) ?? 0) + 650));
  }
  /** One creature's attack with everything it does to the air, the ground and whoever is in front of it. */
  private perform(f: Fig, type: UnitType, side: FactionId, foe?: Fig, delay = 0, loud = 1) {
    const model = f.obj.userData.model as Creature | undefined; if (!model) return;
    model.attack(delay, () => {
      if (this.reduced.matches || f.dying) return; const tall = height[type] * f.size, o = f.obj, there = () => foe && !foe.dying ? foe.obj.position.clone().setY(0) : null;
      const at: Score['at'] = (x, y = 0, z = 0) => new THREE.Vector3(z, 0, x).multiplyScalar(tall).applyAxisAngle(new THREE.Vector3(0, 1, 0), o.rotation.y).add(o.position).setY(y * tall);
      const where = () => { const p = there(), me = o.position.clone().setY(0); if (!p) return at(.62); const d = p.clone().sub(me), len = d.length(), most = tall * 1.5 + 2.4; return len > most ? me.addScaledVector(d, most / len) : p; };
      const score: Score = { v: this.v, tall: tall < 2 ? tall * .5 + 1 : tall, model, body: o, hits: model.hits, loud, at, foe: where, dir: () => where().sub(o.position).setY(0).normalize(), bone: (n, reach) => model.bone(n, reach),
        land: (w) => { this.hitStop(w * Math.min(1, tall / 2)); if (!foe || foe.dying) return; const d = foe.obj.position.clone().sub(o.position).setY(0).normalize(); (foe.obj.userData.model as Creature | undefined)?.struck(w); foe.obj.position.addScaledVector(d, .1 + .22 * w); } };
      this.strikes.push(new Strike(face(side, type), score));
    });
  }
  /** Powers that strike the map itself. */
  omen(kind: 'ice' | 'curse' | 'beyond', a: AreaId, from?: AreaId) {
    if (this.reduced.matches || !this.mapId) return; const p = this.toWorld(a), up = p.clone().setY(1.6), v = this.v;
    if (kind === 'ice') { const c = HUES.WW.c; v.funnel(p, { r: 1.5, tall: 3.4, color: '#9fd4e8', dark: '#466c7c', life: 2.2, spin: 1.8 }); v.ground('frost', p, 2.6, c, 4); v.after(.45, () => { v.spikes('ice', p, { n: 18, r: 1.5, tall: 1.5, color: '#8fd4ec', glow: '#2a8ab0', life: 1.6, lean: .9 }); v.dust(p, 1.7, '#d6e8ef', 11); v.ripple(up, 4, 1.4, .6); v.sparks(p, { n: 120, color: c, speed: 7, up: 1, life: 1 }); v.light(up, c, 80, .9); v.quake(.7); }); }
    if (kind === 'curse') { const c = HUES.OW.c, sky = p.clone().setY(3.4); v.orb('void', { r: 1.2, color: c, life: 1.5, follow: () => sky }); v.gather(sky, c, 3, .8, 150, 6); v.ripple(sky, 3, -1.2, .7); for (let i = 0; i < 9; i++) v.after(.6 + i * .08, () => { const q = p.clone().add(new THREE.Vector3((Math.random() - .5) * 2.6, .05, (Math.random() - .5) * 1.8)); v.bolt(sky, q, '#b86cff', { width: .035, life: .26 }); v.ground('crack', q, .6, c, 1.8); v.sparks(q, { n: 24, color: c, speed: 5, up: .8, life: .5 }); v.debris(q, { n: 5, kind: 'rock', color: '#3a3040', speed: 2, up: 4, size: .1 }); v.quake(.45); v.light(q.setY(.6), c, 50, .3); }); }
    if (kind === 'beyond') { const c = HUES.OW.c; for (const [q, late] of [[from ? this.toWorld(from) : null, 0], [p, .5]] as const) if (q) v.after(late, () => { v.ground('void', q, 1.7, c, 2.2); v.gather(q.clone().setY(.3), c, 2, .7, 110, 6); v.ripple(q.clone().setY(.4), 2.8, late ? 1.5 : -1.2, .6); v.smoke('ink', q.clone().setY(1), { size: 3, life: 1.6, color: HUES.OW.dark, alpha: .7, heat: c, power: 1.8, rise: .3 }); v.light(q.clone().setY(1), c, 60, .8); }); }
  }
  /** A Ritual of Annihilation: a circle burns over the whole map and every Gate that scores tears open in turn. `at` gives the seconds of each. */
  annihilate(f: FactionId, gates: (AreaId | null)[], at: number[], life: number) {
    if (this.reduced.matches || !this.mapId) return; const v = this.v, h = HUES[f], mid = new THREE.Vector3(0, 0, 0);
    this.flare(FACTIONS[f].color, life - .8); v.ground('sigil', mid, 7.2, h.c, life + .6, 4); v.gather(mid.clone().setY(.3), h.c, 8, .9, 220, 3);
    gates.forEach((a, i) => { if (!a) return; const p = this.toWorld(a); v.after(Math.max(0, at[i] - .4), () => v.gather(p.clone().setY(.3), h.c, 1.9, .4, 60, 5));
      v.after(at[i], () => { const big = 1 + .12 * i; v.beam(p, 1.15 * big, 7.5, h.c, 1.7); v.ground('crack', p, 1.9 * big, h.c, 3); v.debris(p, { n: 16, kind: 'rock', color: '#4a443e', speed: 3, up: 5.5, size: .11 }); v.sparks(p, { n: 110, color: h.c, speed: 7.5, up: 2, life: 1, size: .045 }); v.dust(p, 1.3, h.smoke, 8, h.c); v.ripple(p.clone().setY(.4), 3.2 * big, 1.1, .5); v.light(p.clone().setY(1.2), h.c, 90, .8, 11); v.quake(Math.min(.75, .4 + .06 * i)); }); });
  }
  /** Cut a Ritual's effects that have not begun. */
  calmDown() { this.v.forget(); }
  /** An Elder Sign is torn out of a spot on the map. */
  glint(p: THREE.Vector3) { if (this.reduced.matches) return; this.v.gather(p, '#ffc94a', 1.8, .5, 70, 5); this.v.after(.42, () => { this.v.rays(p, 2.4, '#ffc94a', .8, 9); this.v.sparks(p, { n: 70, color: '#ffc04a', speed: 4.5, up: 1, life: .9 }); this.v.light(p, '#ffd070', 45, .7); }); }
  /** Where a faction's Great Old Ones stand, in the world. */
  gods(f: FactionId) { return [...this.figs].filter(([id, x]) => !x.dying && x.kind === 'goo' && id.startsWith(f)).map(([id, x]) => x.target.clone().setY(height[this.kinds.get(id)!] * .7)); }
  /** Just above these Units' heads, on screen. */
  heads(ids: string[]) { return ids.flatMap((id) => { const f = this.figs.get(id); return f && !f.dying ? [this.toScreen(f.target.clone().setY(height[this.kinds.get(id)!] * f.size + .1))] : []; }); }
  /** A Gate pays its keeper: it swells, a column of light climbs out of it, and the ground answers. Harder with every Gate counted. */
  bless(a: AreaId, color: string, k: number, how: 'power' | 'doom' | 'faint') {
    if (this.reduced.matches || !this.mapId) return; const p = this.toWorld(a), g = this.gates.get(a), v = this.v, big = Math.min(1.5, 1 + .1 * k); const doom = how === 'doom'; if (g) g.userData.pay = 0;
    if (how === 'faint') { v.ground('sigil', p, 1.2, color, .8); v.sparks(p, { n: 22, color, speed: 3, up: 1.4, life: .6 }); return; } // everyone is paid by these, so they must not pile up
    v.beam(p, .8 * big, doom ? 5.5 : 4, color, .95); v.ground('sigil', p, 1.5 * big, color, 1.3); v.ripple(p.clone().setY(.3), 2.1 * big, doom ? 1 : .7, .4); v.sparks(p, { n: 55, color, speed: 4.5, up: 1.8, life: .75 }); v.light(p.clone().setY(.9), color, 60, .6, 8);
    if (doom) { v.debris(p, { n: 7, kind: 'rock', color: '#4a443e', speed: 2.2, up: 4, size: .09 }); v.quake(Math.min(.55, .28 + .05 * k)); }
  }
  /** Units hop and catch the light, one after another. */
  cheer(ids: string[], color: string, step: number) { if (!this.reduced.matches) ids.forEach((id, i) => { const f = this.figs.get(id); if (f && !f.dying) { f.hop = -i * step; f.hue = color; } }); }
  toScreen(p: THREE.Vector3) { const q = p.clone().project(this.camera), r = this.renderer.domElement.getBoundingClientRect(); return { x: (q.x + 1) / 2 * r.width + r.left, y: (1 - q.y) / 2 * r.height + r.top }; }

  // ------------------------------------------------------------ the end of the world
  private cata: Apocalypse | null = null; private doomed: { id: string; at: number }[] = []; private torn: { p: THREE.Vector3; at: number }[] = []; private beats: { at: number; f: () => void }[] = [];
  private colossus: { model: Creature; tall: number } | null = null; private before = { pos: new THREE.Vector3(), target: new THREE.Vector3(), min: 0, max: 0, polar: 0 }; private endHue = '#fff'; private aside = 0;
  onEnd: ((beat: 'strike' | 'burst' | 'rise' | 'roar' | 'spared' | 'done') => void) | null = null;
  get ending() { return !!this.cata; }
  /** The map breaks and the winners' colour comes up through it. No winners: it starts to, and stops. `at once` shows only how it ends. */
  ruin(s: GameState, winners: FactionId[], atOnce = false) {
    if (this.cata || !this.board) return; const win = winners[0] as FactionId | undefined, mine = (id: string) => winners.some((f) => id.startsWith(f)), hues = winners.length ? winners.map((f) => HUES[f].c) : ['#b9c6dc']; this.endHue = hues[0];
    this.v.forget(); this.selected.clear(); this.routes = []; this.wraps = []; for (const r of this.rings.values()) (r.material as THREE.MeshBasicMaterial).opacity = 0; this.saved = null; this.tween = null;
    // it begins under the winner's god, or else its best Gate
    const alive = Object.values(s.units).filter((u) => u.faction === win && isArea(u.loc)), god = alive.filter((u) => UNIT_DEFS[u.type].kind === 'goo').sort((a, b) => height[b.type] - height[a.type])[0], gate = s.gates.find((g) => g.controller && s.units[g.controller].faction === win);
    const where = god?.loc ?? gate?.area ?? alive[0]?.loc, at = where && isArea(where) ? this.toWorld(where) : new THREE.Vector3(); at.x = THREE.MathUtils.clamp(at.x, -11, 11); at.z = THREE.MathUtils.clamp(at.z, -5, 5);
    const safe = [...[...this.figs].filter(([id]) => !win || mine(id)).map(([, f]) => [f.target.x, f.target.z] as [number, number]), ...[...this.gates.values()].map((g) => [g.position.x, g.position.z] as [number, number])];
    const c = this.cata = new Apocalypse(((this.board.material as THREE.Material[])[2] as THREE.MeshStandardMaterial).map!, W, H, [at.x, at.z], hues, safe, !win); this.scene.add(c.group); this.board.visible = false;
    const k = this.controls; this.before = { pos: this.camera.position.clone(), target: k.target.clone(), min: k.minDistance, max: k.maxDistance, polar: k.maxPolarAngle }; Object.assign(k, { enabled: false, minDistance: 0, maxDistance: 300, maxPolarAngle: Math.PI });
    this.flare(win ? HUES[win].c : '#dfe6f2', win ? 1e6 : SPARED.turn);
    this.doomed = win ? [...this.figs].filter(([id, f]) => !mine(id) && !f.dying).map(([id, f]) => ({ id, at: c.reach(f.target.x, f.target.z) + .15 })) : [];
    this.torn = win ? [...this.gates.values()].map((g) => ({ p: g.position.clone().setY(0), at: c.reach(g.position.x, g.position.z) })) : [];
    if (win) for (const g of this.gates.values()) g.userData.color = null;
    const v = this.v, hue = this.endHue, up = at.clone().setY(1.2), behind = new THREE.Vector3(0, 0, -11.6), say = (b: Parameters<NonNullable<BoardScene['onEnd']>>[0]) => () => this.onEnd?.(b);
    this.beats = [
      { at: .25, f: () => { v.gather(up, hue, 5, 1.1, 260, 7); v.ripple(up, 5, -1, 1.1); } },
      { at: END.strike, f: () => { for (let i = 0; i < 3; i++) v.bolt(at.clone().add(new THREE.Vector3(i * 1.5 - 1.5, 12, -2)), at, hue, { width: .06, life: .4 }); v.beam(at, 1.8, 13, hue, 2.4); v.debris(at, { n: 40, kind: 'rock', color: '#4a443e', speed: 6, up: 8, size: .16 }); v.sparks(at, { n: 260, color: hue, speed: 12, up: 1.4, life: 1.1, size: .05 }); v.dust(at, 2.4, HUES[win ?? 'WW'].smoke, 12, hue); v.ripple(up, 9, 1.8, .8); v.light(up, hue, 160, 1, 16); v.quake(.9); v.impact = 1; say('strike')(); } },
    ];
    if (!win) this.beats.push({ at: SPARED.turn, f: () => { v.ripple(up, 9, -1.2, .9); say('spared')(); } }, { at: SPARED.done, f: () => { this.heal(); say('done')(); } });
    else {
      this.beats.push({ at: END.burst, f: () => { v.quake(1); v.impact = 1; v.ripple(new THREE.Vector3(0, .5, 0), 16, 2, 1); for (let i = 0; i < 14; i++) { const p = new THREE.Vector3((Math.random() - .5) * W * .9, 0, (Math.random() - .5) * H * .85); v.after(i * .05, () => { v.beam(p, .8 + Math.random() * .6, 6 + Math.random() * 6, hue, 1.8); v.debris(p, { n: 10, kind: 'rock', color: '#3e3833', speed: 3, up: 7, size: .16 }); v.sparks(p, { n: 50, color: hue, speed: 8, up: 2, life: 1.2, size: .05 }); v.dust(p, 1.5, HUES[win].smoke, 5, hue); }); } say('burst')(); } },
        { at: END.rise, f: () => { v.ground('crack', behind.clone().setZ(-11.5), 9, hue, 9); v.dust(behind, 4, HUES[win].smoke, 14, hue); v.quake(.6); say('rise')(); } },
        ...[.6, 1.2, 1.8, 2.3].map((d) => ({ at: END.rise + d, f: () => { v.quake(.45); v.dust(behind.clone().add(new THREE.Vector3((Math.random() - .5) * 6, 0, 1)), 3, HUES[win].smoke, 8, hue); } })),
        { at: END.roar - .35, f: () => this.colossus?.model.attack() },
        { at: END.roar, f: () => { const head = new THREE.Vector3(0, 6.5, -11); v.ripple(head, 18, 2.2, 1.1); v.after(.25, () => v.ripple(head, 24, 1.4, 1.3)); v.quake(1); v.impact = 1; v.sparks(head.clone().setY(3), { n: 420, color: hue, speed: 17, up: .8, life: 1.7, size: .07 }); for (const x of [-7.5, 7.5]) v.beam(new THREE.Vector3(x, 0, -12), 2.2, 22, hue, 3); say('roar')(); } },
        { at: END.done, f: say('done') });
      const type = god?.type ?? ({ GC: 'Cthulhu', CC: 'Nyarlathotep', BG: 'ShubNiggurath', YS: 'Hastur', OW: 'YogSothoth', SL: 'Tsathoggua', WW: 'Ithaqua' } as Record<FactionId, UnitType>)[win];
      withModel(face(win, type), 15, hue, (model) => { if (this.cata !== c) return model.dispose(); this.colossus = { model, tall: 15 }; model.root.position.set(0, -19, -12.6); model.root.traverse((o) => { o.castShadow = o.receiveShadow = false; }); this.scene.add(model.root); });
    }
    if (atOnce || this.reduced.matches) this.skipEnd();
  }
  /** Straight to the last picture. */
  skipEnd() {
    const c = this.cata; if (!c || c.t >= (c.spared ? SPARED.done : END.done)) return; const last = this.beats.at(-1)!; this.v.forget(); this.beats = []; this.torn = [];
    for (const d of this.doomed) this.kill(d.id, false); this.doomed = []; c.tick((c.spared ? SPARED.done : END.done) - c.t); last.f();
  }
  private kill(id: string, show: boolean) {
    const f = this.figs.get(id); if (!f || f.dying) return; f.dying = true; f.death = 0; f.linger = show ? Math.min(1.1, (f.obj.userData.model as Creature | undefined)?.die() ?? 0) : 0;
    if (show) { const p = f.obj.position.clone().setY(.4); this.v.sparks(p, { n: f.kind === 'goo' ? 90 : 22, color: this.endHue, speed: 5, up: 1.6, life: .8 }); }
  }
  /** Put the world back together, for the next game or an undone move. */
  private heal() {
    const c = this.cata; if (!c) return; c.dispose(); this.cata = null; this.beats = []; this.doomed = []; this.torn = []; this.v.forget(); this.board.visible = true; this.candles.rest(); this.glows[3].intensity = 0; this.aside = 0;
    if (this.colossus) { this.scene.remove(this.colossus.model.root); this.colossus.model.dispose(); this.colossus = null; }
    for (const f of this.figs.values()) f.target.y = 0; for (const g of this.gates.values()) g.position.y = 0; for (const m of this.marks.values()) m.position.y = .02;
    const k = this.controls; Object.assign(k, { enabled: true, minDistance: this.before.min, maxDistance: this.before.max, maxPolarAngle: this.before.polar });
    this.camera.setViewOffset(this.el.clientWidth, this.el.clientHeight, this.offsetX, this.offsetY, this.el.clientWidth, this.el.clientHeight); this.camera.updateProjectionMatrix(); if (this.home) this.go(this.home.target.clone(), this.home.pos.clone(), 1.1);
  }
  private endTick(dt: number, clock: number, calm: boolean) {
    const c = this.cata!; c.tick(calm ? 0 : dt); const t = c.t, v = this.v, ease = (a: number, b: number) => THREE.MathUtils.smootherstep(t, a, b);
    while (this.beats.length && this.beats[0].at <= t) { this.beats.shift()!.f(); if (this.cata !== c) return; }
    for (const d of this.doomed) if (d.at <= t) this.kill(d.id, true); this.doomed = this.doomed.filter((d) => d.at > t);
    for (const g of this.torn) if (g.at <= t) { v.beam(g.p, 1.1, 8, this.endHue, 1.8); v.sparks(g.p, { n: 60, color: this.endHue, speed: 7, up: 2, life: .9 }); v.light(g.p.clone().setY(1), this.endHue, 70, .7, 10); v.quake(.4); } this.torn = this.torn.filter((g) => g.at > t);
    for (const f of this.figs.values()) if (!f.dying) f.target.y = c.lift(f.target.x, f.target.z);
    for (const g of this.gates.values()) { g.position.y = c.lift(g.position.x, g.position.z); if (!c.spared && t > c.reach(g.position.x, g.position.z)) g.userData.portal.uniforms.tint.value.set(this.endHue); }
    for (const m of this.marks.values()) if (m.position.y > -1) m.position.y = .02 + c.lift(m.position.x, m.position.z);
    if (!c.spared && !calm) {
      if (t > END.strike && t < END.burst) v.quake(.2 + .16 * ease(END.strike, END.burst));
      if (t > END.strike + .6) for (let i = 0; i < (t < END.done ? 3 : 2); i++) if (Math.random() < dt * 60) { const p = new THREE.Vector3((Math.random() - .5) * W, .1, (Math.random() - .5) * H); if (c.reach(p.x, p.z) < t) v.sparks(p, { n: 1, color: this.endHue, dir: new THREE.Vector3(.15, 1, -.1), spread: .5, speed: 2.4, drag: .5, fall: -.6, life: 2.6, size: .04, power: 2.6, stretch: 1.5 }); }
      if (t > END.rise && Math.random() < dt * 5) v.smoke('blast', new THREE.Vector3((Math.random() - .5) * 17, .4, -9.6 - Math.random() * 3), { size: 4, grow: 1.9, life: 2.6, color: HUES.CC.dark, alpha: .5, heat: this.endHue, power: .3, rise: .5, turn: Math.random() * 6 });
    }
    const g = this.colossus; if (g) { const k = ease(END.rise, END.roar - .3); g.model.root.position.y = -g.tall * (.3 + .8 * (1 - k)); // it wades in the table to its thighs
      g.model.root.position.x = calm ? 0 : Math.sin(t * 30) * .05 * k * (1 - k) * 4; if (!calm) g.model.tick(dt * .62); }
    if (!c.spared) { const l = this.glows[3], k = ease(END.burst, END.roar); l.color.set(this.endHue); l.distance = 26; l.position.set(0, 3.2, -5.6); l.intensity = (34 + 60 * Math.exp(-Math.max(0, t - END.roar))) * k * (calm ? 1 : .92 + .08 * Math.sin(clock * 7)); }
    // the camera sinks towards the wound, falls back as the land breaks, then looks up at what is coming
    const b = this.before, to = (p: THREE.Vector3, q: THREE.Vector3, k: number) => { this.camera.position.lerp(p, k); this.controls.target.lerp(q, k); }; this.camera.position.copy(b.pos); this.controls.target.copy(b.target);
    const e = c.epi, sway = calm ? 0 : Math.sin(Math.max(0, t - END.rise) * .13);
    if (c.spared) { const k = ease(0, 1.6) * (1 - ease(SPARED.turn, SPARED.done)); to(new THREE.Vector3(e.x * .5, 13, 14.5), new THREE.Vector3(e.x * .5, 0, 0), k); return; }
    to(new THREE.Vector3(e.x * .62, 10.5, e.y * .5 + 12), new THREE.Vector3(e.x * .62, 0, e.y * .6), ease(0, END.strike + .3)); to(new THREE.Vector3(-3.5, 14.5, 17.5), new THREE.Vector3(0, 0, -.6), ease(2.1, END.burst - .2));
    to(new THREE.Vector3(1.6 + sway * 2.6, 6.4, 20.5), new THREE.Vector3(0, 3.7, -6), ease(END.burst + .5, END.roar - .2)); if (t > END.roar) this.camera.position.z -= 1.1 * ease(END.roar, END.done + 3);
    // with the interface gone the picture is centred; when the results come it steps aside for them
    this.aside += ((t >= END.done ? 1 : 0) - this.aside) * Math.min(1, calm ? 1 : dt * 1.8); const w = this.el.clientWidth, h = this.el.clientHeight, k = 1 - ease(0, END.strike); this.camera.setViewOffset(w, h, this.offsetX * k + w * .235 * this.aside, this.offsetY * k, w, h); this.camera.updateProjectionMatrix();
  }
  /** Everything stops for a few hundredths of a second when a heavy blow lands. */
  private hitStop(w: number) { if (w < .3 || this.thawed > 0) return; this.freeze = .03 + .08 * w; this.thawed = .4; this.v.quake(.2 + .45 * w); }
  private regions = new Regions(W, H);
  /** Fill these Areas with light up to their borders while the rest of the map steps back, or put it out. */
  lightAreas(lit: Lit | null) { this.regions.show(this.cata ? null : lit); }
  /** highlight: area -> css color */
  sync(s: GameState, highlight: Map<string, string>) {
    if (this.cata) { if (s.phase === 'over') return; this.heal(); }
    this.setMap(s.map);
    for (const u of Object.values(s.units)) this.kinds.set(u.id, u.type);
    // rings
    for (const [a, r] of this.rings) {
      const c = highlight.get(a) ?? (a === this.hovered ? '#ffffff' : null);
      const m = r.material as THREE.MeshBasicMaterial;
      m.opacity = c ? 0.75 : 0; if (c) m.color.set(c);
    }
    this.light.aim(s, s.battle ? this.toWorld(s.battle.area) : null);
    this.war = s.battle ? { area: s.battle.area, attacker: s.battle.attacker, defender: s.battle.defender } : null;
    const arrivals = this.figs.size > 0 && !this.reduced.matches;
    if (!this.figs.size) setTimeout(() => preload(s.seats.flatMap((f) => FACTIONS[f].units.filter((u) => UNIT_DEFS[u].kind === 'goo'))), 2500); // ready before they are summoned
    // gates
    const seenG = new Set<string>();
    for (const g of s.gates) {
      seenG.add(g.area);
      let o = this.gates.get(g.area);
      if (!o) {
        o = portal(g.area);
        this.scene.add(o); this.gates.set(g.area, o);
        if (this.gates.size > 1 || s.turn > 1) { o.userData.born = 0; o.scale.setScalar(0.01); const p = this.toWorld(g.area), c = g.controller ? FACTIONS[s.units[g.controller].faction].color : '#888'; if (!this.reduced.matches) { this.v.dust(p, 1.1, '#54504c', 9); this.v.ground('sigil', p, 1.25, c, 1.6); this.v.ripple(p, 2.6, 1); this.v.sparks(p, { n: 80, color: c, speed: 5, up: .8, life: .8 }); this.v.light(p.clone().setY(.8), c, 50, .8); this.v.quake(.3); } }
      }
      o.position.copy(this.toWorld(g.area));
      const col = g.controller ? FACTIONS[s.units[g.controller].faction].color : '#777';
      o.userData.portal.uniforms.tint.value.set(col);
      o.userData.color = g.controller ? col : null; o.userData.keeper = !!g.controller; if (s.gates.length && !arrivals) o.userData.raise(g.controller ? 1 : 0);
    }
    for (const [a, o] of this.gates) if (!seenG.has(a)) { this.scene.remove(o); o.userData.free(); this.gates.delete(a); }
    // desecration markers
    for (const a of s.desecrated) if (!this.marks.has(a)) {
      const m = desecration(a); m.userData.born = arrivals ? 0 : 9; m.position.set(0, -99, 0);
      this.scene.add(m); this.marks.set(a, m);
    }
    for (const [a, m] of this.marks) if (!s.desecrated.includes(a as AreaId)) { this.scene.remove(m); m.userData.free(); this.marks.delete(a); }
    // Ice Age: a crown of ice stands over the frozen Area
    if (this.ice?.userData.area !== (s.iceAge ?? undefined)) {
      this.ice?.removeFromParent(); this.ice = undefined;
      if (s.iceAge) { this.ice = iceAge(); this.ice.userData.area = s.iceAge; this.ice.position.copy(this.toWorld(s.iceAge)).add(new THREE.Vector3(-.5, .02, -.42)); this.scene.add(this.ice); }
    }
    // units
    const live = new Set<string>(), surfacing: string[] = [];
    const byArea = new Map<string, string[]>();
    const slotOf = new Map<string, [number, number]>(), stands: Stand[] = [];
    for (const u of Object.values(s.units)) if (isArea(u.loc)) (byArea.get(u.loc) ?? byArea.set(u.loc, []).get(u.loc)!).push(u.id);
    for (const [area, ids] of byArea) {
      const gate=s.gates.find(g=>g.area===area);
      ids.sort((x,y)=>height[s.units[y].type]-height[s.units[x].type] ||
        s.units[x].faction.localeCompare(s.units[y].faction) || x.localeCompare(y));
      const slots=formation(s.map,area as AreaId,ids.length-(gate?.controller?1:0),!!gate);
      // in battle, each side stands in its own rank facing the other
      const war = s.battle && s.battle.area===area;
      if (war) {
        const [cx,cy,zw,zh]=zone(s.map,area as AreaId);
        const side=(f:FactionId,dir:number)=>{ const mine=ids.filter(i=>s.units[i].faction===f&&gate?.controller!==i);
          const gods=mine.filter(i=>UNIT_DEFS[s.units[i].type].kind==='goo'), rest=mine.filter(i=>!gods.includes(i));
          gods.forEach((i,k)=>slotOf.set(i,[cx+dir*(rest.length?40+Math.floor((rest.length-1)/3)*12+k*16:22+k*16), cy-8])); // gods loom behind their army
          rest.forEach((i,k)=>{ const row=Math.floor(k/3), col=k%3, wide=Math.min(3,rest.length-row*3); slotOf.set(i,[cx+dir*(17+row*14+(col%2)*5), cy+(col-(wide-1)/2)*17]); }); };
        side(s.battle!.attacker,-1); side(s.battle!.defender,1);
      }
      let index=0;
      for (const id of ids) {
        const pinned = gate?.controller===id, [x,y] = pinned ? zone(s.map,area as AreaId) : slotOf.get(id) ?? slots[index++];
        const side = war && !pinned ? (s.units[id].faction===s.battle!.attacker ? -1 : s.units[id].faction===s.battle!.defender ? 1 : undefined) : undefined;
        stands.push({id,type:s.units[id].type,area:area as AreaId,x,y,pinned,side});
      }
    }
    const place = spread(s.map, stands, s.gates.map(g=>g.area));
    for (const [area, ids] of byArea) {
      const gate=s.gates.find(g=>g.area===area);
      ids.forEach(id=>{
        live.add(id);
        const at=place.get(id)!, pos=point(at.x,at.y); if (gate?.controller===id) pos.y=.084; // on the seal
        let f = this.figs.get(id);
        if (f?.dying) { const body = `${id}\u2020${++this.graves}`; this.kinds.set(body, s.units[id].type); this.figs.set(body, f); this.figs.delete(id); f = undefined; } // it came back while its fallen body still lay there: that body burns away, and a fresh model stands up
        if (!f) {
          const u = s.units[id], up = this.rites && !this.reduced.matches && this.deep.has(id);
          const obj = sculpt(u.type, u.faction); obj.position.copy(pos);
          const goo = UNIT_DEFS[u.type].kind === 'goo', fresh = arrivals && !this.deep.has(id);
          const emerge = fresh && gate?.controller && s.units[gate.controller].faction === u.faction &&
            UNIT_DEFS[u.type].kind !== 'cultist' ? this.toWorld(area as AreaId) : undefined;
          if (emerge) obj.position.copy(emerge);
          obj.scale.setScalar(emerge ? .02 : 1);
          obj.userData.area = area; obj.userData.id = id;
          this.scene.add(obj); f = { obj, emerge, target: pos, area, dying: false, name: face(u.faction, u.type), born: fresh ? 0 : 9, kind: goo ? 'goo' : 'x', size: at.scale }; this.figs.set(id, f);
          if (up) surfacing.push(id);
          else if (goo && fresh && this.rites) this.awaken(f, u.type, u.faction, area as AreaId);
          else if (emerge && !this.reduced.matches) { const c = FACTIONS[u.faction].color, p = emerge.clone().setY(.3), h = HUES[u.faction]; this.v.gather(p, c, 1.1, .3, 40, 5); this.v.after(.05, () => { for (let i = 0; i < 3; i++) this.v.smoke('ink', p.clone().setY(.5), { size: 1.5, life: 1, color: h?.dark, alpha: .6, heat: c, power: 1.8, turn: i * 2.1, rise: .6 }); this.v.sparks(p, { n: 50, color: c, speed: 4, up: 1.4, life: .7 }); this.v.light(p.clone().setY(1), c, 40, .6); this.v.ripple(p, 1.6, .7); }); }
        }
        if (f.area!==area) { f.flight={start:f.obj.position.clone(),elapsed:0}; const d=pos.clone().sub(f.obj.position); if (d.lengthSq()>.04) f.yaw=Math.atan2(d.x,d.z); }
        f.target = pos; f.size = at.scale; f.area = area; f.dying = false; f.obj.userData.area = area;
      });
    }
    const sinking = [...this.figs].filter(([id, f]) => !live.has(id) && !f.dying && s.units[id]?.loc === 'submerged').map(([id]) => id);
    if (sinking.length) { if (this.rites && !this.reduced.matches) this.submerge(sinking); else for (const id of sinking) this.kill(id, false); }
    if (surfacing.length) this.surface(surfacing);
    this.deep = new Set(Object.values(s.units).filter((u) => u.loc === 'submerged').map((u) => u.id));
    for (const [id, f] of this.figs) if (!live.has(id) && !f.dying) { f.dying = true; f.death = 0; f.linger = (f.obj.userData.model as Creature | undefined)?.die() ?? 0; if (!this.reduced.matches && f.linger) this.wound(id, f); }
    this.layTokens();
  }

  // ------------------------------------------------------------ Submerge: the sea takes Cthulhu and everyone with him, and gives them back
  private deep = new Set<string>();
  /** Water thrown up at a spot. Size in world units. */
  private splash(p: THREE.Vector3, size: number, up = 0) {
    this.v.smoke('splash', new THREE.Vector3(p.x, size * .42, p.z), { size, grow: 1.3, life: .95, color: '#5f9c92', alpha: .95, heat: HUES.GC.e, power: .8, vel: new THREE.Vector3(0, up, 0), drag: 2, turn: (Math.random() - .5) * .3 });
    this.v.sparks(new THREE.Vector3(p.x, .1, p.z), { n: Math.round(26 * size), color: '#9fe6d6', speed: size * 2.6 + up, up: 1.3, fall: 9, life: .85, size: .032, power: 1.1, stretch: .6, from: size * .3 });
  }
  /** Spray that hangs over the water and hides the hard edges of the splashes. */
  private spray(p: THREE.Vector3, size: number, n: number) {
    for (let i = 0; i < n; i++) { const a = i / n * 6.28 + Math.random(), d = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); this.v.smoke('blast', p.clone().addScaledVector(d, size * .25).setY(size * (.12 + .3 * Math.random())), { size: size * (.5 + .4 * Math.random()), grow: 1.8, life: .7 + .4 * Math.random(), color: '#5d8f86', alpha: .2, vel: d.multiplyScalar(size * 1.1).setY(.9), drag: 2.6, turn: Math.random() * 6.3, spin: Math.random() - .5 }); }
  }
  private submerge(ids: string[]) {
    const god = ids.find((id) => this.figs.get(id)!.kind === 'goo') ?? ids[0], g = this.figs.get(god)!, p = g.target.clone().setY(0), v = this.v, tall = height[this.kinds.get(god)!] * g.size, rest = ids.filter((id) => id !== god), last = .75 + Math.min(.6, rest.length * .11);
    rest.forEach((id, i) => { const f = this.figs.get(id)!; f.dying = true; f.dive = -.35 - i * Math.min(.11, .6 / rest.length); }); g.dying = true; g.dive = -last;
    v.ground('water', p, tall * 1.25, DEEP, last + 3.4); v.ground('water', p, tall * .8, DEEP, last + 2.4); v.gather(p.clone().setY(.15), '#2f8f78', tall * 1.05, last + .4, 60, 7);
    v.after(.15, () => v.spikes('tentacle', p, { n: 11, r: tall * .62, tall: tall * .62, color: '#17483a', glow: '#0f7a52', life: last + 1.7, lean: -.35 })); v.light(p.clone().setY(tall * .4), HUES.GC.c, 16, last + 1.6, 8);
    v.after(last + SINK * .93, () => { this.splash(p, tall * .95, 1.6); this.spray(p, tall * .7, 4); v.ground('water', p, tall * 1.1, DEEP, 2.6); v.ripple(p.clone().setY(.2), tall * 1.7, 1, .7); v.quake(.45); v.sparks(p.clone().setY(.1), { n: 60, color: '#c9fff0', dir: new THREE.Vector3(0, 1, 0), spread: .3, speed: 6.5, fall: 8, life: 1.1, size: .035, power: 1.2, stretch: .6 }); });
  }
  private surface(ids: string[]) {
    const god = ids.find((id) => this.figs.get(id)!.kind === 'goo') ?? ids[0], g = this.figs.get(god)!, p = g.target.clone().setY(0), v = this.v, type = this.kinds.get(god)!, tall = height[type] * g.size;
    for (const id of ids) { const f = this.figs.get(id)!, i = ids.indexOf(id); f.born = 9; f.emerge = undefined; f.rise = id === god ? -SWELL : -SWELL - .45 - i * Math.min(.13, .8 / ids.length); f.obj.position.y = -height[this.kinds.get(id)!] * f.size * 1.2; f.obj.scale.setScalar(FIG * f.size); }
    // the ground floods and boils first, wherever it is
    v.ground('water', p, tall * 1.3, DEEP, 4.4); v.gather(p.clone().setY(.1), '#2f8f78', tall * 1.05, SWELL, 60, 6); v.light(p.clone().setY(.4), HUES.GC.c, 16, SWELL + .5, 8);
    for (let i = 0; i < 7; i++) v.after(.1 + i * SWELL / 8, () => { const a = Math.random() * 6.28, r = tall * .5 * Math.random(); this.splash(new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r), tall * (.16 + .035 * i)); v.quake(.12 + .03 * i); });
    v.after(SWELL, () => {
      this.splash(p, tall * 1.1, 2.6); for (let i = 0; i < 4; i++) { const a = i / 4 * 6.28 + Math.random(), r = tall * (.3 + .25 * Math.random()); v.after(i * .06, () => this.splash(new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r), tall * (.35 + .35 * Math.random()), 1.2)); } this.spray(p, tall * .8, 4);
      v.ground('water', p, tall * 1.5, DEEP, 3.2); v.ripple(p.clone().setY(tall * .3), tall * 2.1, 1.4, .7); v.quake(.8); v.light(p.clone().setY(tall * .5), HUES.GC.c, 60, .8, 10); v.sparks(p.clone().setY(.2), { n: 150, color: '#bff7e6', dir: new THREE.Vector3(0, 1, 0), spread: .55, speed: 8.5, fall: 8.5, life: 1.3, size: .04, power: 1.3, stretch: .6 });
      v.spikes('tentacle', p, { n: 12, r: tall * .72, tall: tall * .7, color: '#17483a', glow: '#0f7a52', life: 1.9, lean: .5 }); this.flare(FACTIONS.GC.color, 2.4);
    });
    v.after(SWELL + LEAP * .95, () => { if (this.figs.get(god) === g && !g.dying) this.perform(g, type, 'GC'); });
  }
  /** One frame of a body in the water. True while it is still there. */
  private water(f: Fig, id: string, dt: number) {
    const o = f.obj, tall = height[this.kinds.get(id)!] * f.size, big = f.kind === 'goo', down = f.dive !== undefined, t = down ? (f.dive! += dt) : (f.rise! += dt); if (t < 0) return true;
    const k = Math.min(1, t / (down ? big ? SINK : .85 : big ? LEAP : .6));
    if (down) { // a last heave upward, then the whirl drags it under
      o.position.y = f.target.y + tall * (.07 * Math.sin(Math.PI * Math.min(1, k / .3)) - 1.2 * Math.pow(Math.max(0, k - .12) / .88, 1.7)); o.rotation.y += dt * (big ? .5 : 2.6) * k * 2; o.rotation.z = Math.sin(t * 9) * .05 * (1 - k);
    } else { const e = k - 1; o.position.y = f.target.y + tall * 1.2 * (2.3 * e * e * e + 1.3 * e * e); o.rotation.z = 0; } // past the mark, then settles
    // water breaks round it where it cuts the surface, and runs off it as it comes up
    f.wet = (f.wet ?? 0) + dt; const at = o.position; if (f.wet > (big ? .1 : .19) && (k < .94 || !down)) { f.wet = 0; const a = Math.random() * 6.28, r = tall * (big ? .24 : .16); this.splash(new THREE.Vector3(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r), tall * (big ? .2 + .16 * Math.random() : .4)); if (big && Math.random() < .5) this.spray(at.clone().setY(0), tall * .34, 1);
      if (!down) this.v.sparks(new THREE.Vector3(at.x + Math.cos(a) * r, Math.max(.1, at.y + tall * (.35 + Math.random() * .55)), at.z + Math.sin(a) * r), { n: big ? 16 : 5, color: '#a9eedd', dir: new THREE.Vector3(0, -1, 0), spread: .5, speed: 1.2, fall: 7, life: .7, size: .028, power: 1.1, stretch: 1.2 }); }
    if (k < 1) return true; if (!down) { f.rise = undefined; return true; } return false;
  }

  /** A Desecration Token lies on open ground in its Area, clear of the Gate and of everyone standing there. It only moves when somebody takes its place. */
  private layTokens() {
    for (const [a, m] of this.marks) {
      const c = this.toWorld(a as AreaId), gate = this.gates.get(a as AreaId)?.position, others = [...this.figs].filter(([, f]) => !f.dying && f.target.distanceTo(c) < 5);
      const room = (x: number, z: number) => Math.min(gate ? Math.hypot(x - gate.x, z - gate.z) - 1.6 : 9, W / 2 - .7 - Math.abs(x), H / 2 - .7 - Math.abs(z), ...others.map(([id, f]) => Math.hypot(x - f.target.x, z - f.target.z) - .8 - .15 * height[this.kinds.get(id) ?? 'Acolyte']));
      if (m.position.y > -1 && room(m.position.x, m.position.z) > -.1) continue;
      let best = -1e9, at = c;
      for (let r = 0; r <= 3.2; r += .4) for (let k = 0; k < (r ? 16 : 1); k++) {
        const x = c.x + Math.cos(k / 16 * Math.PI * 2) * r, z = c.z + Math.sin(k / 16 * Math.PI * 2) * r; if (areaAt(this.mapId!, (x / W + .5) * 800, (z / H + .5) * 400) !== a) continue;
        const score = Math.min(.15, room(x, z)) * 6 - r * .35; if (score > best) { best = score; at = new THREE.Vector3(x, 0, z); }
      }
      m.position.set(at.x, .02, at.z);
    }
  }

  /** The killing blow. What follows is the model's own death, then ash. */
  private wound(id: string, f: Fig) {
    const type = this.kinds.get(id), h = HUES[id.slice(0, 2)]; if (!type || !h) return; const tall = height[type] * f.size, p = f.obj.position.clone().setY(tall * .5), big = f.kind === 'goo';
    this.v.sparks(p, { n: big ? 120 : 34, color: h.c, speed: big ? 7 : 4, life: .6 }); this.v.debris(p, { n: big ? 30 : 9, kind: 'gob', color: h.dark, speed: 2.4, up: 3, size: .05 * Math.sqrt(tall) }); this.v.light(p, h.c, big ? 80 : 18, .5); if (big) { this.v.ripple(p, tall * 1.5, 1.5, .5); this.v.quake(.9); this.v.impact = 1; this.hitStop(1); }
    if (big) this.v.after((f.linger ?? 3) * .78, () => { this.v.dust(f.obj.position, tall * .45, '#5b534b', 10); this.v.quake(.7); });
  }
  /** Whether newcomers get their full entrance (not after an undo). */
  rites = true;
  onRite: ((beat: 'start' | 'bolt' | 'roar' | 'end', type: UnitType, f: FactionId, a: AreaId) => void) | null = null;
  private rite: Summoning | null = null; private riteFrom: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null; private nearest = 0; private lowest = 0;
  private ash(f: Fig, id: string, k: number, dt: number) {
    const h = HUES[id.slice(0, 2)], tall = height[this.kinds.get(id)!] * f.size, r = tall * .35; f.ash = (f.ash ?? 0) + dt * (f.kind === 'goo' ? 130 : 46) * (1 - k); const n = Math.floor(f.ash); if (!n) return; f.ash -= n;
    for (let i = 0; i < n; i++) { const p = f.obj.position.clone().add(new THREE.Vector3((Math.random() - .5) * 2 * r, .06 + Math.random() * tall * .28, (Math.random() - .5) * 2 * r)); this.v.sparks(p, { n: 1, color: h.c, dir: new THREE.Vector3(.2, 1, 0), spread: .6, speed: 1.3, drag: .8, fall: -.5, life: 1.3, size: .03, power: 2.6, stretch: 1.4 }); if (i % 9 === 0) this.v.smoke('ink', p, { size: tall * .4, life: 1.2, color: h.dark, alpha: .35, heat: h.c, power: .7, rise: .5, turn: Math.random() * 6 }); }
  }
  private awaken(f: Fig, type: UnitType, faction: FactionId, area: AreaId) {
    if (!RITES[type] || this.rite) return;
    const o = f.obj, body = () => (o.userData.body as THREE.Object3D | undefined) ?? null, props = o.children.filter((c) => c !== body() && !(c as THREE.Light).isLight && c !== o.userData.body);
    f.born = 9; f.emerge = undefined; o.position.copy(f.target); o.scale.setScalar(f.size);
    const spot = f.target.clone().setY(0);
    this.riteFrom = { pos: this.camera.position.clone(), target: this.controls.target.clone() }; this.tween = null;
    this.nearest = this.controls.minDistance; this.lowest = this.controls.maxPolarAngle; this.controls.minDistance = 0; this.controls.maxPolarAngle = Math.PI; this.controls.enabled = false;
    this.rite = f.rite = new Summoning(type, height[type] * f.size, spot, this.glows[3], { body, props, reveal: (y) => (o.userData.model as Creature | undefined)?.revealTo(y), roar: () => this.perform(f, type, faction) }, (beat) => { this.onRite?.(beat, type, faction, area);
      if (this.reduced.matches) return; const tall = height[type] * f.size, h = HUES[faction], up = spot.clone().setY(tall * .5);
      if (beat === 'start') { this.v.gather(spot.clone().setY(.2), h.c, 3.4, 1.4, 160, 4); this.v.dust(spot, 1.4, '#4a4642', 8); }
      if (beat === 'bolt') { this.v.sparks(spot, { n: 40, color: h.c, speed: 6, up: 1, life: .6 }); this.v.quake(.35); }
      if (beat === 'roar') { this.v.ripple(up, tall * 2.2, 1, .7); this.v.dust(spot, tall * .5, '#4a4642', 12, h.c); this.v.sparks(up, { n: 140, color: h.c, speed: 8, life: 1, size: .05 }); this.v.quake(.7); } });
    this.scene.add(this.rite.group);
  }
  /** Where a figure stands right now. While a god rises, whoever is over it or between it and the camera is shoved aside, and walks back when it is done. */
  private footing(f: Fig) {
    const r = this.rite; if (!r || f.rite === r || r.closeness < .12 || f.dying) return f.target;
    const god = r.group.position, eye = this.shotFrom, wide = f.kind === 'goo' ? 1.4 : .4, out = f.target.clone(), dx = god.x - eye.x, dz = god.z - eye.z, len = Math.hypot(dx, dz) || 1;
    const px = out.x - god.x, pz = out.z - god.z, far = Math.hypot(px, pz), clear = wide + .3 + r.tall * .24; if (far < clear) { const k = clear / Math.max(far, .05); out.x = god.x + (far < .05 ? clear : px * k); out.z = god.z + (far < .05 ? 0 : pz * k); }
    const qx = out.x - eye.x, qz = out.z - eye.z, along = (qx * dx + qz * dz) / len, side = (qx * dz - qz * dx) / len, need = wide + .3 + r.tall * .27 * Math.max(.35, along / len);
    if (along > -1.5 && along < len && Math.abs(side) < need) { const push = (need - Math.abs(side)) * (side < 0 ? -1 : 1); out.x += dz / len * push; out.z -= dx / len * push; }
    return out;
  }
  private shotFrom = new THREE.Vector3();
  get summoning() { return !!this.rite; }
  skipRite() { this.rite?.skip(); }

  private tween: { p0: THREE.Vector3; p1: THREE.Vector3; t0: THREE.Vector3; t1: THREE.Vector3; t: number; dur: number } | null = null;
  private saved: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;
  private punch = 0;
  onFrame: (() => void) | null = null;
  private go(t1: THREE.Vector3, p1: THREE.Vector3, dur = 0.9) {
    if (this.rite) { this.riteFrom = { pos: p1, target: t1 }; return; } // the rite hands the camera over when it ends
    this.tween = { p0: this.camera.position.clone(), p1, t0: this.controls.target.clone(), t1, t: 0, dur: this.reduced.matches ? 0.01 : dur };
  }
  /** Glide the camera to an Area; zoom < 1 moves closer. */
  /** `lead`: how far to look past the Area to the left, when a panel covers that edge. */
  flyTo(a: AreaId, zoom = 1, lead = 0) {
    if (!this.mapId) return;
    // pan toward the Area but keep the board filling the view: the target never leaves the board's middle
    const base = this.home ?? { pos: this.camera.position, target: this.controls.target };
    const off = base.pos.clone().sub(base.target).multiplyScalar(zoom), p = this.toWorld(a), k = 1 - zoom;
    const t1 = new THREE.Vector3(Math.max(-W / 2, Math.min(W / 2, p.x)) * k * 1.6, 0, Math.max(-H / 2, Math.min(H / 2, p.z)) * k * 1.6);
    if (lead && p.x < -W * .3) t1.x -= lead;
    this.go(t1, t1.clone().add(off));
  }
  /** Battle camera: low, close dolly onto the Area. Call unstage() to return. */
  stage(a: AreaId) {
    if (!this.mapId) return;
    if (!this.saved) this.saved = { pos: this.camera.position.clone(), target: this.controls.target.clone() };
    // look below the Area, so the fight stands in the open half above the war table
    const p = this.toWorld(a), t1 = new THREE.Vector3(p.x, .9, p.z - 0.1);
    const dir = new THREE.Vector3(0, 0.6, 0.8).normalize(), d = this.saved.pos.distanceTo(this.saved.target) * 0.43;
    this.go(t1, t1.clone().addScaledVector(dir, d), 0.9);
  }
  unstage() { if (this.saved) { this.go(this.saved.target, this.saved.pos, 0.8); this.saved = null; } }
  home_() { if (this.home) this.go(this.home.target.clone(), this.home.pos.clone(), 0.8); }
  fovPunch() { this.punch = 1; }
  /** Screen position of an Area's centre (for particles flying to the HUD). */
  screenOf(a: AreaId) {
    const p = this.toWorld(a).clone(); p.y = 0.2; p.project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: ((p.x + 1) / 2) * r.width + r.left, y: ((1 - p.y) / 2) * r.height + r.top };
  }
  /** Screen position of an Area's label anchor (lower edge of its zone, clear of the standees). */
  labelAt(a: AreaId) {
    const [x, y, , h] = zone(this.mapId!, a);
    const p = point(x, y + h * 0.95 + 5); p.y = 0.05; p.project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: ((p.x + 1) / 2) * r.width + r.left, y: ((1 - p.y) / 2) * r.height + r.top, visible: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 };
  }
  /** Two oceans run off the board and return on the other side. This is where the printed arrow of the smaller piece is. */
  twinAt(a: AreaId) {
    const at = TWINS[a]; if (!at) return null;
    const p = point(at[0], at[1] + 13); p.y = .05; p.project(this.camera); const r = this.renderer.domElement.getBoundingClientRect();
    return { x: ((p.x + 1) / 2) * r.width + r.left, y: ((1 - p.y) / 2) * r.height + r.top, visible: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 };
  }
  /** Oceans whose two pieces are shown as one right now. */
  wraps: AreaId[] = [];
  get hoverArea() { return this.hovered; }
  focus(a: AreaId) { const p = this.toWorld(a); this.controls.target.lerp(new THREE.Vector3(p.x, 0, p.z), 0.5); }

  /** Units that are worth a generous click: set by the game. */
  eager: ((id: string) => boolean) | null = null;
  /** The Unit nearest the pointer, counting a band around each model as part of it. A miss by a few pixels is still meant for the Unit, not for the land behind it. */
  private near(x: number, y: number): { id: string; area: AreaId } | null {
    const r = this.renderer.domElement.getBoundingClientRect(), a = new THREE.Vector3(), b = new THREE.Vector3(); let best = 1, found: { id: string; area: AreaId } | null = null;
    const px = (v: THREE.Vector3) => { v.project(this.camera); v.x = ((v.x + 1) / 2) * r.width + r.left; v.y = ((1 - v.y) / 2) * r.height + r.top; };
    for (const [id, f] of this.figs) {
      if (f.dying || !this.kinds.has(id) || !this.eager?.(id)) continue;
      const tall = height[this.kinds.get(id)!] * f.size; a.copy(f.obj.position); b.copy(a).setY(a.y + tall * .85); px(a); px(b); if (a.z > 1) continue;
      const long = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = THREE.MathUtils.clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / (long * long), 0, 1), d = Math.hypot(x - a.x - (b.x - a.x) * k, y - a.y - (b.y - a.y) * k) / Math.max(20, long * .34 + 9);
      if (d < best) { best = d; found = { id, area: f.area as AreaId }; }
    }
    return found;
  }

  private pointer(e: PointerEvent, click: boolean) {
    if (this.rite || this.cata) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    let area: AreaId | null = null;
    const hit = this.ray.intersectObjects([...this.figs.values()].filter(f=>!f.dying).map(f=>f.obj),true).find(({object,uv})=>{
      // Reject transparent pixels of rectangular standees before falling through to the map.
      if(!(object instanceof THREE.Mesh) || !uv || !object.material.map)return true;
      const texture=object.material.map;
      const img=texture.image;
      if(!img?.width)return false;
      if(!texture.userData.mask){
        const c=document.createElement('canvas');
        c.width=img.width;c.height=img.height;
        const ctx=c.getContext('2d')!;
        ctx.drawImage(img,0,0);
        texture.userData.mask=ctx.getImageData(0,0,c.width,c.height).data;
      }
      const px=Math.min(img.width-1,Math.floor(uv.x*img.width));
      const py=Math.min(img.height-1,Math.floor((1-uv.y)*img.height));
      return texture.userData.mask[4*(py*img.width+px)+3]>=128;
    });
    let unit: string | null = null;
    if (hit) { let o: THREE.Object3D | null = hit.object; while (o && !o.userData.area) o = o.parent; area = (o?.userData.area as AreaId) ?? null; unit = (o?.userData.id as string) ?? null; }
    if (!unit || !this.eager?.(unit)) { const n = this.near(e.clientX, e.clientY); if (n) { unit = n.id; area = n.area; } }
    if (click && unit && this.onUnit?.(unit)) return;
    this.hoverUnit = unit;
    if (!area && this.board && this.mapId) {
      const b = this.ray.intersectObject(this.board)[0];
      if (b) {
        const x=(b.point.x/W+.5)*800, y=(b.point.z/H+.5)*400; area=this.regions.at(x,y) ?? areaAt(this.mapId,x,y); // as painted, so what glows is what a click means
      }
    }
    if (click) { if (area) this.onClick(area); return; }
    if (area !== this.hovered) { this.hovered = area; this.renderer.domElement.style.cursor = area ? 'pointer' : 'default'; }
    this.onHover(area, e.clientX, e.clientY);
  }

  private tick() {
    const real = this.clock.getDelta(), dt = Math.min(real, this.rite ? 0.15 : 0.05) * this.pace, t = this.clock.elapsedTime, calm = this.reduced.matches;
    const held = this.freeze > 0; this.freeze = Math.max(0, this.freeze - dt); this.thawed = Math.max(0, this.thawed - dt); const life = held ? dt * .05 : dt; // hit stop: bodies hold, the sparks creep
    const crowd = this.figs.size > 16 && this.seat.distanceToSquared(this.camera.position) < 1e-6; this.seat.copy(this.camera.position); let n = 0;
    for (const [id, f] of this.figs) {
      const o = f.obj;
      if (f.dive !== undefined) { const model = o.userData.model as Creature | undefined; model?.tick(life); if (!this.water(f, id, life)) { model?.dispose(); this.scene.remove(o); this.figs.delete(id); } continue; }
      if (f.dying) {
        // Killed: topple backwards, sink and fade
        f.death = (f.death ?? 0) + dt; const model = o.userData.model as Creature | undefined;
        model?.tick(life);
        if (f.linger && !calm) { // the model plays its own death first, then burns away
          if (f.death < f.linger) continue; const k = Math.min(1, (f.death - f.linger) / 1.15), h = HUES[id.slice(0, 2)]; model!.fade(k, h.c); this.ash(f, id, k, dt);
          for (const c of o.children) if (c !== model!.root && !(c as THREE.Light).isLight) c.position.y -= dt * .12; if (k < 1) continue; model!.dispose(); this.scene.remove(o); this.figs.delete(id); continue;
        }
        const k = Math.min(1, f.death / 0.3);
        o.children.forEach((c) => { if (c instanceof THREE.Mesh && c.geometry === plane) c.rotation.x = -k * Math.PI / 2; });
        if (f.death > 0.3) { o.position.y -= dt * 0.6; o.scale.multiplyScalar(1 - dt * 3); }
        if (f.death > 0.8 || calm) { model?.dispose(); this.scene.remove(o); this.figs.delete(id); }
        continue;
      }
      if (f.rite && !f.rite.over) o.position.copy(f.target);
      else if (calm) { f.flight = undefined; o.position.copy(f.target); }
      else if (f.rise !== undefined) this.water(f, id, life);
      else if (f.emerge) {
        const k = Math.min(1, (f.born += dt) / .68);
        const slide = Math.max(0, (k - .22) / .78);
        o.position.lerpVectors(f.emerge, f.target, slide * slide * (3 - 2 * slide));
        o.position.y += .68 * Math.sin(Math.PI * k);
        o.scale.setScalar(Math.min(1, k * 1.7));
        if (k === 1) { f.born = 9; f.emerge = undefined; }
      }
      else if (f.born < 0.7) {
        // arrival: Great Old Ones rise from the board, others drop in with a bounce
        f.born += dt; const k = Math.min(1, f.born / (f.kind === 'goo' ? 0.7 : 0.4));
        const ease = 1 + 2.7 * Math.pow(k - 1, 3) + 1.7 * Math.pow(k - 1, 2); // back-out
        const y0 = f.kind === 'goo' ? -1.2 : 1.5;
        o.position.set(f.target.x, y0 + (f.target.y - y0) * ease, f.target.z);
        if (k > .55 && !f.landed) { f.landed = true; this.v.dust(f.target, .42, '#5a544c', 5); this.v.sparks(f.target, { n: 14, color: HUES[id.slice(0, 2)]?.c ?? '#fff', speed: 2.4, life: .45 }); }
        if (k >= 1) f.born = 9;
      } else if (f.flight) {
        const step=Math.min(1,(f.flight.elapsed+=dt)/.5);
        const progress=step*step*(3-2*step);
        const start=f.flight.start;
        o.position.lerpVectors(start,f.target,progress);
        const arc=4*progress*(1-progress);
        o.position.y+=arc*1.2;
        if(step===1) f.flight=undefined;
      } else {
        o.position.lerp(this.footing(f),Math.min(1,dt*(this.rite?5:12)));
      }
      const lift = this.selected.has(id) ? 0.35 : this.hoverUnit === id ? 0.16 : 0;
      if (lift && !f.flight && f.born > 1) o.position.y = f.target.y + lift;
      if (f.hop !== undefined) {
        const was = f.hop, k = (f.hop += dt) / .42;
        if (was <= 0 && f.hop > 0) { const c = f.hue!, at = f.target.clone().setY(height[this.kinds.get(id)!] * .5 * f.size); this.v.ground('sigil', f.target, .62, c, .8); this.v.sparks(at, { n: 14, color: c, speed: 2, up: 1.6, life: .55 }); }
        if (k >= 1) f.hop = undefined; else if (k > 0) o.position.y = f.target.y + .42 * Math.sin(Math.PI * k);
      }
      const toCamera = Math.atan2(this.camera.position.x-o.position.x,this.camera.position.z-o.position.z);
      const model = o.userData.model as Creature | undefined;
      if (model) {
        if (!calm) model.tick(life, crowd && (n++ + this.frame) % 2 === 1 && !this.selected.has(id) && this.hoverUnit !== id && f.born > 1 && o.position.distanceToSquared(f.target) < 1e-4);
        // models face the way they last marched and turn on their enemy in battle; or, if chosen, always the player
        const side = this.war?.area === f.area ? (id.startsWith(this.war.attacker) ? 1 : id.startsWith(this.war.defender) ? -1 : 0) : 0;
        const foes = side && this.facing === 'action' ? this.facingFoe(f, id) : null;
        const turn = (this.facing === 'camera' ? toCamera + side * 0.95 : foes ?? f.yaw ?? 0) - o.rotation.y;
        o.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * (f.flight ? 11 : 5));
      } else o.rotation.y = toCamera;
      o.rotation.z = this.selected.has(id) && !calm ? Math.sin(t * Math.PI * 1.2) * 0.035 : 0;
      const want = FIG * f.size * (this.hoverUnit === id ? 1.12 : 1);
      const sc = o.scale.x + (want - o.scale.x) * Math.min(1, dt * 8); o.scale.setScalar(sc);
    }
    // every selected Unit stands in a turning gold ring of its own; an Area is only ever outlined
    let pick = 0;
    for (const id of this.selected) {
      const f = this.figs.get(id); if (!f || f.dying) continue;
      let r = this.picks[pick]; if (!r) { r = new THREE.Mesh(pickRing, new THREE.MeshBasicMaterial({ color: '#ffd777', transparent: true, opacity: .95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); r.rotation.x = -Math.PI / 2; r.renderOrder = 3; this.scene.add(r); this.picks.push(r); }
      r.visible = true; r.position.set(f.target.x, .07, f.target.z); r.rotation.z = calm ? 0 : t * 1.4; r.scale.setScalar((.36 + height[this.kinds.get(id)!] * .11) * f.size * (calm ? 1 : 1 + .06 * Math.sin(t * 5))); pick++;
    }
    for (; pick < this.picks.length; pick++) this.picks[pick].visible = false;
    for (const o of this.ghosts.children) {
      const gd = o.userData.ghost as { preview: boolean; phase: number };
      o.rotation.y = Math.atan2(this.camera.position.x-o.position.x,this.camera.position.z-o.position.z);
      const pulse = calm ? 0 : Math.sin(t * 3 + gd.phase);
      o.position.y = 0.04 + (calm ? 0 : 0.05 + pulse * 0.04);
      o.traverse(c=>{ const m=(c as THREE.Mesh).material as THREE.MeshBasicMaterial|undefined; if (m?.userData?.ghost) m.opacity = m.userData.ring ? 0.55 + pulse * 0.35 : (gd.preview ? 0.6 : 0.8) + pulse * 0.1; });
    }
    for (const [area, g] of this.gates) {
      if (!calm) g.userData.portal.uniforms.time.value = t;
      { const want = g.userData.keeper ? 1 : 0, now = g.userData.raised() as number; g.userData.raise(calm ? want : now + Math.sign(want - now) * Math.min(Math.abs(want - now), dt * 1.5)); }
      if (g.userData.born !== undefined && g.userData.born < 0.5) { g.userData.born += dt; const k = g.userData.born / 0.5; g.scale.setScalar(k < 0.7 ? k / 0.7 * 1.1 : 1.1 - (k - 0.7) / 0.3 * 0.1); }
      else if (g.userData.pay !== undefined && g.userData.pay < .5) { g.userData.pay += dt; g.scale.setScalar(1 + .38 * Math.sin(Math.PI * Math.sqrt(Math.min(1, g.userData.pay / .5)))); }
      else g.scale.setScalar(1);
      // controlled Gates breathe sparks in the controller's colour
      if (!calm && g.userData.color && Math.random() < dt * 9) { const a = Math.random() * 6.28, r = .2 + Math.random() * .5; this.v.sparks(new THREE.Vector3(g.position.x + Math.cos(a) * r, .08, g.position.z + Math.sin(a) * r), { n: 1, color: g.userData.color, dir: new THREE.Vector3(Math.cos(a + 1.6) * .5, 1, Math.sin(a + 1.6) * .5), spread: .3, speed: 1.1, drag: .9, fall: -.25, life: 1.5, size: .03, power: 2.2, stretch: 1.6 }); }
    }
    for (const m of this.marks.values()) {
      const u = m.userData as { born: number; tick: (t: number, born: number) => void }, p = m.position, v = this.v; if (p.y < -1) continue; const was = u.born; if (calm) { if (was < 9) { u.born = 9; u.tick(0, 9); } continue; } if (was < 9) u.born = Math.min(9, was + dt);
      if (was === 0) { v.gather(p.clone().setY(.3), GOLD, 2.2, .45, 90, 5); v.after(.42, () => { v.debris(p, { n: 26, kind: 'rock', color: '#3a342c', speed: 2.8, up: 5, size: .1 }); v.dust(p, 1.4, '#5a4a26', 9, GOLD); v.sparks(p, { n: 90, color: GOLD, speed: 5.5, up: 1.6, life: 1, size: .04 }); v.debris(p.clone().setY(.6), { n: 14, kind: 'rag', color: '#c98f1c', speed: 2.4, up: 2.2, size: .16, life: 2.4 }); v.ripple(p.clone().setY(.4), 3, 1.2, .5); v.light(p.clone().setY(1), GOLD, 70, .9); v.quake(.5); }); }
      u.tick(t, u.born); if (u.born > 1 && Math.random() < dt * 4) { const a = Math.random() * 6.28, r = .2 + Math.random() * 1; v.sparks(new THREE.Vector3(p.x + Math.cos(a) * r, .06, p.z + Math.sin(a) * r), { n: 1, color: GOLD, dir: new THREE.Vector3(.35, 1, .1), spread: .5, speed: .8, drag: .7, fall: -.3, life: 2, size: .028, power: 2, stretch: 1.3 }); }
    }
    const L = this.light; L.tick(dt, this.candles.mood); this.candles.high = L.flame; if (this.v.trauma > .22) this.candles.gust = Math.max(this.candles.gust, Math.min(1, this.v.trauma));
    this.candles.tick(dt, t, calm); if (!calm) writhe(t);
    const hush = 1 - (this.cata ? .42 : .68) * this.candles.blaze;
    this.key.color.copy(L.key); this.rim.color.copy(L.rim); this.sky.color.copy(L.sky); this.sky.groundColor.copy(L.ground);
    this.key.intensity = L.keyPower * hush; this.rim.intensity = L.rimPower * hush; this.sky.intensity = L.skyPower * hush; this.scene.environmentIntensity = .55 * hush;
    this.shine(calm ? 0 : t); Object.assign(this.air, { smoke: L.smoke, dusk: L.dusk, time: calm ? 0 : t, table: this.cata ? 0 : 1 });
    { const u = (this.dust.material as THREE.ShaderMaterial).uniforms; if (!calm) u.time.value = t; u.tint.value.copy(this.candles.tint); u.tall.value = this.renderer.domElement.height; u.power.value = 1.1 * MOODS[this.candles.mood].life; }
    if (this.mist && !calm) ((this.mist.material as THREE.MeshBasicMaterial).map!).offset.x = t * 0.004;
    this.regions.tick(dt, calm ? 0 : t);
    this.panCamera(dt);
    if (this.tween) {
      const tw = this.tween; tw.t += dt; const k = Math.min(1, tw.t / tw.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.controls.target.lerpVectors(tw.t0, tw.t1, e); this.camera.position.lerpVectors(tw.p0, tw.p1, e);
      if (k >= 1) this.tween = null;
    }
    this.strikes = this.strikes.filter((x) => x.tick(life)); this.v.tick(held ? dt * .3 : dt);
    if (this.rite) {
      const r = this.rite; r.tick(dt);
      const k = r.closeness, base = this.riteFrom!, tall = r.tall, spot = r.group.position, a = -.42 + .11 * r.t, reach = tall * 1.55 + 3.1;
      // come down low, look up at it, and drift around while it rises
      const eye = new THREE.Vector3(spot.x + Math.sin(a) * reach, 1.15 + tall * .3, spot.z + Math.cos(a) * reach), look = new THREE.Vector3(spot.x, tall * .5, spot.z); this.shotFrom.copy(eye);
      this.camera.position.lerpVectors(base.pos, eye, k); this.controls.target.lerpVectors(base.target, look, k);
      if (r.shake > .001) { const n = (s: number) => Math.sin(t * 61 + s) * Math.sin(t * 37 + s * 2.3) * r.shake; this.camera.position.x += n(1); this.camera.position.y += n(5); this.controls.target.y += n(9) * .5; }
      if (r.over) { r.dispose(); this.rite = null; this.controls.enabled = true; this.controls.minDistance = this.nearest; this.controls.maxPolarAngle = this.lowest; }
    }
    if (this.cata) this.endTick(dt, t, calm);
    if (this.punch > 0) { this.punch = Math.max(0, this.punch - dt / 0.4); this.camera.fov = 38 - 3 * Math.sin(this.punch * Math.PI); this.camera.updateProjectionMatrix(); }
    if (!this.rite && !this.tween && !this.cata) { const g = this.controls.target, x = THREE.MathUtils.clamp(g.x, -W / 2, W / 2) - g.x, z = THREE.MathUtils.clamp(g.z, -H / 2, H / 2) - g.z; if (x || z) { g.x += x; g.z += z; this.camera.position.x += x; this.camera.position.z += z; } } // dragging never leaves the table behind
    this.controls.update();
    // trauma: the harder the hit, the more the table jumps, and it dies away by the square
    const jolt = calm ? 0 : this.v.trauma ** 2, still = this.camera.position.clone(), roll = this.camera.rotation.z;
    if (jolt > .001) { const n = (q: number) => Math.sin(t * 47 + q * 9.1) * .6 + Math.sin(t * 83 + q * 4.7) * .4, far = this.camera.position.distanceTo(this.controls.target) * .012; this.camera.position.add(new THREE.Vector3(n(1), n(2), n(3)).multiplyScalar(jolt * far)); this.camera.rotation.z += n(4) * jolt * .012; }
    let slot = 0; const lit = this.quality.level.lamps; if (lit) for (const f of this.figs.values()) { const g = f.obj.userData.glow as { color: string; high: number } | undefined; if (!g || f.dying || slot > 2) continue; const l = this.glows[slot++], k = f.obj.scale.x; l.color.set(g.color); l.intensity = 2.4; l.position.set(0, g.high * k, 2.6 * k).applyAxisAngle(UP, f.obj.rotation.y).add(f.obj.position); }
    for (; slot < 3; slot++) this.glows[slot].intensity = 0;
    if (++this.frame % 2 || this.strikes.length || this.rite) this.renderer.shadowMap.needsUpdate = true; // still shadows need only every other frame
    this.quality.drew(real, !!this.rite || !!this.cata || this.frame < 120);
    if (!this.lens.draw(dt, this.v, this.camera, this.air)) this.renderer.render(this.scene, this.camera);
    this.camera.position.copy(still); this.camera.rotation.z = roll; this.paintRoutes();
    this.onFrame?.();
  }
}

