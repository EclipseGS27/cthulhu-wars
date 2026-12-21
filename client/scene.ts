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
const FIG = 1; // standee scale
import {zone,formation,height,areaAt} from './formation';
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

function sculpt(type: UnitType, f: FactionId): THREE.Group {
  const c = FACTIONS[f].color;
  const goo = UNIT_DEFS[type].kind === 'goo';
  const g = new THREE.Group();
  const baseScale = Math.min(1.78,.52+height[type]*.4);
  g.add(part(geo.base, mat('#141217', 0, 0.8), 0, 0.02, 0, baseScale));
  const rim = part(new THREE.TorusGeometry(0.17, 0.018, 8, 32), mat(c, 0.8), 0, 0.045, 0, baseScale, Math.PI / 2); rim.castShadow = false; g.add(rim);
  const name = type === 'Acolyte' ? `${f}-Acolyte` : type;
  const t = tex(name);
  const h = height[type];
  const m = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide }); // painted art is shown unlit
  const card = new THREE.Mesh(plane, m);
  card.castShadow = true;
  const fit = () => { const img = t.image as { width: number; height: number } | undefined; if (img?.width) card.scale.set(h * img.width / img.height, h, 1); };
  card.scale.set(h * 0.65, h, 1); fit(); if (!t.userData.ready) card.onBeforeRender=()=>{ if(t.image){fit();card.onBeforeRender=()=>{};} };
  card.position.y = 0.04;
  g.add(card);
  if (goo) { const light = new THREE.PointLight(c, 4, 3.5); light.position.set(0, h * 0.6, 0.6); g.add(light); }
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
    this.controls.target.set(0, 0, 1.9); // board sits above the action dock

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
        this.scene.add(o); this.gates.set(g.area, o);
      }
      o.position.copy(this.toWorld(g.area));
      const col = g.controller ? FACTIONS[s.units[g.controller].faction].color : '#777';
      (o.children[0] as THREE.Mesh).material = mat(col, g.controller ? 0.7 : 0);
    }
    for (const [a, o] of this.gates) if (!seenG.has(a)) { this.scene.remove(o); this.gates.delete(a); }
    // desecration markers
    for (const a of s.desecrated) if (!this.marks.has(a)) {
      const m = part(geo.disk, mat('#e0b31b', 0.4), 0, 0, 0, 1.6); m.position.copy(this.toWorld(a)).add(new THREE.Vector3(0.55, 0.03, -0.35));
      this.scene.add(m); this.marks.set(a, m);
    }
    for (const [a, m] of this.marks) if (!s.desecrated.includes(a as AreaId)) { this.scene.remove(m); this.marks.delete(a); }
    // units
    const live = new Set<string>();
    const byArea = new Map<string, string[]>();
    for (const u of Object.values(s.units)) if (isArea(u.loc)) (byArea.get(u.loc) ?? byArea.set(u.loc, []).get(u.loc)!).push(u.id);
    for (const [area, ids] of byArea) {
      const gate=s.gates.find(g=>g.area===area);
      ids.sort((x,y)=>height[s.units[y].type]-height[s.units[x].type] ||
        s.units[x].faction.localeCompare(s.units[y].faction) || x.localeCompare(y));
      const slots=formation(s.map,area as AreaId,ids.length-(gate?.controller?1:0),!!gate);
      let index=0;
      ids.forEach(id=>{
        live.add(id);
        const pos=gate?.controller===id?this.toWorld(area as AreaId):point(...slots[index++]);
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

  private goal: THREE.Vector3 | null = null;
  onFrame: (() => void) | null = null;
  /** Glide the camera (target and eye together) to an Area. */
  flyTo(a: AreaId) { if (!this.mapId) return; const p = this.toWorld(a); this.goal = new THREE.Vector3(p.x, 0, p.z + 0.6); }
  /** Screen position of an Area's label anchor (lower edge of its zone, clear of the standees). */
  labelAt(a: AreaId) {
    const [x, y, , h] = zone(this.mapId!, a);
    const p = point(x, y + h * 0.95 + 5); p.y = 0.05; p.project(this.camera);
    const r = this.renderer.domElement.getBoundingClientRect();
    return { x: ((p.x + 1) / 2) * r.width + r.left, y: ((1 - p.y) / 2) * r.height + r.top, visible: p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.05 };
  }
  focus(a: AreaId) { const p = this.toWorld(a); this.controls.target.lerp(new THREE.Vector3(p.x, 0, p.z), 0.5); }

  private pointer(e: PointerEvent, click: boolean) {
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
    if (hit) { let o: THREE.Object3D | null = hit.object; while (o && !o.userData.area) o = o.parent; area = (o?.userData.area as AreaId) ?? null; }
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
      o.rotation.y = Math.atan2(this.camera.position.x-o.position.x,this.camera.position.z-o.position.z);
      const sc = o.scale.x + (FIG - o.scale.x) * Math.min(1, dt * 8); o.scale.setScalar(sc);
    }
    if (!this.reduced.matches) for (const g of this.gates.values()) g.rotation.y = t * 0.4;
    if (this.goal) {
      const step = this.goal.clone().sub(this.controls.target).multiplyScalar(Math.min(1, dt * 3.2));
      this.controls.target.add(step); this.camera.position.add(step);
      if (step.lengthSq() < 1e-6) this.goal = null;
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera); this.paintRoutes();
    this.onFrame?.();
  }
}

