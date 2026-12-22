// 3D tabletop: board, Gates, miniatures. Purely a view of the engine state.
import { strike } from './strikes';
import { face } from './cards';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FACTIONS, UNIT_DEFS, type FactionId, type UnitType } from '../src/engine/data';
import { MAPS, type AreaId, type MapId } from '../src/engine/map';
import type { GameState } from '../src/engine/types';
import { withModel, writhe, preload, type Creature } from './models';
import { withProps, prop, frame, relics } from './props';
import { Candles, MOODS, type Mood } from './candles';
import board4 from '../reference/tts-assets/images/386_4_Player_Board_A.jpeg'; // dev art, private
import board3 from '../reference/tts-assets/images/385_3_Player_Board.jpeg';

const BOARD_IMG: Record<MapId, string> = { '3p': board3, '4p': board4 };
const W = 30, H = 30 * 1497 / 3000;
const FIG = 1; // standee scale
import {zone,formation,height,areaAt,spread,type Stand} from './formation';
import { Summoning, RITES, puff } from './summon';
import {isArea} from '../src/engine/map';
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
const figureTint = { value: new THREE.Color('#ffffff') };

function sculpt(type: UnitType, f: FactionId, ghost = false): THREE.Group {
  const c = FACTIONS[f].color;
  const goo = UNIT_DEFS[type].kind === 'goo';
  const g = new THREE.Group();
  const baseScale = goo ? .8 + height[type] * .55 : Math.min(1.78,.52+height[type]*.4);
  const plinth = part(geo.base, mat('#141217', 0, 0.8), 0, 0.02, 0, baseScale); g.add(plinth);
  if (!ghost) withProps(() => { g.remove(plinth); g.add(prop('Unit_base', .37 * baseScale, .95)); });
  const rim = part(new THREE.TorusGeometry(0.17, 0.018, 8, 32), mat(c, 0.8), 0, 0.045, 0, baseScale, Math.PI / 2); rim.castShadow = false; g.add(rim);
  const name = face(f, type);
  const t = tex(name);
  const h = height[type];
  const m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide }); // painted art is shown unlit
  m.color = figureTint.value; // shared: the mood tints every standee
  const card = new THREE.Mesh(plane, m);
  card.castShadow = true;
  const fit = () => { const img = t.image as { width: number; height: number } | undefined; if (img?.width) card.scale.set(h * img.width / img.height, h, 1); };
  card.scale.set(h * 0.65, h, 1); fit(); if (!t.userData.ready) card.onBeforeRender=()=>{ if(t.image){fit();card.onBeforeRender=()=>{};} };
  card.position.y = 0.04;
  g.add(card); g.userData.body = card;
  withModel(name, h, c, (model) => {
    g.remove(card); model.root.position.y = 0.04; g.add(model.root); g.userData.model = model; g.userData.body = model.root;
    // pointer hits use a simple column, not thousands of skinned triangles
    const hit = new THREE.Mesh(hitShape, hitMaterial); hit.scale.set(h * .5, h, h * .5); g.add(hit);
  }, ghost);
  if (goo) { const light = new THREE.PointLight(c, 4, 3.5); light.position.set(0, h * 0.9, 2.6); light.distance = 6; light.intensity = 2.4; g.add(light); }
  return g;
}

function mist() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d')!;
  for (let i = 0; i < 70; i++) { const g = x.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.save(); x.translate(Math.random() * 512, Math.random() * 256); x.scale(40 + Math.random() * 90, 18 + Math.random() * 40); x.fillStyle = g; x.beginPath(); x.arc(0, 0, 1, 0, Math.PI * 2); x.fill(); x.restore(); }
  return c;
}
// ------------------------------------------------------------ scene

// A dark well bounded by twisting, broken bands of faction-coloured light.
const mouth = new THREE.CircleGeometry(.72, 64);
function portal(area: string) {
  const material = new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color() }, time: { value: 0 } },
    vertexShader: `varying vec2 v;
      void main(){ v=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `varying vec2 v; uniform vec3 tint; uniform float time;
      void main(){
        float r=length(v), a=atan(v.y,v.x);
        float spiral=3.*a+13.*r+time*2.6+.44*sin(5.*a-2.*time+8.*r);
        float streak=pow(.5+.5*cos(spiral),4.);
        float threads=pow(.5+.5*sin(7.*a+37.*r+time*4.),6.);
        float edge=exp(-80.*abs(r-.89));
        float veil=smoothstep(.15,.85,r)*(1.-smoothstep(.87,1.,r));
        vec3 c=vec3(.004,.006,.012)+tint*(veil*(.45+2.6*streak+.8*threads)+edge*2.);
        gl_FragColor=vec4(c+.5*edge,1.);
        #include <colorspace_fragment>
      }`,
  });
  const disk = new THREE.Mesh(mouth, material);
  disk.rotation.x = -Math.PI / 2;
  disk.position.y = .045;
  const group = new THREE.Group();
  group.add(disk);
  group.userData.portal = material;
  // a ring of standing stones holds the well
  withProps(() => { const n = [...area].reduce((a, c) => a + c.charCodeAt(0), 0), o = prop(n % 2 ? 'Gate_A' : 'Gate_B', 1.88, .8); o.rotation.y = n * 1.7; group.add(o); });
  return group;
}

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

interface Fig { obj: THREE.Group; target: THREE.Vector3; area: string; dying: boolean; linger?: number; born: number; kind: string; emerge?: THREE.Vector3; size: number; rite?: Summoning; death?: number; flight?: { start: THREE.Vector3; elapsed:number } }
// Safe rect for the board (screen px at 1920x1080, scaled to the canvas): HUD bands live above and below it.
export const SAFE = { x0: 20 / 1920, x1: 1900 / 1920, y0: 128 / 1080, y1: 796 / 1080 };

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
    if (!keys.size) return;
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
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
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

    this.scene.add(this.sky);
    const key = this.key;
    key.position.set(-10, 20, 8); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -18, right: 18, top: 12, bottom: -12, near: 1, far: 60 });
    this.scene.add(key);
    this.rim.position.set(12, 8, -12); this.scene.add(this.rim);

    // the ritual table: painted basalt under the board, dark stone beyond it
    const far = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshStandardMaterial({ color: '#07090a', roughness: 0.95 }));
    far.rotation.x = -Math.PI / 2; far.position.y = -0.09; far.receiveShadow = true; this.scene.add(far);
    const tableTex = loader.load('./hud/ui/table.webp'); tableTex.colorSpace = THREE.SRGBColorSpace; tableTex.anisotropy = 8;
    const table = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.7, W * 1.7 * 1152 / 2048), new THREE.MeshStandardMaterial({ map: tableTex, roughness: 0.85 }));
    table.rotation.x = -Math.PI / 2; table.position.y = -0.07; table.receiveShadow = true; this.scene.add(table);
    this.scene.add(this.candles.group);
    withProps(() => this.scene.add(frame(W, H), relics()));
    // drifting mist over the board
    const fogTex = new THREE.CanvasTexture(mist()); fogTex.wrapS = fogTex.wrapT = THREE.RepeatWrapping; fogTex.repeat.set(2, 1);
    this.mist = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: fogTex, transparent: true, opacity: 0.12, depthWrite: false, color: '#9fd6c8' }));
    this.mist.rotation.x = -Math.PI / 2; this.mist.position.y = 0.35; this.scene.add(this.mist);

    const ro = new ResizeObserver(() => this.resize()); ro.observe(el);
    this.renderer.domElement.addEventListener('pointermove', (e) => this.pointer(e, false));
    let down = { x: 0, y: 0 };
    this.renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    this.renderer.domElement.addEventListener('pointerup', (e) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) this.pointer(e, true); });
    window.addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey || !/^[wasd]$/i.test(e.key) ||
          (e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]'))) return;
      this.panKeys.add(e.key.toLowerCase());
    });
    window.addEventListener('keyup', e => this.panKeys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.panKeys.clear());
    this.renderer.setAnimationLoop(() => this.tick());
  }

  candles = new Candles();
  private sky = new THREE.HemisphereLight('#8aa0c0', '#1a1208', 0.7);
  private key = new THREE.DirectionalLight('#ffe2b8', 2.2);
  private rim = new THREE.DirectionalLight('#57aeae', 0.8);
  /** Light the table: every mood sets the key, rim and sky light, the flames and the mist. */
  setMood(m: Mood) {
    const p = MOODS[m]; this.candles.mood = m;
    this.key.color.set(p.key[0]); this.rim.color.set(p.rim[0]);
    this.sky.color.set(p.sky[0]); this.sky.groundColor.set(p.sky[1]);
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
  private sparks: { gate: string; obj: THREE.Sprite; t: number }[] = [];
  private shock: { obj: THREE.Mesh; t: number }[] = [];
  private overlay = document.createElement('canvas');
  private selected = new Set<string>();
  private routes: {from:AreaId; to:AreaId; preview:boolean; count:number}[] = [];
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');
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
    if (!this.routes.length) { canvas.hidden=true; return; }
    canvas.hidden=false;
    const w=this.el.clientWidth, h=this.el.clientHeight, scale=this.renderer.getPixelRatio();
    if (canvas.width!==Math.round(w*scale) || canvas.height!==Math.round(h*scale)) {
      canvas.width=Math.round(w*scale); canvas.height=Math.round(h*scale);
    }
    const ctx=canvas.getContext('2d')!;
    ctx.setTransform(scale,0,0,scale,0,0); ctx.clearRect(0,0,w,h);
    const project=(a:AreaId)=>{
      const p=this.toWorld(a).project(this.camera);
      return new THREE.Vector2((1+p.x)*w/2,(1-p.y)*h/2);
    };
    for (const r of this.routes) {
      const a=project(r.from), b=project(r.to), d=a.distanceTo(b);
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
    this.renderer.setSize(w, h); this.camera.aspect = w / h;
    this.camera.setViewOffset(w, h, 0, this.offsetY, w, h); this.camera.updateProjectionMatrix();
    if (this.framed || !w) return;
    this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
    // fit the tilted board into the safe rect between the HUD bands, then shift the view so it is centred there
    this.framed = true;
    const dir = new THREE.Vector3(0, 0.86, 0.52).normalize(), target = new THREE.Vector3(0, 0, 0);
    const corners = [[-W / 2, -H / 2], [W / 2, -H / 2], [-W / 2, H / 2], [W / 2, H / 2]].map(([x, z]) => new THREE.Vector3(x, 0, z));
    const box = (d: number) => {
      this.camera.position.copy(target).addScaledVector(dir, d); this.camera.lookAt(target); this.camera.updateMatrixWorld();
      const ps = corners.map((c) => c.clone().project(this.camera));
      const xs = ps.map((p) => (p.x + 1) / 2 * w), ys = ps.map((p) => (1 - p.y) / 2 * h);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    };
    const sw = (SAFE.x1 - SAFE.x0) * w, sh = (SAFE.y1 - SAFE.y0) * h;
    let lo = 4, hi = 120;
    for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2, b = box(m); if (b.x1 - b.x0 <= sw && b.y1 - b.y0 <= sh) hi = m; else lo = m; }
    const b = box(hi);
    this.offsetY = (b.y0 + b.y1) / 2 - (SAFE.y0 + SAFE.y1) / 2 * h;
    this.camera.setViewOffset(w, h, 0, this.offsetY, w, h); this.camera.updateProjectionMatrix();
    this.controls.target.copy(target); this.home = { pos: this.camera.position.clone(), target: target.clone() };
    this.controls.maxDistance = hi * 1.3;
  }
  private offsetY = 0;
  home: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null;

  setMap(id: MapId) {
    if (this.mapId === id) return;
    this.mapId = id;
    for(const mark of this.marks.values()) this.scene.remove(mark);
    this.marks.clear();
    if (this.board) this.scene.remove(this.board);
    const tex = new THREE.TextureLoader().load(BOARD_IMG[id]);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    this.board = new THREE.Mesh(new THREE.BoxGeometry(W, 0.12, H), [
      mat('#2b1d12'), mat('#2b1d12'), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75 }), mat('#2b1d12'), mat('#2b1d12'), mat('#2b1d12'),
    ]);
    this.board.position.y = -0.06; this.board.receiveShadow = true;
    this.scene.add(this.board);
    for (const r of this.rings.values()) this.scene.remove(r);
    this.rings.clear();
    for (const a of MAPS[id].areas) {
      const r = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0, depthWrite: false }));
      r.rotation.x = -Math.PI / 2; r.position.copy(this.toWorld(a)).setY(0.02);
      this.scene.add(r); this.rings.set(a, r);
    }
  }

  private kinds = new Map<string, UnitType>(); private strikes: ((dt: number) => boolean)[] = [];
  private war: { area: string; attacker: FactionId; defender: FactionId } | null = null;
  /** Both armies strike while the dice fall. */
  clash(area: string, sides: FactionId[]) {
    let n = 0;
    for (const [id, f] of this.figs) if (f.area === area && !f.dying && sides.some((x) => id.startsWith(x))) {
      const type = this.kinds.get(id)!, side = sides.find((x) => id.startsWith(x))!;
      (f.obj.userData.model as Creature | undefined)?.attack(150 + 110 * n++, () => { if (!this.reduced.matches && !f.dying) this.strikes.push(...strike(type, side, f.obj, height[type])); });
    }
  }
  /** highlight: area -> css color */
  sync(s: GameState, highlight: Map<string, string>) {
    this.setMap(s.map);
    for (const u of Object.values(s.units)) this.kinds.set(u.id, u.type);
    // rings
    for (const [a, r] of this.rings) {
      const c = highlight.get(a) ?? (a === this.hovered ? '#ffffff' : null);
      const m = r.material as THREE.MeshBasicMaterial;
      m.opacity = c ? 0.75 : 0; if (c) m.color.set(c);
    }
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
        if (this.gates.size > 1 || s.turn > 1) { o.userData.born = 0; o.scale.setScalar(0.01); const sw = new THREE.Mesh(geo.ring, new THREE.MeshBasicMaterial({ color: g.controller ? FACTIONS[s.units[g.controller].faction].color : '#777', transparent: true, opacity: 0.9, depthWrite: false })); sw.rotation.x = -Math.PI / 2; sw.position.copy(this.toWorld(g.area)).setY(0.05); this.scene.add(sw); this.shock.push({ obj: sw, t: 0 }); }
      }
      o.position.copy(this.toWorld(g.area));
      const col = g.controller ? FACTIONS[s.units[g.controller].faction].color : '#777';
      o.userData.portal.uniforms.tint.value.set(col);
      o.userData.color = g.controller ? col : null;
    }
    for (const [a, o] of this.gates) if (!seenG.has(a)) { this.scene.remove(o); o.userData.portal.dispose(); this.gates.delete(a); }
    // desecration markers
    for (const a of s.desecrated) if (!this.marks.has(a)) {
      const m = new THREE.Group(), coin = part(geo.disk, mat('#e0b31b', 0.4), 0, 0, 0, 1.6); m.add(coin);
      withProps(() => { m.remove(coin); const p = prop('Desecration_token_1', .62); p.rotation.y = .4; m.add(p); }); m.position.copy(this.toWorld(a)).add(new THREE.Vector3(0.55, 0.03, -0.35));
      this.scene.add(m); this.marks.set(a, m);
    }
    for (const [a, m] of this.marks) if (!s.desecrated.includes(a as AreaId)) { this.scene.remove(m); this.marks.delete(a); }
    // Ice Age: a crown of ice stands over the frozen Area
    if (this.ice?.userData.area !== (s.iceAge ?? undefined)) {
      this.ice?.removeFromParent(); this.ice = undefined;
      if (s.iceAge) { this.ice = iceAge(); this.ice.userData.area = s.iceAge; this.ice.position.copy(this.toWorld(s.iceAge)).add(new THREE.Vector3(-.5, .02, -.42)); this.scene.add(this.ice); }
    }
    // units
    const live = new Set<string>();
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
        const at=place.get(id)!, pos=point(at.x,at.y);
        let f = this.figs.get(id);
        if (!f) {
          const u = s.units[id];
          const obj = sculpt(u.type, u.faction); obj.position.copy(pos);
          const goo = UNIT_DEFS[u.type].kind === 'goo', fresh = arrivals;
          const emerge = fresh && gate?.controller && s.units[gate.controller].faction === u.faction &&
            UNIT_DEFS[u.type].kind !== 'cultist' ? this.toWorld(area as AreaId) : undefined;
          if (emerge) obj.position.copy(emerge);
          obj.scale.setScalar(emerge ? .02 : 1);
          obj.userData.area = area; obj.userData.id = id;
          this.scene.add(obj); f = { obj, emerge, target: pos, area, dying: false, born: fresh ? 0 : 9, kind: goo ? 'goo' : 'x', size: at.scale }; this.figs.set(id, f);
          if (goo && fresh && this.rites) this.awaken(f, u.type, u.faction, area as AreaId);
          else if (!goo && fresh && !emerge) { const p = puff(FACTIONS[u.faction].color); p.obj.position.copy(pos); this.scene.add(p.obj); this.puffs.push(p); }
          else if (emerge) { const p = puff(FACTIONS[u.faction].color); p.obj.position.copy(emerge); this.scene.add(p.obj); this.puffs.push(p); }
        }
        if (f.area!==area) f.flight={start:f.obj.position.clone(),elapsed:0};
        f.target = pos; f.size = at.scale; f.area = area; f.dying = false; f.obj.userData.area = area;
      });
    }
    for (const [id, f] of this.figs) if (!live.has(id) && !f.dying) { f.dying = true; f.death = 0; f.linger = (f.obj.userData.model as Creature | undefined)?.die() ?? 0; }
  }

  /** Whether newcomers get their full entrance (not after an undo). */
  rites = true;
  onRite: ((beat: 'start' | 'bolt' | 'roar' | 'end', type: UnitType, f: FactionId, a: AreaId) => void) | null = null;
  private rite: Summoning | null = null; private riteFrom: { pos: THREE.Vector3; target: THREE.Vector3 } | null = null; private nearest = 0; private lowest = 0;
  private puffs: { obj: THREE.Object3D; tick: (dt: number) => boolean }[] = [];
  private awaken(f: Fig, type: UnitType, faction: FactionId, area: AreaId) {
    if (!RITES[type] || this.rite) return;
    const o = f.obj, body = () => (o.userData.body as THREE.Object3D | undefined) ?? null, props = o.children.filter((c) => c !== body() && !(c as THREE.Light).isLight && c !== o.userData.body);
    f.born = 9; f.emerge = undefined; o.position.copy(f.target); o.scale.setScalar(f.size);
    const spot = f.target.clone().setY(0);
    this.riteFrom = { pos: this.camera.position.clone(), target: this.controls.target.clone() }; this.tween = null;
    this.nearest = this.controls.minDistance; this.lowest = this.controls.maxPolarAngle; this.controls.minDistance = 0; this.controls.maxPolarAngle = Math.PI; this.controls.enabled = false;
    this.rite = f.rite = new Summoning(type, height[type] * f.size, spot, { body, props, reveal: (y) => (o.userData.model as Creature | undefined)?.revealTo(y), roar: () => (o.userData.model as Creature | undefined)?.attack() }, (beat) => this.onRite?.(beat, type, faction, area));
    this.scene.add(this.rite.group);
  }
  /** Anyone standing between the camera and the rising god steps out of the picture. */
  private inShot(f: Fig) {
    const r = this.rite; if (!r || f.rite === r || r.closeness < .12) return false;
    const god = r.group.position, eye = this.shotFrom, dx = god.x - eye.x, dz = god.z - eye.z, len = Math.hypot(dx, dz), px = f.obj.position.x - eye.x, pz = f.obj.position.z - eye.z;
    const along = (px * dx + pz * dz) / len, off = Math.abs(px * dz - pz * dx) / len, wide = f.kind === 'goo' ? 1.5 : .45;
    return along > -1.5 && along < len - .5 && off < wide + .35 + r.tall * .27 * Math.max(.35, along / len);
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
    const p = this.toWorld(a), t1 = new THREE.Vector3(p.x, 0, p.z - 0.1);
    const dir = new THREE.Vector3(0, 0.72, 0.69).normalize(), d = this.saved.pos.distanceTo(this.saved.target) * 0.62;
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
  focus(a: AreaId) { const p = this.toWorld(a); this.controls.target.lerp(new THREE.Vector3(p.x, 0, p.z), 0.5); }

  private pointer(e: PointerEvent, click: boolean) {
    if (this.rite) return;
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
    if (click && unit && this.onUnit?.(unit)) return;
    this.hoverUnit = unit;
    if (!area && this.board && this.mapId) {
      const b = this.ray.intersectObject(this.board)[0];
      if (b) {
        area=areaAt(this.mapId,(b.point.x/W+.5)*800,(b.point.z/H+.5)*400);
      }
    }
    if (click) { if (area) this.onClick(area); return; }
    if (area !== this.hovered) { this.hovered = area; this.renderer.domElement.style.cursor = area ? 'pointer' : 'default'; }
    this.onHover(area, e.clientX, e.clientY);
  }

  private tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime, calm = this.reduced.matches;
    for (const [id, f] of this.figs) {
      const o = f.obj;
      if (f.dying) {
        // Killed: topple backwards, sink and fade
        f.death = (f.death ?? 0) + dt; const model = o.userData.model as Creature | undefined;
        model?.tick(dt);
        if (f.linger && f.death < f.linger + .5 && !calm) continue; // the model plays its own death first
        if (f.linger) { f.death = f.linger; f.linger = 0; f.death = .31; }
        const k = Math.min(1, f.death / 0.3);
        o.children.forEach((c) => { if (c instanceof THREE.Mesh && c.geometry === plane) c.rotation.x = -k * Math.PI / 2; });
        if (f.death > 0.3) { o.position.y -= dt * 0.6; o.scale.multiplyScalar(1 - dt * 3); }
        if (f.death > 0.8 || calm) { this.scene.remove(o); this.figs.delete(id); }
        continue;
      }
      if (f.rite && !f.rite.over) o.position.copy(f.target);
      else if (calm) { f.flight = undefined; o.position.copy(f.target); }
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
        o.position.lerp(f.target,Math.min(1,dt*12));
      }
      const lift = this.selected.has(id) ? 0.35 : this.hoverUnit === id ? 0.08 : 0;
      if (lift && !f.flight && f.born > 1) o.position.y = f.target.y + lift;
      const toCamera = Math.atan2(this.camera.position.x-o.position.x,this.camera.position.z-o.position.z);
      const model = o.userData.model as Creature | undefined;
      if (model) {
        if (!calm) model.tick(dt);
        // models turn to face their enemy in battle, otherwise the player
        const side = this.war?.area === f.area ? (id.startsWith(this.war.attacker) ? 1 : id.startsWith(this.war.defender) ? -1 : 0) : 0;
        const turn = toCamera + side * 0.95 - o.rotation.y;
        o.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, dt * 5);
      } else o.rotation.y = toCamera;
      o.rotation.z = this.selected.has(id) && !calm ? Math.sin(t * Math.PI * 1.2) * 0.035 : 0;
      const want = this.inShot(f) ? .001 : FIG * f.size * (this.hoverUnit === id ? 1.06 : 1);
      const sc = o.scale.x + (want - o.scale.x) * Math.min(1, dt * 8); o.scale.setScalar(sc);
    }
    for (const o of this.ghosts.children) {
      const gd = o.userData.ghost as { preview: boolean; phase: number };
      o.rotation.y = Math.atan2(this.camera.position.x-o.position.x,this.camera.position.z-o.position.z);
      const pulse = calm ? 0 : Math.sin(t * 3 + gd.phase);
      o.position.y = 0.04 + (calm ? 0 : 0.05 + pulse * 0.04);
      o.traverse(c=>{ const m=(c as THREE.Mesh).material as THREE.MeshBasicMaterial|undefined; if (m?.userData?.ghost) m.opacity = m.userData.ring ? 0.55 + pulse * 0.35 : (gd.preview ? 0.6 : 0.8) + pulse * 0.1; });
    }
    for (const [area, g] of this.gates) {
      if (!calm) g.userData.portal.uniforms.time.value = t;
      if (g.userData.born !== undefined && g.userData.born < 0.5) { g.userData.born += dt; const k = g.userData.born / 0.5; g.scale.setScalar(k < 0.7 ? k / 0.7 * 1.1 : 1.1 - (k - 0.7) / 0.3 * 0.1); }
      else g.scale.setScalar(1);
      // controlled Gates breathe sparks in the controller's colour
      if (!calm && g.userData.color && this.sparks.filter((p) => p.gate === area).length < 12 && Math.random() < dt * 8) {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ color: g.userData.color, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.scale.setScalar(0.07); sp.position.copy(g.position).add(new THREE.Vector3((Math.random() - 0.5) * 0.9, 0.1, (Math.random() - 0.5) * 0.9));
        this.scene.add(sp); this.sparks.push({ gate: area, obj: sp, t: 0 });
      }
    }
    for (const p of this.sparks) { p.t += dt; p.obj.position.y += dt * 0.55; (p.obj.material as THREE.SpriteMaterial).opacity = Math.max(0, 0.9 - p.t / 1.6); }
    for (const p of this.sparks.filter((q) => q.t > 1.6 || !this.gates.has(q.gate))) { this.scene.remove(p.obj); p.obj.material.dispose(); }
    this.sparks = this.sparks.filter((q) => q.t <= 1.6 && this.gates.has(q.gate));
    for (const w of this.shock) { w.t += dt; w.obj.scale.setScalar(1 + w.t * 3); (w.obj.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 - w.t * 1.8); }
    for (const w of this.shock.filter((q) => q.t > 0.5)) this.scene.remove(w.obj);
    this.shock = this.shock.filter((q) => q.t <= 0.5);
    this.candles.tick(dt, t, calm); if (!calm) writhe(t);
    const mood = MOODS[this.candles.mood], room = 1 - 0.68 * this.candles.blaze;
    this.key.intensity = mood.key[1] * room; this.rim.intensity = mood.rim[1] * room; this.sky.intensity = mood.sky[2] * room;
    if (this.mist && !calm) ((this.mist.material as THREE.MeshBasicMaterial).map!).offset.x = t * 0.004;
    this.panCamera(dt);
    if (this.tween) {
      const tw = this.tween; tw.t += dt; const k = Math.min(1, tw.t / tw.dur), e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.controls.target.lerpVectors(tw.t0, tw.t1, e); this.camera.position.lerpVectors(tw.p0, tw.p1, e);
      if (k >= 1) this.tween = null;
    }
    this.puffs = this.puffs.filter((p) => p.tick(dt)); this.strikes = this.strikes.filter((x) => x(dt));
    if (this.rite) {
      const r = this.rite; r.tick(dt);
      const k = r.closeness, base = this.riteFrom!, tall = r.tall, spot = r.group.position, a = -.42 + .11 * r.t, reach = tall * 1.55 + 3.1;
      // come down low, look up at it, and drift around while it rises
      const eye = new THREE.Vector3(spot.x + Math.sin(a) * reach, 1.15 + tall * .3, spot.z + Math.cos(a) * reach), look = new THREE.Vector3(spot.x, tall * .5, spot.z); this.shotFrom.copy(eye);
      this.camera.position.lerpVectors(base.pos, eye, k); this.controls.target.lerpVectors(base.target, look, k);
      if (r.shake > .001) { const n = (s: number) => Math.sin(t * 61 + s) * Math.sin(t * 37 + s * 2.3) * r.shake; this.camera.position.x += n(1); this.camera.position.y += n(5); this.controls.target.y += n(9) * .5; }
      if (r.over) { r.dispose(); this.rite = null; this.controls.enabled = true; this.controls.minDistance = this.nearest; this.controls.maxPolarAngle = this.lowest; }
    }
    if (this.punch > 0) { this.punch = Math.max(0, this.punch - dt / 0.4); this.camera.fov = 38 - 3 * Math.sin(this.punch * Math.PI); this.camera.updateProjectionMatrix(); }
    this.controls.update();
    this.renderer.render(this.scene, this.camera); this.paintRoutes();
    this.onFrame?.();
  }
}

