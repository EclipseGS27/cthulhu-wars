// 3D tabletop: board, Gates, miniatures. Purely a view of the engine state.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FACTIONS, UNIT_DEFS, type FactionId, type UnitType } from '../src/engine/data';
import { MAPS, type AreaId, type MapId } from '../src/engine/map';
import type { GameState } from '../src/engine/types';
import board4 from '../reference/tts-assets/images/386_4_Player_Board_A.jpeg'; // dev art, private
import board3 from '../reference/tts-assets/images/385_3_Player_Board.jpeg';

const BOARD_IMG: Record<MapId, string> = { '3p': board3, '4p': board4 };
const W = 30, H = 30 * 1497 / 3000;
const FIG = 1.7; // miniature scale
// Area anchors in board pixels (3000 x 1497).
export const ANCHOR: Record<AreaId, [number, number]> = {
  NorthPacific: [230, 600], ArcticOcean: [1369, 250], NorthAtlantic: [1250, 760], SouthAtlantic: [1580, 1130],
  SouthPacific: [1020, 1280], IndianOcean: [2738, 1120], NorthAmerica: [760, 520], SouthAmerica: [1040, 1080],
  Australia: [290, 1150], Antarctica: [1759, 1400], Scandinavia: [2085, 300], Europe: [1720, 470],
  NorthAsia: [2546, 370], SouthAsia: [2749, 600], Arabia: [2406, 700], WestAfrica: [1847, 860], EastAfrica: [2155, 1090],
  Asia: [2580, 560], Africa: [1900, 980],
};
const toWorld = (a: AreaId) => { const [x, y] = ANCHOR[a]; return new THREE.Vector3((x / 3000 - 0.5) * W, 0, (y / 1497 - 0.5) * H); };

// ------------------------------------------------------------ miniatures (placeholder sculpts from primitives)

const geo = {
  robe: new THREE.ConeGeometry(0.13, 0.32, 10), head: new THREE.SphereGeometry(0.07, 12, 10),
  blob: new THREE.IcosahedronGeometry(0.2, 1), body: new THREE.CapsuleGeometry(0.11, 0.22, 4, 10),
  tent: new THREE.ConeGeometry(0.035, 0.28, 6), wing: new THREE.ConeGeometry(0.12, 0.42, 3),
  base: new THREE.CylinderGeometry(0.16, 0.18, 0.04, 20), bigBase: new THREE.CylinderGeometry(0.42, 0.46, 0.06, 32),
  disk: new THREE.CylinderGeometry(0.16, 0.16, 0.04, 6), crown: new THREE.TorusGeometry(0.1, 0.025, 6, 12),
  torus: new THREE.TorusGeometry(0.3, 0.05, 10, 32), ring: new THREE.RingGeometry(0.75, 0.95, 48),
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

function sculpt(type: UnitType, f: FactionId): THREE.Group {
  const c = FACTIONS[f].color, m = mat(c), dark = mat('#1a1a1f', 0, 0.8), glow = mat(c, 0.6);
  const g = new THREE.Group();
  const goo = UNIT_DEFS[type].kind === 'goo';
  g.add(part(goo ? geo.bigBase : geo.base, dark, 0, 0.02));
  switch (type) {
    case 'Acolyte': g.add(part(geo.robe, m, 0, 0.2), part(geo.head, dark, 0, 0.38)); break;
    case 'DeepOne': case 'Ghoul': g.add(part(geo.body, m, 0, 0.24, 0, 1, 0.35), part(geo.head, m, 0, 0.42, 0.08, 1.2)); break;
    case 'Shoggoth': case 'Fungi': g.add(part(geo.blob, m, 0, 0.22, 0, 1.1), part(geo.blob, glow, 0.08, 0.36, 0.05, 0.45)); break;
    case 'Starspawn': case 'DarkYoung':
      g.add(part(geo.body, m, 0, 0.34, 0, 1.4));
      for (let i = 0; i < 4; i++) g.add(part(geo.tent, m, Math.cos(i * 1.57) * 0.12, 0.14, Math.sin(i * 1.57) * 0.12, 1, Math.PI, 0));
      break;
    case 'Nightgaunt': case 'Byakhee':
      g.add(part(geo.body, m, 0, 0.3, 0, 0.9), part(geo.wing, m, 0.16, 0.4, 0, 1, 0, -1.1), part(geo.wing, m, -0.16, 0.4, 0, 1, 0, 1.1)); break;
    case 'FlyingPolyp': g.add(part(geo.blob, m, 0, 0.36, 0, 0.9), part(geo.tent, glow, 0, 0.12, 0, 1.2, Math.PI)); break;
    case 'HuntingHorror': g.add(part(geo.body, m, 0, 0.3, 0, 1.1, 0, 1.4), part(geo.wing, m, 0, 0.42, 0, 1.2, 0, 0)); break;
    case 'Undead': g.add(part(geo.body, mat('#c9c2a8'), 0, 0.24, 0, 0.9), part(geo.head, m, 0, 0.42)); break;
    default: { // Great Old Ones
      const s = type === 'KingInYellow' ? 0.85 : 1.6;
      g.add(part(geo.body, m, 0, 0.5 * s, 0, 1.9 * s));
      g.add(part(geo.head, glow, 0, 0.98 * s, 0.06, 2.2 * s));
      if (type === 'Cthulhu' || type === 'Hastur') g.add(part(geo.wing, m, 0.35 * s, 0.75 * s, -0.05, 1.6 * s, 0, -1.2), part(geo.wing, m, -0.35 * s, 0.75 * s, -0.05, 1.6 * s, 0, 1.2));
      if (type === 'Cthulhu' || type === 'ShubNiggurath') for (let i = 0; i < 6; i++) g.add(part(geo.tent, glow, Math.cos(i) * 0.22 * s, 0.85 * s, 0.12 * s + Math.sin(i) * 0.05, 1.3 * s, 0.4, 0));
      if (type === 'KingInYellow') g.add(part(geo.crown, mat('#ffd34d', 0.5), 0, 0.98, 0, 1, Math.PI / 2));
      if (type === 'Nyarlathotep') g.add(part(geo.robe, dark, 0, 0.35, 0, 2.4));
      const light = new THREE.PointLight(c, 3, 3); light.position.set(0, 1.2 * s, 0.3); g.add(light);
    }
  }
  return g;
}

// ------------------------------------------------------------ scene

interface Fig { obj: THREE.Group; target: THREE.Vector3; area: string; dying: boolean; flight?: { start: THREE.Vector3; elapsed:number } }

export class BoardScene {
  renderer: THREE.WebGLRenderer;
  scene = new THREE.Scene();
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  board!: THREE.Mesh;
  mapId: MapId | null = null;
  figs = new Map<string, Fig>();
  gates = new Map<string, THREE.Group>();
  marks = new Map<string, THREE.Mesh>();
  rings = new Map<string, THREE.Mesh>();
  ray = new THREE.Raycaster();
  hovered: AreaId | null = null;
  clock = new THREE.Clock();

  constructor(private el: HTMLElement, private onClick: (a: AreaId) => void, private onHover: (a: AreaId | null, x: number, y: number) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(this.renderer.domElement);
    this.overlay.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    el.appendChild(this.overlay);
    this.renderer.domElement.addEventListener('pointerleave',()=>{this.hovered=null;this.onHover(null,0,0);});

    this.scene.background = new THREE.Color('#07080b');
    this.scene.fog = new THREE.Fog('#07080b', 30, 70);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200);
    this.camera.position.set(0, 21, 15);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, minDistance: 6, maxDistance: 34, minPolarAngle: 0.15, maxPolarAngle: 1.15, screenSpacePanning: false });
    this.controls.target.set(0, 0, 0.8);

    this.scene.add(new THREE.HemisphereLight('#8aa0c0', '#1a1208', 0.7));
    const key = new THREE.DirectionalLight('#ffe2b8', 2.2);
    key.position.set(-10, 20, 8); key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -18, right: 18, top: 12, bottom: -12, near: 1, far: 60 });
    this.scene.add(key);
    const rim = new THREE.DirectionalLight('#57aeae', 0.8); rim.position.set(12, 8, -12); this.scene.add(rim);

    // table
    const table = new THREE.Mesh(new THREE.PlaneGeometry(120, 120), new THREE.MeshStandardMaterial({ color: '#081d20', roughness: 0.9 }));
    table.rotation.x = -Math.PI / 2; table.position.y = -0.06; table.receiveShadow = true; this.scene.add(table);

    const ro = new ResizeObserver(() => this.resize()); ro.observe(el);
    this.renderer.domElement.addEventListener('pointermove', (e) => this.pointer(e, false));
    let down = { x: 0, y: 0 };
    this.renderer.domElement.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY }; });
    this.renderer.domElement.addEventListener('pointerup', (e) => { if (Math.hypot(e.clientX - down.x, e.clientY - down.y) < 6) this.pointer(e, true); });
    this.renderer.setAnimationLoop(() => this.tick());
  }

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
    for (const m of moves) if (!hover || !picked.has(m.unit)) add(m.unit,m.to,false);
    if (hover) for (const id of picked) add(id,hover,true);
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
      const p=toWorld(a).project(this.camera);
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
  framed = false;
  resize() {
    const { clientWidth: w, clientHeight: h } = this.el;
    this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    if (!this.framed && w > 0) { // fit the whole board, tilted, leaving room for the HUD
      this.framed = true;
      const hfov = 2 * Math.atan(Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.aspect);
      const d = Math.max((W * 0.56) / Math.tan(hfov / 2), (H * 0.55) / Math.tan((this.camera.fov * Math.PI) / 360));
      this.camera.position.set(0, d * 0.86, d * 0.52 + 0.8);
      this.controls.maxDistance = d * 1.3;
    }
  }

  setMap(id: MapId) {
    if (this.mapId === id) return;
    this.mapId = id;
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
      r.rotation.x = -Math.PI / 2; r.position.copy(toWorld(a)).setY(0.02);
      this.scene.add(r); this.rings.set(a, r);
    }
  }

  /** highlight: area -> css color */
  sync(s: GameState, highlight: Map<string, string>) {
    this.setMap(s.map);
    // rings
    for (const [a, r] of this.rings) {
      const c = highlight.get(a) ?? (a === this.hovered ? '#ffffff' : null);
      const m = r.material as THREE.MeshBasicMaterial;
      m.opacity = c ? 0.75 : 0; if (c) m.color.set(c);
    }
    // gates
    const seenG = new Set<string>();
    for (const g of s.gates) {
      seenG.add(g.area);
      let o = this.gates.get(g.area);
      if (!o) {
        o = new THREE.Group(); o.add(part(geo.torus, mat('#888'), 0, 0.06, 0, 1, Math.PI / 2));
        o.position.copy(toWorld(g.area)); this.scene.add(o); this.gates.set(g.area, o);
      }
      const col = g.controller ? FACTIONS[s.units[g.controller].faction].color : '#777';
      (o.children[0] as THREE.Mesh).material = mat(col, g.controller ? 0.7 : 0);
    }
    for (const [a, o] of this.gates) if (!seenG.has(a)) { this.scene.remove(o); this.gates.delete(a); }
    // desecration markers
    for (const a of s.desecrated) if (!this.marks.has(a)) {
      const m = part(geo.disk, mat('#e0b31b', 0.4), 0, 0, 0, 1.6); m.position.copy(toWorld(a)).add(new THREE.Vector3(0.55, 0.03, -0.35));
      this.scene.add(m); this.marks.set(a, m);
    }
    for (const [a, m] of this.marks) if (!s.desecrated.includes(a as AreaId)) { this.scene.remove(m); this.marks.delete(a); }
    // units
    const live = new Set<string>();
    const byArea = new Map<string, string[]>();
    for (const u of Object.values(s.units)) if (u.loc in ANCHOR) (byArea.get(u.loc) ?? byArea.set(u.loc, []).get(u.loc)!).push(u.id);
    for (const [area, ids] of byArea) {
      // GOOs first in the middle, then a spiral grouped by faction
      ids.sort((x, y) => Number(UNIT_DEFS[s.units[y].type].kind === 'goo') - Number(UNIT_DEFS[s.units[x].type].kind === 'goo') || s.units[x].faction.localeCompare(s.units[y].faction) || x.localeCompare(y));
      const c = toWorld(area as AreaId);
      ids.forEach((id, i) => {
        live.add(id);
        const r = i === 0 ? 0 : 0.42 + 0.3 * Math.sqrt(i), t = i * 2.4;
        const pos = new THREE.Vector3(c.x + Math.cos(t) * r, 0, c.z + Math.sin(t) * r * 0.8);
        let f = this.figs.get(id);
        if (!f) {
          const u = s.units[id];
          const obj = sculpt(u.type, u.faction); obj.position.copy(pos); obj.scale.setScalar(0.01);
          obj.userData.area = area;
          this.scene.add(obj); f = { obj, target: pos, area, dying: false }; this.figs.set(id, f);
        }
        if (f.area!==area) f.flight={start:f.obj.position.clone(),elapsed:0};
        f.target = pos; f.area = area; f.dying = false; f.obj.userData.area = area;
      });
    }
    for (const [id, f] of this.figs) if (!live.has(id)) f.dying = true;
  }

  focus(a: AreaId) { const p = toWorld(a); this.controls.target.lerp(new THREE.Vector3(p.x, 0, p.z), 0.5); }

  private pointer(e: PointerEvent, click: boolean) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    let area: AreaId | null = null;
    const hit = this.ray.intersectObjects([...this.figs.values()].map((f) => f.obj), true)[0];
    if (hit) { let o: THREE.Object3D | null = hit.object; while (o && !o.userData.area) o = o.parent; area = (o?.userData.area as AreaId) ?? null; }
    if (!area && this.board && this.mapId) {
      const b = this.ray.intersectObject(this.board)[0];
      if (b) {
        let best = Infinity;
        for (const a of MAPS[this.mapId].areas) { const d = toWorld(a).distanceTo(new THREE.Vector3(b.point.x, 0, b.point.z)); if (d < best) { best = d; area = a; } }
        if (best > 4) area = null;
      }
    }
    if (click) { if (area) this.onClick(area); return; }
    if (area !== this.hovered) { this.hovered = area; this.renderer.domElement.style.cursor = area ? 'pointer' : 'default'; }
    this.onHover(area, e.clientX, e.clientY);
  }

  private tick() {
    const dt = Math.min(this.clock.getDelta(), 0.05), t = this.clock.elapsedTime;
    for (const [id, f] of this.figs) {
      const o = f.obj;
      if (f.dying) {
        o.scale.multiplyScalar(1 - dt * 6); o.position.y -= dt * 0.5;
        if (o.scale.x < 0.03) { this.scene.remove(o); this.figs.delete(id); }
        continue;
      }
      if (this.reduced.matches) {
        f.flight=undefined;
        o.position.copy(f.target);
      } else if (f.flight) {
        const step=Math.min(1,(f.flight.elapsed+=dt)/.34);
        const progress=step*step*(3-2*step);
        const start=f.flight.start;
        o.position.lerpVectors(start,f.target,progress);
        const arc=4*progress*(1-progress);
        o.position.y+=arc*1.2;
        o.position.x+=(f.target.z-start.z)*arc*.12;
        o.position.z-=(f.target.x-start.x)*arc*.12;
        if(step===1) f.flight=undefined;
      } else {
        o.position.lerp(f.target,Math.min(1,dt*12));
      }
      if(this.selected.has(id)) o.position.y=.35;
      const sc = o.scale.x + (FIG - o.scale.x) * Math.min(1, dt * 8); o.scale.setScalar(sc);
    }
    if (!this.reduced.matches) for (const g of this.gates.values()) g.rotation.y = t * 0.4;
    this.controls.update();
    this.renderer.render(this.scene, this.camera); this.paintRoutes();
  }
}

