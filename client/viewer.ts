// The model viewer: every figure in the game on a turntable, with its animations and its numbers.
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { FACTIONS, UNIT_DEFS, type FactionId, type UnitType } from '../src/engine/data';
import { UNIT_COMBAT_TEXT, face } from './cards';
import { height } from './formation';
import { seal } from './seals';
import { withModel, type Creature } from './models';
import { play } from './audio';

const roster = (f: FactionId): UnitType[] => [...new Set<UnitType>([...FACTIONS[f].units.filter((t) => UNIT_DEFS[t].kind !== 'cultist'), 'Acolyte', 'HighPriest'])];

/** Opens over whatever is on screen. `busy(true)` lets the caller rest its own 3D view meanwhile. */
export function openViewer(ids: FactionId[], colour: (f: FactionId) => string, busy: (on: boolean) => void, first?: { f: FactionId; t: UnitType }) {
  document.querySelector('dialog.viewer')?.remove();
  const d = document.createElement('dialog'); d.className = 'folio viewer'; d.setAttribute('aria-label', 'Model viewer');
  let f = first?.f ?? ids[0], t = first?.t ?? roster(f)[0], live: Creature | null = null, ask = 0, spin = true;
  d.innerHTML = `<header><b>Models</b><button data-v="close">Close</button></header><div class="vBody"><nav></nav><div class="vStage"><canvas></canvas><div class="vText"></div>
    <div class="vBar"><button class="plaque" data-v="attack">Attack</button><button class="plaque" data-v="hurt">Hit</button><button class="plaque" data-v="death">Death</button><button class="plaque" data-v="spin" aria-pressed="true">Turntable</button></div><p class="vHint">Drag to turn · scroll to zoom · middle-drag to pan</p></div></div>`;
  document.body.append(d); busy(true); d.showModal();
  const canvas = d.querySelector('canvas')!, stage = d.querySelector<HTMLElement>('.vStage')!, nav = d.querySelector('nav')!;
  const gl = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); gl.shadowMap.enabled = true; gl.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, .1, 60), controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true; controls.maxPolarAngle = 1.6; controls.mouseButtons = { LEFT: THREE.MOUSE.ROTATE, MIDDLE: THREE.MOUSE.PAN, RIGHT: THREE.MOUSE.ROTATE };
  const key = new THREE.DirectionalLight('#ffe2b8', 3); key.position.set(-4, 7, 6); key.castShadow = true; key.shadow.mapSize.setScalar(1024); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 5, bottom: -2 });
  const rim = new THREE.DirectionalLight('#7fd6d0', 2); rim.position.set(5, 4, -6);
  scene.add(key, rim, new THREE.HemisphereLight('#a8b8d0', '#2a1c10', 1.3));
  const floor = new THREE.Mesh(new THREE.CylinderGeometry(1, 1.06, .08, 64), new THREE.MeshStandardMaterial({ color: '#17140f', roughness: .8 })); floor.position.y = -.04; floor.receiveShadow = true;
  const table = new THREE.Group(); table.add(floor); scene.add(table);
  const clear = () => { if (live) { table.remove(live.root); live.dispose(); live = null; } };
  const words = () => {
    const u = UNIT_DEFS[t]; d.style.setProperty('--c', colour(f));
    d.querySelector('.vText')!.innerHTML = `<h2>${u.name}</h2><p>${FACTIONS[f].name} · ${u.kind === 'goo' ? 'Great Old One' : u.kind === 'monster' ? 'Monster' : 'Cultist'} · Cost ${u.cost}</p><p>${u.kind === 'cultist' ? 'Combat: 0' : UNIT_COMBAT_TEXT[t] ?? (u.combat ? `Combat: ${u.combat}` : '')}</p>`;
    nav.innerHTML = ids.map((x) => `<section style="--c:${colour(x)}"><h3>${seal(x)}${FACTIONS[x].name}</h3><div>${roster(x).map((k) => `<button data-u="${x}:${k}" class="${x === f && k === t ? 'on' : ''}" title="${UNIT_DEFS[k].name}"><img loading="lazy" src="./units/${face(x, k)}.webp" alt="${UNIT_DEFS[k].name}"></button>`).join('')}</div></section>`).join('');
  };
  const show = (frame = true) => {
    clear(); const mine = ++ask, tall = height[t];
    withModel(face(f, t), tall, FACTIONS[f].color, (c) => { if (mine !== ask || !d.isConnected) return c.dispose(); live = c; table.add(c.root); });
    floor.scale.set(tall * .5, 1, tall * .5);
    if (frame) { controls.target.set(0, tall * .5, 0); camera.position.set(tall * .35, tall * .72, tall * 2.75); controls.minDistance = tall * .7; controls.maxDistance = tall * 5; table.rotation.y = 0; }
  };
  const size = () => { const w = stage.clientWidth, h = stage.clientHeight; gl.setPixelRatio(Math.min(devicePixelRatio, 2)); gl.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const watch = new ResizeObserver(size); watch.observe(stage); size(); words(); show();
  const clock = new THREE.Clock();
  gl.setAnimationLoop(() => { const dt = Math.min(.05, clock.getDelta()); live?.tick(dt); if (spin) table.rotation.y += dt * .35; controls.update(); gl.render(scene, camera); });
  let rise = 0;
  d.addEventListener('click', (e) => {
    const el = e.target as HTMLElement, u = el.closest<HTMLElement>('[data-u]')?.dataset.u, v = el.closest<HTMLElement>('[data-v]')?.dataset.v;
    if (u) { [f, t] = u.split(':') as [FactionId, UnitType]; clearTimeout(rise); play('select', .6); const top = nav.scrollTop; words(); nav.scrollTop = top; show(); }
    if (v === 'close') d.close();
    if (v === 'attack') live?.attack();
    if (v === 'hurt') live?.struck(1);
    if (v === 'death' && live) { const long = live.die(); clearTimeout(rise); rise = window.setTimeout(() => show(false), long * 1000 + 900); }
    if (v === 'spin') { spin = !spin; el.closest('button')!.setAttribute('aria-pressed', String(spin)); }
  });
  d.onclose = () => { clearTimeout(rise); ask++; watch.disconnect(); gl.setAnimationLoop(null); clear(); controls.dispose(); gl.dispose(); gl.forceContextLoss(); d.remove(); busy(false); };
}
