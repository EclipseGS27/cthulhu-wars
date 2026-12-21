import {showRoll} from './dice';
import {glyph,medal,actionMark} from './insignia';
import {guide,held,ledger,patron,portrait} from './ledger';
import { codex } from './codex';
import { play, audioSettings, setAudio } from './audio';
import { moments } from './fx';
import { seal } from "./seals";
// Game client: 3D board + HUD over the rules engine (hotseat for now; the server will slot in at apply()).
import { activePrompt, apply, combatOf, createGame, M, preOptions, type Command } from '../src/engine/engine';
import { FACTIONS, UNIT_DEFS, type FactionId, type SpellbookId, type UnitType } from '../src/engine/data';
import { AREAS, isArea, within, type AreaId } from '../src/engine/map';
import type { GameState, Prompt, Unit } from '../src/engine/types';
import { BoardScene } from './scene';

const BOOK: Record<SpellbookId, string> = {
  Devolve: 'Between any Actions, turn your Acolytes into Deep Ones.', Absorb: 'Pre-Battle: a Shoggoth eats your Units for +3 dice each.',
  Regenerate: 'Starspawn take 2 results; only 2 Kills destroy one.', Submerge: 'Cthulhu dives with his army and rises anywhere.',
  Dreams: '2 Power: an enemy Acolyte becomes yours.', YhaNthlei: '+1 Power per enemy Gate in the Ocean while Cthulhu lives.',
  Abduct: 'Pre-Battle: each Nightgaunt you sacrifice takes an enemy with it.', Invisibility: 'Pre-Battle: each Polyp removes a Unit from the fight.',
  SeekAndDestroy: 'Pre-Battle: Hunting Horrors fly in from anywhere.', Madness: 'You decide where Pained Units flee, in every battle.',
  Emissary: 'Nyarlathotep cannot be Killed unless a Great Old One fights him.', ThousandForms: 'Roll a die: enemies pay that much Power, or you gain it.',
  Frenzy: 'Your Cultists roll 1 die in Battle.', Necrophagy: 'After any Battle, Ghouls feast: +1 Pain to both sides each.',
  Ghroth: '2 Power: roll vs Areas with Fungi; enemies lose Acolytes.', RedSign: 'Dark Young give Power and hold Gates.',
  BloodSacrifice: 'Doom phase: sacrifice a Cultist for an Elder Sign.', ThousandYoung: 'With Shub-Niggurath in play, Monsters cost 1 less.',
  Passion: '+1 Power when an enemy Action takes your Cultists.', Zingaya: '1 Power: an enemy Acolyte beside your Undead rises as Undead.',
  Shriek: '1 Power: all chosen Byakhee fly to one Area.', ScreamingDead: '1 Power: the King and his Undead march, then act again.',
  HeWhoMustNotBeNamed: '1 Power: Hastur appears beside any Cultist, then act again.', ThirdEye: 'With Hastur in play, Desecrate costs 1 and grants an Elder Sign.',
};
const PHASE: Record<string, string> = { first: 'Choosing first player', doom: 'Doom phase', action: 'Action phase', over: 'Game over' };

// ---------------------------------------------------------------- state

const SAVE = 'cw-client-v1';
let s: GameState | null = null;
let history: GameState[] = [];
const ui = {
  sel: null as AreaId | null, err: '', moving: false, picked: new Set<string>(), moves: [] as { unit: string; to: AreaId }[],
  setup: new Set<FactionId>(['GC', 'CC', 'BG', 'YS']), chron: false, peek: false, assign: {} as Record<string, string>, retreat: {} as Record<string, AreaId>,
  confirmNew: false, menu: false, path: false,
};
function save() { try { localStorage.setItem(SAVE, JSON.stringify({ s, history: history.slice(-60) })); } catch { /* no storage */ } }
function load() { try { const d = JSON.parse(localStorage.getItem(SAVE) ?? 'null'); if (d?.s) { s = d.s; history = d.history ?? []; } } catch { /* ignore */ } }

function send(f: FactionId, cmd: Command) {
  const r = apply(s!, f, cmd);
  if (!r.ok) { ui.err = r.error; play('error'); return render(); }
  const next=activePrompt(r.state); ui.confirmNew=false;
  if(!next || !('faction' in next) || next.faction!==f) ui.sel=null;
  const newRoll=r.state.lastRoll?.sequence!==s!.lastRoll?.sequence;
  history.push(s!); s = r.state;
  Object.assign(ui, { err: '', moving: false, moves: [], assign: {}, retreat: {}, peek: false });
  ui.picked.clear();
  save(); render();
  if(newRoll && s.lastRoll){ play('dice'); showRoll(s.lastRoll); }
  announce(history[history.length-1], s);
  moments(history[history.length-1], s, (a) => scene.flyTo(a));
}

// Phase and hand-off banner: new turn (with the Power gathered), Doom phase, and whose decision it is now.
let bannerTimer = 0;
function announce(prev: GameState, cur: GameState) {
  const lines: string[] = [];
  if (cur.turn !== prev.turn) {
    lines.push(`<b>Turn ${cur.turn}</b> · Power gathered: ${cur.seats.map((x) => `<span style="color:${C(x)}">${FACTIONS[x].name} ${cur.f[x].power}</span>`).join(' · ')}`);
  }
  if (cur.phase === 'doom' && prev.phase !== 'doom') lines.push(`<b>Doom phase</b> · ${cur.seats.map((x) => `${FACTIONS[x].name} +${cur.f[x].doom - prev.f[x].doom} Doom`).join(' · ')}`);
  const a = activePrompt(prev), b = activePrompt(cur);
  const af = a && 'faction' in a ? a.faction : null, bf = b && 'faction' in b ? b.faction : null;
  if (bf && bf !== af) lines.push(`<span style="color:${C(bf)}">${FACTIONS[bf].name}</span> to decide`);
  if (!lines.length) return;
  let el = document.getElementById('banner');
  if (!el) { el = document.createElement('div'); el.id = 'banner'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.innerHTML = lines.map((l) => `<div>${l}</div>`).join('');
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = window.setTimeout(() => el!.classList.remove('show'), 2600);
}
const legal = (f: FactionId, cmd: Command) => apply(s!, f, cmd).ok;

// ---------------------------------------------------------------- helpers

let H: (() => void)[] = [];
const pl = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const esc = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const on = (fn: () => void) => `data-h="${H.push(fn) - 1}"`;
const B = (label: string, fn: () => void, cls = '', sub = '') => `<button class="${cls}" ${on(fn)}>${label}${sub}</button>`;
const card = (t: string, s1: string, cost: number | string | null, fn: () => void, cls = '', image = '') =>
  B(`${image || (actionMark(t)==="gate"?medal("build"):glyph(actionMark(t)))}<span class="t">${esc(t)}</span>${s1 ? `<span class="s">${esc(s1)}</span>` : ''}${cost !== null ? `<span class="cost">${typeof cost==='number'?cost+' Power':cost}</span>` : ''}`, fn, `card ${cls}`);
const C = (f: FactionId) => ({GC:'#7bdfae',CC:'#89bcff',BG:'#ff9283',YS:'#f6ce60'})[f];
const unitsAt = (a: string, f?: FactionId) => Object.values(s!.units).filter((u) => u.loc === a && (!f || u.faction === f));
const mapUnits = (f: FactionId) => Object.values(s!.units).filter((u) => u.faction === f && isArea(u.loc));
const name = (u: Unit) => UNIT_DEFS[u.type].name + (s!.gates.some((g) => g.controller === u.id) ? ' (Gate)' : '');
const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value ?? '';

document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest('[data-h]') as HTMLElement | null;
  if (el) H[Number(el.dataset.h)]?.();
});

// ---------------------------------------------------------------- 3D

const tip = document.getElementById('tip')!;
const scene = new BoardScene(document.getElementById('stage')!, (a) => clickArea(a), (a, x, y) => {
  if (!s || !a) { tip.style.display = 'none'; if (s) updateBoard(); return; }
  const g = s.gates.find((q) => q.area === a);
  const rows = s.seats.map((f) => { const us = unitsAt(a, f); if (!us.length) return ''; const n = new Map<string, number>(); for (const u of us) n.set(UNIT_DEFS[u.type].name, (n.get(UNIT_DEFS[u.type].name) ?? 0) + 1); return `<div style="color:${C(f)}">${[...n].map(([k, v]) => `${v} ${esc(k)}`).join(', ')}</div>`; }).join('');
  tip.innerHTML = `<b>${AREAS[a].name}</b>${AREAS[a].ocean ? ' <span class="muted">Ocean</span>' : ''}<div class="muted">${g ? (g.controller ? `Gate of ${FACTIONS[s.units[g.controller].faction].name}` : 'Abandoned Gate') : 'No Gate'}${s.desecrated.includes(a) ? ' · Desecrated' : ''}</div>${rows}`;
  tip.style.display = 'block'; tip.style.left = `${Math.min(x+16, innerWidth-tip.offsetWidth-8)}px`; tip.style.top = `${Math.min(y+12, innerHeight-tip.offsetHeight-8)}px`;
  updateBoard();
});

function updateBoard() {
  if (!s) return;
  const hover = scene.hovered;
  const preview = ui.moving && hover && ui.picked.size && [...ui.picked].every(id=>reach(s!.units[id]).has(hover)) ? hover : null;
  scene.plan(s,ui.moving ? ui.picked : new Set(),ui.moves,preview);
  scene.sync(s,highlights());
}
function reach(u: Unit): Set<AreaId> {
  if (!isArea(u.loc)) return new Set();
  return u.faction === 'CC' ? within(M(s!), u.loc, 2) : new Set(M(s!).adj[u.loc] ?? []);
}
function highlights(): Map<string, string> {
  const h = new Map<string, string>();
  const p = s && activePrompt(s);
  if (!s || !p) return h;
  if (ui.sel) h.set(ui.sel, '#ffffff');
  if (ui.moving && ui.picked.size) {
    const sets = [...ui.picked].map((id) => reach(s!.units[id]));
    for (const a of sets[0] ?? []) if (sets.every((x) => x.has(a))) h.set(a, '#6fd08c');
  }
  for (const m of ui.moves) h.set(m.to, '#c9aa6e');
  if (p.kind === 'retreat' && s.battle) for (const a of retreatDests(p.side)) h.set(a, '#6fd08c');
  if (s.battle) h.set(s.battle.area, '#a3242b');
  return h;
}

function clickArea(a: AreaId) {
  if (!s) return;
  if (ui.moving && ui.picked.size) {
    const ok = [...ui.picked].every((id) => reach(s!.units[id]).has(a));
    ui.err = ""; if (ok) { for (const id of ui.picked) { ui.moves = ui.moves.filter((m) => m.unit !== id); ui.moves.push({ unit: id, to: a }); } ui.picked.clear(); return render(); }
    ui.err='Out of reach. Choose a marked Area or deselect the Unit.';
    return render();
  }
  ui.err='';
  ui.sel = a; ui.picked.clear(); render();
}

// ---------------------------------------------------------------- render

function render() {
  H = [];
  const hud = document.getElementById('hud')!;
  if (!s) { hud.innerHTML = setup(); return; }
  const p = activePrompt(s);
  tip.style.display='none';
  hud.innerHTML = topbar(p) + menu() + (ui.chron ? chronicle() : '') + objectives(p) + (p ? body(p) : '') + (p?.kind === 'action' ? endButton(p.faction as FactionId) : '');
  drawLabels();
  updateBoard();
}

document.addEventListener('keydown', e=>{
  if(document.querySelector('dialog[open]')||e.key!=='Escape'||!ui.moving) return;
  if(ui.picked.size) ui.picked.clear();
  else if(ui.moves.length) ui.moves.pop();
  else ui.moving=false;
  ui.err=''; render();
});

function setup() {
  const all: FactionId[] = ['GC', 'CC', 'BG', 'YS'];
  let hasSave = false; try { hasSave = !!localStorage.getItem(SAVE); } catch { /* ignore */ }
  const n = ui.setup.size;
  return `<div id="setup" style="background-image:linear-gradient(#0000 40%,#050809ee),radial-gradient(ellipse at 50% 45%,#0006,#000c 80%),url(./hud/keyart.webp)"><div class="mbox"><div class="edition">✦ &nbsp; THE DROWNED ATLAS &nbsp; ✦</div><h1>Cthulhu Wars</h1><div class="muted">Choose two to four factions for local play</div>
    <div class="pick">${all.map((f) => `<button class="${ui.setup.has(f) ? 'on' : ''}" aria-pressed="${ui.setup.has(f)}" style="--c:${C(f)}" ${on(() => { ui.setup.has(f) ? ui.setup.delete(f) : ui.setup.add(f); render(); })}>${portrait(f,patron[f])}${seal(f)}<span class="nm">${FACTIONS[f].name}</span><span class="muted">${{ GC: 'Destruction from the deep', CC: 'Opportunist of a thousand masks', BG: 'Fertile, entrenched, everywhere', YS: 'Nomad king of desecration' }[f]}</span></button>`).join('')}</div>
    <div class="muted">${n < 2 ? 'Pick at least two.' : n === 3 ? '3 factions: the 13-region Earth.' : '2 or 4 factions: the 17-region Earth.'}</div>
    <div class="row" style="justify-content:center;margin-top:14px">
      ${n >= 2 ? B(medal('sail')+'Begin game', () => { s = createGame(all.filter((f) => ui.setup.has(f)), Math.floor(Math.random() * 1e9)); history = []; save(); render(); }, 'main') : ''}
      ${hasSave ? B('Continue', () => { load(); render(); }) : ''}${B(medal('rules')+'How to play', () => openCodex(), 'ghost')}</div></div></div>`;
}

// The Codex: rules, faction pages, Spellbooks and FAQ, searchable. F1 or ? opens it.
function openCodex(tab = 'rules', q = '') {
  document.querySelector('dialog.codex')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'folio codex';
  dialog.setAttribute('aria-label', 'Codex');
  const draw = (focus = false) => {
    dialog.innerHTML = `<header><b>Codex</b><button class="cxclose">Close ×</button></header>` + codex(s, tab, q);
    dialog.querySelector<HTMLButtonElement>('.cxclose')!.onclick = () => dialog.close();
    dialog.querySelectorAll<HTMLElement>('[data-cx]').forEach((b) => { b.onclick = () => { tab = b.dataset.cx!; q = ''; draw(); }; });
    const inp = dialog.querySelector<HTMLInputElement>('#cxq')!;
    inp.oninput = () => { q = inp.value; draw(true); };
    if (focus) { const i = dialog.querySelector<HTMLInputElement>('#cxq')!; i.focus(); i.setSelectionRange(q.length, q.length); }
  };
  draw();
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'F1' || (e.key === '?' && !(e.target instanceof HTMLInputElement))) { e.preventDefault(); openCodex(); }
});

// Spellbook path of the faction whose decision it is: the six requirements as a live checklist.
function objectives(p: Prompt | undefined): string {
  const f = p?.faction as FactionId | null | undefined;
  if (!s || !f) return '';
  const st = s.f[f];
  const head = `<header ${on(() => { ui.path = !ui.path; render(); })} title="${ui.path ? 'Collapse' : 'Show the six Spellbook requirements'}"><b>${FACTIONS[f].name}</b><span>${st.spellbooks.length}/6 Spellbooks <i class="chev">${ui.path ? '▴' : '▾'}</i></span></header>`;
  if (!ui.path) return `<aside id="path" class="mini" style="--c:${C(f)}">${head}</aside>`;
  return `<aside id="path" style="--c:${C(f)}">${head}
    ${FACTIONS[f].reqs.map((r) => `<div class="req ${st.reqsMet.includes(r.id) ? 'done' : ''}"><i></i>${r.text}</div>`).join('')}
    <footer>All 6 are needed to win · <a href="#" data-path="${f}">Faction page</a></footer></aside>`;
}
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('[data-path]') as HTMLElement | null;
  if (a) { e.preventDefault(); openCodex(a.dataset.path!); }
});

function sheet(title:string,html:string,color:string) {
  const dialog=document.createElement('dialog');
  dialog.className='folio';
  dialog.style.setProperty('--c',color);
  dialog.innerHTML=`<header><b>${title}</b><button autofocus>Close ×</button></header>${html}`;
  dialog.setAttribute('aria-label',title);
  document.body.append(dialog);
  dialog.querySelector('button')!.onclick=()=>dialog.close();
  dialog.onclose=()=>dialog.remove();
  dialog.showModal();
}
function privateSigns(f:FactionId){
  sheet('Private handoff',`<section><h2>Pass to ${FACTIONS[f].name}</h2><p>Only this player should see the values. Close before passing the screen back.</p><button class="main">View my Elder Signs</button></section>`,C(f));
  const d=document.querySelector('dialog')!;
  d.querySelector('section button')!.addEventListener('click',()=>{
    d.querySelector('section')!.innerHTML=`<h2>${FACTIONS[f].name}</h2><p>${s!.f[f].elderSigns.map(v=>glyph('sign')+' '+v).join(' &nbsp; ')} · ${s!.f[f].elderSigns.reduce((a,b)=>a+b,0)} hidden Doom</p>`;
  });
  window.addEventListener('blur',()=>d.close(),{once:true});
}
function inspect(f:FactionId){
  const S=s!;
  const canReveal=S.phase!=='over' && S.f[f].elderSigns.length>0;
  const canDevolve=f==='GC' && activePrompt(S)?.kind==='action' && S.f[f].spellbooks.includes('Devolve') && mapUnits(f).some(u=>u.type==='Acolyte') && Object.values(S.units).some(u=>u.loc==='pool'&&u.type==='DeepOne');
  const controls=(canReveal?'<button data-reveal>Reveal Elder Signs</button>':'')+(canDevolve?'<button data-change>Devolve between Actions</button>':'');
  sheet('Faction reference · '+FACTIONS[f].name,ledger(S,f,BOOK)+(controls?'<footer class="responses">'+controls+'</footer>':''),C(f));
  const d=document.querySelector<HTMLDialogElement>('dialog[open]')!;
  d.querySelector('[data-reveal]')?.addEventListener('click',()=>{
    d.close();chooseAction(f,{type:'revealElderSigns'},'Reveal Elder Signs',0);
  });
  d.querySelector('[data-change]')?.addEventListener('click',()=>{
    d.close();chooseAction(f,{type:'devolve',units:[]},'Devolve',0);
  });
}
// Units off the board: submerged with Cthulhu, and enemy Cultists held captive by this faction.
function offmap(f: FactionId) {
  const all = Object.values(s!.units);
  const sub = all.filter((u) => u.faction === f && u.loc === 'submerged');
  const caps = all.filter((u) => u.loc === 'captured' && u.capturedBy === f);
  const bits = [sub.length ? `<span class="tray" title="Submerged: ${sub.map((u) => UNIT_DEFS[u.type].name).join(', ')}">Submerged · ${sub.length}</span>` : '',
    caps.length ? `<span class="tray" title="Captives return home at Gather Power and give you 1 Power each">Captives · ${caps.map((u) => `<i style="--c:${C(u.faction)}"></i>`).join('')}</span>` : ''].join('');
  return bits ? `<div class="trays">${bits}</div>` : '';
}
// Quick actions usable outside your own Action (Devolve may follow any player's Action).
function quick(f: FactionId) {
  const S = s!, p = activePrompt(S);
  if (f !== 'GC' || p?.kind !== 'action' || !S.f.GC.spellbooks.includes('Devolve')) return '';
  if (!Object.values(S.units).some((u) => u.faction === 'GC' && u.type === 'Acolyte' && isArea(u.loc)) || !Object.values(S.units).some((u) => u.faction === 'GC' && u.type === 'DeepOne' && u.loc === 'pool')) return '';
  return B(medal('Devolve') + 'Devolve now', () => chooseAction('GC', { type: 'devolve', units: [] }, 'Devolve', 0), 'quick');
}
function top() {
  const p = activePrompt(s!);
  return `<div id="factions">${s!.seats.map((f) => {
    const st = s!.f[f], cur = p?.faction === f;
    const books=st.spellbooks.length;
    const stat=(key:Parameters<typeof glyph>[0],label:string,n:number)=>`<span title="${label}" aria-label="${label} ${n}">${glyph(key)}<b>${n}</b></span>`;
    return `<button class="fc ${cur?'on':''}" style="--c:${C(f)}" title="Inspect ${FACTIONS[f].name}" ${on(()=>inspect(f))}>
      <div class="sig">${seal(f)}</div><div class="nm">${FACTIONS[f].name} <span class="open">›</span></div>
      <div class="stats"><span>${glyph("power")}Power <b>${st.power}</b></span><span>${glyph("doom")}Doom <b>${st.doom}</b></span>${stat('gate','Controlled Gates',held(s!,f).length)}${stat('sign','Elder Signs: hidden Doom worth 1 to 3 each. Reveal them any time.',st.elderSigns.length)}</div>
      <div class="books" aria-label="${books} of 6 Spellbooks">${Array.from({length:6},(_,i)=>`<i class="${i<books?'got':''}"></i>`).join('')}<strong title="Spellbooks: all 6 are needed to win">${books===6?'Can win':books+'/6 Spellbooks'}</strong></div>${offmap(f)}</button>${quick(f)}`;
  }).join('')}</div>`;
}


// ---------------------------------------------------------------- chrome (grand-strategy layout)
// Thin top bar (realm stats + the race to 30 Doom), system menu behind an icon, round end-turn button bottom-right.
function resetCamera() { scene.framed = false; scene.controls.target.set(0, 0, 0.5); scene.resize(); }
function undo() { if (history.length) { s = history.pop()!; ui.picked.clear(); Object.assign(ui, { err: '', moving: false, moves: [], peek: false, sel: null, assign: {}, retreat: {} }); save(); render(); } }
function topbar(p: Prompt | undefined): string {
  const S = s!, r = S.ritual, cur = p?.faction, cost = r.instantDeath ? 10 : r.track[r.pos];
  const chips = S.seats.map((f) => {
    const st = S.f[f], all = Object.values(S.units);
    const sub = all.filter((u) => u.faction === f && u.loc === 'submerged').length, caps = all.filter((u) => u.loc === 'captured' && u.capturedBy === f).length;
    return `<button class="chip ${f === cur ? 'on' : ''}" style="--c:${C(f)}" title="${FACTIONS[f].name}: open faction details" ${on(() => inspect(f))}>
      <span class="sg">${seal(f)}</span><span class="nm">${FACTIONS[f].name}</span>
      <span class="st" title="Power">${glyph('power')}${st.power}</span><span class="st" title="Doom">${glyph('doom')}${st.doom}</span>
      <span class="st" title="Controlled Gates">${glyph('gate')}${held(S, f).length}</span>${st.elderSigns.length ? `<span class="st" title="Elder Signs (hidden Doom)">${glyph('sign')}${st.elderSigns.length}</span>` : ''}
      <span class="bk" title="${st.spellbooks.length} of 6 Spellbooks">${Array.from({ length: 6 }, (_, i) => `<i class="${i < st.spellbooks.length ? 'got' : ''}"></i>`).join('')}</span>
      ${sub ? `<span class="tag" title="Units submerged with Cthulhu">${sub} below</span>` : ''}${caps ? `<span class="tag" title="Captive Cultists held">${caps} captive</span>` : ''}</button>`;
  }).join('');
  const marks = S.seats.map((f, i) => `<span class="rm" style="left:${Math.min(S.f[f].doom, 30) / 30 * 100}%;--c:${C(f)};--i:${i}" title="${FACTIONS[f].name}: ${S.f[f].doom} Doom">${seal(f)}</span>`).join('');
  const ritTitle = `Ritual of Annihilation track: ${r.track.join(' · ')} then Instant Death. Next Ritual costs ${cost}.`;
  return `<header id="topbar">${B('<span class="burger"></span>', () => { ui.menu = !ui.menu; render(); }, 'menuBtn' + (ui.menu ? ' on' : ''))}
    <div class="chips">${chips}</div>
    <div class="race" title="The game ends after a Doom phase in which anyone reaches 30 Doom"><div class="bar">${marks}</div><span class="ends">30</span></div>
    <div class="turn"><b>Turn ${S.turn}</b><span>${PHASE[S.phase]}</span></div>
    <div class="ritual" title="${ritTitle}"><i></i>Ritual <b>${r.instantDeath ? '☠' : cost}</b></div>
    ${B(medal('undo'), undo, 'icon', '')}</header>`;
}
function menu(): string {
  if (!ui.menu) return '';
  const it = (label: string, fn: () => void, cls = '') => B(label, () => { ui.menu = false; fn(); }, cls);
  return `<nav id="menu">${it(medal('rules') + 'Codex<kbd>F1</kbd>', () => openCodex())}${it(medal('log') + (ui.chron ? 'Hide chronicle' : 'Chronicle'), () => { ui.chron = !ui.chron; render(); })}
    ${it((audioSettings().muted ? 'Sound: off' : 'Sound: on'), () => { setAudio({ muted: !audioSettings().muted }); render(); })}${it(medal('fit') + 'Reset camera', resetCamera)}
    ${s!.lastRoll ? it(medal('battle') + 'Replay last roll', () => showRoll(s!.lastRoll!)) : ''}<hr>
    ${ui.confirmNew ? it('Abandon this game?', () => { ui.confirmNew = false; s = null; ui.sel = null; ui.peek = false; history = []; try { localStorage.removeItem(SAVE); } catch { /* ignore */ } render(); }, 'warn') : B('New game…', () => { ui.confirmNew = true; render(); })}</nav>`;
}
function endButton(f: FactionId): string {
  const S = s!, st = S.f[f], can = legal(f, { type: 'endTurn' });
  const pass = () => {
    sheet('Pass · forfeit remaining Power', `<section><h2>${FACTIONS[f].name}</h2><p>Your remaining ${st.power} Power drops to zero and you take no more Actions this phase.</p><button class="warn">Confirm pass</button></section>`, C(f));
    const d = document.querySelector('dialog')!;
    d.querySelector('section button')!.addEventListener('click', () => { d.close(); send(f, { type: 'pass' }); });
  };
  const side = [quick(f), st.elderSigns.length ? B(glyph('sign') + 'Elder Signs', () => privateSigns(f), 'small') + B('Reveal', () => chooseAction(f, { type: 'revealElderSigns' }, 'Reveal Elder Signs', 0), 'small') : '',
    can ? B('Pass', pass, 'small warn') : ''].join('');
  return `<div id="endturn" style="--c:${C(f)}"><div class="side">${side}</div>
    <button class="big ${can ? 'go' : 'pass'}" ${on(can ? () => send(f, { type: 'endTurn' }) : pass)} title="${can ? 'End your turn' : `Pass: lose your remaining ${st.power} Power`}">
      <span>${can ? 'End<br>Turn' : 'Pass'}</span><small>${can ? FACTIONS[f].name : `lose ${st.power} Power`}</small></button></div>`;
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && ui.menu) { ui.menu = false; render(); } });

function turnBox() {
  const r = s!.ritual;
  return `<div id="turn"><div class="title">Turn ${s!.turn}</div><div class="ph">${PHASE[s!.phase]} ${s!.direction===1?"↻":"↺"} · First: ${FACTIONS[s!.first].name}</div>
    <div class="ritcap">Ritual cost · next Ritual highlighted · skull = Instant Death</div><div class="ritual" title="Ritual of Annihilation cost">${glyph('ritual')}${r.track.map((v, i) => `<span class="${r.instantDeath ? 'past' : i === r.pos ? 'now' : i < r.pos ? 'past' : ''}">${v}</span>`).join('')}<span class="${r.instantDeath ? 'now' : ''}" title="Instant Death">${medal('kill')}</span></div></div>`;
}

// The Altar: turn, phase, the race to 30 Doom and the Ritual track, centre top (Frostpunk-style central gauge).
function altar() {
  const S = s!, r = S.ritual;
  const marks = S.seats.map((f, i) => {
    const d = S.f[f].doom, pct = Math.min(d, 30) / 30 * 100;
    return `<span class="dm ${i % 2 ? 'lo' : 'hi'}" style="left:calc(${pct}% + ${(i - (S.seats.length - 1) / 2) * 9}px);--c:${C(f)}" title="${FACTIONS[f].name}: ${d} Doom${S.f[f].elderSigns.length ? ` + ${S.f[f].elderSigns.length} hidden Elder Sign${S.f[f].elderSigns.length > 1 ? 's' : ''}` : ''}">${medal(f)}<b>${d}</b></span>`;
  }).join('');
  const ticks = [0, 5, 10, 15, 20, 25, 30].map((t) => `<i style="left:${t / 30 * 100}%"><em>${t}</em></i>`).join('');
  const cost = r.instantDeath ? 10 : r.track[r.pos];
  return `<div id="altar"><div class="hd"><span class="title">Turn ${S.turn}</span><span>${PHASE[S.phase]}</span><span>First: <b style="color:${C(S.first)}">${FACTIONS[S.first].name}</b> ${S.direction === 1 ? '↻' : '↺'}</span></div>
    <div class="doomtrack" title="Doom: the game ends after a Doom phase in which anyone reaches 30">${ticks}${marks}<span class="end">30</span></div>
    <div class="rit" title="Ritual of Annihilation: pay the highlighted cost in the Doom phase for extra Doom and Elder Signs. Each Ritual moves the marker on.">
      <span class="lbl">Ritual</span>${r.track.map((v, i) => `<span class="${r.instantDeath ? 'past' : i === r.pos ? 'now' : i < r.pos ? 'past' : ''}">${v}</span>`).join('')}<span class="death ${r.instantDeath ? 'now' : ''}" title="Instant Death: a Ritual on the last step ends the game"></span>
      <span class="lbl">next costs <b>${cost}</b></span></div></div>`;
}

// Region labels, drawn over the 3D board every frame: name, Gate, and each faction's presence.
function drawLabels() {
  let layer = document.getElementById('labels');
  if (!layer) { layer = document.createElement('div'); layer.id = 'labels'; document.getElementById('stage')!.after(layer); }
  if (!s) { layer.innerHTML = ''; return; }
  const S = s;
  layer.innerHTML = M(S).areas.map((a) => {
    const g = S.gates.find((q) => q.area === a);
    const gc = g ? (g.controller ? C(S.units[g.controller].faction) : '#9aa') : '';
    const pres = S.seats.map((f) => { const n = unitsAt(a, f).length; return n ? `<i style="--c:${C(f)}">${n}</i>` : ''; }).join('');
    const cls = [ui.sel === a ? 'sel' : '', S.battle?.area === a ? 'war' : ''].join(' ');
    return `<div class="rl ${cls}" data-area="${a}">${g ? `<span class="gt" style="--g:${gc}" title="${g.controller ? 'Gate held by ' + FACTIONS[S.units[g.controller].faction].name : 'Abandoned Gate'}"></span>` : ''}<span class="an">${AREAS[a].name}</span>${S.desecrated.includes(a) ? '<span class="ds" title="Desecrated by the Yellow Sign"></span>' : ''}${pres ? `<span class="pr">${pres}</span>` : ''}</div>`;
  }).join('');
  placeLabels();
}
function placeLabels() {
  const layer = document.getElementById('labels'); if (!layer || !s) return;
  for (const el of Array.from(layer.children) as HTMLElement[]) {
    const p = scene.labelAt(el.dataset.area as AreaId);
    el.style.display = p.visible ? '' : 'none';
    el.style.transform = `translate(${p.x}px, ${p.y}px) translate(-50%, 0)`;
  }
}
scene.onFrame = placeLabels;

function chronicle() {
  return `<div id="chron"><header><span class="title">Chronicle</span>${B('×', () => { ui.chron = false; render(); }, 'icon')}</header>
    <div class="lines">${s!.log.slice(-60).reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div></div>`;
}

const dock = (f: FactionId | null, what: string, inner: string) =>
  `<div id="dock" style="--c:${f ? C(f) : 'var(--gold)'}"><div class="dh">${f ? `<span class="who">${seal(f)}${FACTIONS[f].name}</span>` : ''}<span class="what">${what}</span></div>${inner}${ui.err ? `<div class="err">${esc(ui.err)}</div>` : ''}</div>`;
const modal = (f: FactionId | null, title: string, sub: string, inner: string) =>
  `<div id="modal"><div class="mbox" style="--c:${f ? C(f) : 'var(--gold)'}">${f?'<div class="decision">'+seal(f)+FACTIONS[f].name+'</div>':''}<h2 style="color:var(--c)">${title}</h2><div class="muted">${sub}</div>${inner}${ui.err ? `<div class="err">${esc(ui.err)}</div>` : ''}</div></div>`;

function body(p: Prompt): string {
  const S = s!;
  if (p.kind === 'gameOver') {
    const w = S.winners!;
    return modal(null, w.length ? `${w.map((x) => FACTIONS[x].name).join(' & ')} rules the Earth` : 'Humanity survives', w.length ? 'The stars are right.' : 'No faction gathered all six Spellbooks. Everyone loses.',
      `<div class="row" style="margin-top:14px">${S.seats.map((f) => `<span style="color:${C(f)}">${FACTIONS[f].name}: ${S.f[f].doom} Doom</span>`).join(' · ')}</div><div class="row">${B('New game', () => { s = null; render(); }, 'main')}</div>`);
  }
  const f = p.faction as FactionId;
  switch (p.kind) {
    case 'action': return actionDock(f);
    case 'chooseSpellbook': return modal(f, 'A Spellbook is earned', esc(FACTIONS[f].reqs.find((r) => r.id === p.req)!.text),
      `<div class="books-pick">${FACTIONS[f].spellbooks.filter((b) => !S.f[f].spellbooks.includes(b)).map((b) => `<button class="book" ${on(() => send(f, { type: 'chooseSpellbook', spellbook: b }))}>${medal(b)}<b>${b.replace(/([a-z])([A-Z])/g, '$1 $2')}</b><span class="muted">${BOOK[b]}</span></button>`).join('')}</div>`);
    case 'direction': return modal(f, 'You are First Player', 'Choose the direction of play for this turn.',
      `<div class="row" style="margin-top:12px">${B('Clockwise', () => send(f, { type: 'direction', dir: 1 }), 'main')}${B('Counter-clockwise', () => send(f, { type: 'direction', dir: -1 }))}</div>`);
    case 'firstPlayerTie': return modal(f, 'Tie for First Player', 'You held the token: choose who goes first.',
      `<div class="row" style="margin-top:12px">${p.tied.map((x) => B(FACTIONS[x].name, () => send(f, { type: 'chooseFirst', faction: x }))).join('')}</div>`);
    case 'ritual': {
      const cost = S.ritual.instantDeath ? 10 : S.ritual.track[S.ritual.pos];
      const gates = S.gates.filter((g) => g.controller && S.units[g.controller].faction === f).length;
      const goos = Object.values(S.units).filter((u) => u.faction === f && UNIT_DEFS[u.type].kind === 'goo' && (isArea(u.loc) || u.loc === 'submerged')).length;
      return modal(f, 'Ritual of Annihilation', `Pay ${cost} of your ${S.f[f].power} Power: +${gates} Doom and ${pl(goos,'Elder Sign')}. ${S.ritual.instantDeath?'Instant Death is active.':'Next cost · '+(S.ritual.track[S.ritual.pos+1]??'Instant Death')+'.'}${cost === 10 && !S.ritual.instantDeath ? ' This one triggers INSTANT DEATH: the game ends after this Doom phase.' : ''}`,
        `<div class="row" style="margin-top:12px">${S.f[f].power>=cost?B('Perform the Ritual', () => send(f, { type: 'ritual', perform: true }), 'main'):'<span class="err">Insufficient Power</span>'}${B('Not this turn', () => send(f, { type: 'ritual', perform: false }))}</div>`);
    }
    case 'pledge': return modal(f, 'The Thousand Forms', `Crawling Chaos rolled ${p.roll}. If the enemies together give up ${p.roll} Power, they pay it. Otherwise Crawling Chaos gains ${p.roll}.`,
      `<div class="row" style="margin-top:12px">You give <input id="amt" type="number" min="0" max="${Math.min(S.f[f].power, p.roll)}" value="0">${B('Pledge', () => send(f, { type: 'pledge', amount: Number(val('amt')) }), 'main')}</div>`);
    case 'ghrothPledge': return modal(f, 'Ghroth', `The enemies of the Black Goat must lose ${pl(p.need,'Acolyte')} between them. How many will you give?`,
      `<div class="row" style="margin-top:12px"><input id="amt" type="number" min="0" value="0">${B('Offer', () => send(f, { type: 'ghrothPledge', amount: Number(val('amt')) }), 'main')}</div>`);
    case 'ghrothAssign': return modal(f, 'Ghroth', `Not enough was offered. Choose who loses the remaining ${p.need}.`,
      S.seats.filter((x) => x !== f).map((x) => `<div class="row"><span style="color:${C(x)};width:150px">${FACTIONS[x].name}</span><input id="g-${x}" type="number" min="0" value="0"></div>`).join('') +
      B('Assign', () => { const counts: Partial<Record<FactionId, number>> = {}; for (const x of S.seats) if (x !== f) counts[x] = Number(val('g-' + x)) || 0; send(f, { type: 'ghrothAssign', counts }); }, 'main'));
    case 'loseAcolytes': return pickUnits(f, `Ghroth: lose ${pl(p.count,'Acolyte')}`, mapUnits(f).filter((u) => u.type === 'Acolyte'), p.count, (ids) => send(f, { type: 'loseAcolytes', units: ids }));
    case 'chooseCaptive': {
      const what = { capture: 'is captured', dreams: 'is stolen by Dreams', zingaya: 'rises as Undead', avatar: 'trades places with Shub-Niggurath' }[p.reason];
      const us = unitsAt(p.area, f).filter((u) => (p.reason === 'avatar' ? UNIT_DEFS[u.type].kind !== 'goo' : p.reason === 'capture' ? UNIT_DEFS[u.type].kind === 'cultist' : u.type === 'Acolyte'));
      if (us.length === 1) { const only = us[0].id; queueMicrotask(() => send(f, { type: 'chooseCaptive', unit: only })); }
      return dock(f, `Choose which of your Units in ${AREAS[p.area].name} ${what}`, `<div class="cards">${us.map((u) => card(name(u), '', null, () => send(f, { type: 'chooseCaptive', unit: u.id }))).join('')}</div>`);
    }
    case 'bloodSacrifice': return dock(f, 'Blood Sacrifice: give a Cultist for an Elder Sign?', `<div class="cards">${mapUnits(f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist').map((u) => card(name(u), AREAS[u.loc as AreaId].name, null, () => send(f, { type: 'bloodSacrifice', unit: u.id }))).join('')}${card('Decline', '', null, () => send(f, { type: 'bloodSacrifice', unit: null }))}</div>`);
    default: return battleDock(p, f);
  }
}

function pickUnits(f: FactionId, what: string, us: Unit[], count: number, done: (ids: string[]) => void, allowFewer = false) {
  return dock(f, what, `<div class="row">${us.map((u) => `<button class="chip ${ui.picked.has(u.id) ? 'on' : ''}" style="--c:${C(u.faction)}" ${on(() => { ui.err=''; ui.picked.has(u.id) ? ui.picked.delete(u.id) : ui.picked.add(u.id); render(); })}>${esc(name(u))}${isArea(u.loc) ? ` · ${AREAS[u.loc].name}` : ''}</button>`).join('')}</div>
    <div class="row">${(allowFewer ? ui.picked.size <= count : ui.picked.size === count) ? B('Confirm', () => done([...ui.picked]), 'main') : `<span class="muted">Select ${count}.</span>`}</div>`);
}

// ---------------------------------------------------------------- actions

// Select actual pieces instead of spending the first matching units in the roster.
function chooseAction(f:FactionId,cmd:Command,title:string,cost:number|string|null){
 const S=s!;
 const cults=mapUnits(f).filter(u=>u.type==='Acolyte').map(u=>u.id);
 let ids:string[]=[], instruction='', make:(a:string[])=>Command;
 switch(cmd.type){
  case 'awaken':
   if(cmd.unit!=='ShubNiggurath') return send(f,cmd);
   ids=cults; instruction='Choose exactly two Cultists to eliminate.'; make=a=>({...cmd,sacrifice:a});break;
  case 'sacrificeTwo':
   ids=cults; instruction='Choose exactly two Cultists to eliminate.'; make=a=>({...cmd,units:a});break;
  case 'submerge':
   ids=cmd.units; instruction='Cthulhu dives. Choose any companions, or leave them all behind.';make=a=>({...cmd,units:a});break;
  case 'shriek':
   ids=cmd.byakhee; instruction='Choose one or more Byakhee to fly to '+AREAS[cmd.to].name+'.';make=a=>({...cmd,byakhee:a});break;
  case 'screamingDead':
   ids=cmd.undead;instruction='The King marches to '+AREAS[cmd.to].name+'. Choose any Undead to follow.';make=a=>({...cmd,undead:a});break;
  case 'devolve':
   ids=cults;instruction='Choose Cultists to replace with Deep Ones. Check your Pool before confirming.';make=a=>({...cmd,units:a});break;
  case 'abandonGate':
   instruction='Leave the Gate in '+AREAS[cmd.area].name+' uncontrolled. Every faction can earn Power from an abandoned Gate.';make=()=>cmd;break;
  case 'revealElderSigns':
   instruction='Reveal all your Elder Signs publicly and add their values to Doom. Reaching 30 during Actions ends the game.';make=()=>cmd;break;
  default:return send(f,cmd);
 }
 sheet(FACTIONS[f].name,`<section><h2>${title}</h2><p>${instruction}</p><div class="choices">${ids.map(id=>{
  const u=S.units[id];
  return `<label><input type="checkbox" value="${id}">${portrait(f,u.type)}${name(u)} · ${AREAS[u.loc as AreaId].name}</label>`;
 }).join('')}</div><p role="status"></p><button class="main">Confirm${cost?' · '+cost+' Power':''}</button></section>`,C(f));
 const d=document.querySelector<HTMLDialogElement>('dialog[open]')!;
 const selected=()=>Array.from(d.querySelectorAll<HTMLInputElement>('input:checked'),x=>x.value);
 const confirm=d.querySelector<HTMLButtonElement>('section button')!;
 const sync=()=>{
  const list=selected(),check=apply(S,f,make(list));
  const leaving=S.gates.filter(g=>g.controller&&list.includes(g.controller)).map(g=>AREAS[g.area].name);
  d.querySelector('[role=status]')!.textContent=[ids.length?list.length+' selected':'',check.ok?'':check.error,leaving.length?'Gate control lost in '+leaving.join(', '):''].filter(Boolean).join(' · ');
  confirm.disabled=!check.ok;
 };
 d.addEventListener('change',sync);sync();
 confirm.onclick=()=>{const action=make(selected());d.close();send(f,action)};
}

function roster(a:AreaId){
 return s!.seats.map(f=>{
  const counts=new Map<UnitType,number>();
  for(const u of unitsAt(a,f)) counts.set(u.type,(counts.get(u.type)??0)+1);
  return [...counts].map(([t,n])=>`<span style="--c:${C(f)}" title="${FACTIONS[f].name} · ${UNIT_DEFS[t].name}">${portrait(f,t)}${n} × ${UNIT_DEFS[t].name}</span>`).join('');
 }).join('');
}

// Coach: one short, concrete suggestion toward the next Spellbook, plus the goal on the first turn.
const REQ_HINT: Record<string, string> = {
  GC_FirstDoom: 'Comes free in the Doom phase of turn 2.', GC_StarsAreRight: 'Comes free in a Doom phase once you hold 5 Spellbooks.',
  GC_OceanGates: 'Build Gates in Ocean Areas: hold 3, or let 4 exist in the oceans.', GC_Kill1: 'Win a Battle that Kills or Devours one enemy Unit.',
  GC_Kill2: 'Kill or Devour two enemy Units in one Battle. Cthulhu\'s Devour counts.', GC_Awaken: 'Awaken Cthulhu at the South Pacific Gate (10 Power).',
  CC_Pay4: 'Spend 4 Power as your whole Action ("Spellbook offering").', CC_Pay6: 'Spend 6 Power as your whole Action, or 10 for both offerings.',
  CC_Capture: 'Bring a Monster next to a lone enemy Cultist and Capture it.', CC_Gates4Power15: 'Hold 4 Gates, or start a turn with 15 Power.',
  CC_Gates3Power12: 'Hold 3 Gates, or start a turn with 12 Power.', CC_Awaken: 'Awaken Nyarlathotep at your Gate (10 Power).',
  BG_Areas4: 'Spread Units into 4 different Areas.', BG_Areas6: 'Spread Units into 6 different Areas.', BG_Areas8: 'Spread Units into 8 different Areas.',
  BG_Elim2: 'As your whole Action, remove 2 of your own Cultists.', BG_ShareAll: 'Have a Unit in an Area with each enemy faction.',
  BG_Awaken: 'Awaken Shub-Niggurath at your Gate (8 Power and 2 Cultists).',
  YS_DesecrateEurasia: 'Desecrate Europe, Arabia or Asia with the King.', YS_DesecrateAmericas: 'March the King to the Americas and Desecrate.',
  YS_DesecrateSouth: 'Desecrate Africa or Australia with the King.', YS_Grant3Doom: 'As your whole Action, give an enemy 3 Doom.',
  YS_AwakenKing: 'Awaken the King in Yellow beside your Cultist, away from Gates (4 Power).', YS_AwakenHastur: 'Awaken Hastur at your Gate where the King stands (10 Power).',
};
function coach(f: FactionId) {
  const S = s!, st = S.f[f];
  const open = FACTIONS[f].reqs.filter((r) => !st.reqsMet.includes(r.id)).slice(0, 3);
  const goal = S.turn <= 2 ? `<p><b>Goal:</b> all 6 Spellbooks and the most Doom; 30 Doom ends the game. <b>Now:</b> pick a region with your Units.</p>` : '';
  return `${goal}
    ${open.length ? `<div class="next">${open.map((r) => `<span>◇ ${REQ_HINT[r.id] ?? r.text}</span>`).join('')}</div>` : ''}`;
}

function actionDock(f: FactionId): string {
  const S = s!, a = ui.sel, enemies = S.seats.filter((x) => x !== f);
  const ok = (cmd: Command) => legal(f, cmd);
  const g: string[] = [];

  if (ui.moving) {
    const here = a ? unitsAt(a, f).sort((x,y)=>Number(S.gates.some(g=>g.controller===x.id))-Number(S.gates.some(g=>g.controller===y.id))) : [];
    const cost = ui.moves.length;
    const sources=[...new Set(mapUnits(f).map(u=>u.loc as AreaId))];
    const routes=!ui.picked.size && sources.length>1?'<div class="march">From '+sources.map(x=>B(AREAS[x].name,()=>clickArea(x),x===a?'jump here':'jump')).join('')+'</div>':'';
    const targets = M(S).areas.filter(t=>ui.picked.size && [...ui.picked].every(id=>reach(S.units[id]).has(t)));
    const abandoned = S.gates.filter(g=>ui.moves.some(m=>m.unit===g.controller));
    const power = S.f[f].power;
    const pending=new Set([...ui.moves.map(m=>m.unit),...ui.picked]).size;

    return dock(f, `Move · ${power} → ${power-pending} Power · ${ui.picked.size ? "Choose a destination" : "Select Units"}`, `${routes}${a ? `<div class="group">Your Units in ${AREAS[a].name}</div><div class="row">${here.map((u) => {
      const planned = ui.moves.find((m) => m.unit === u.id);
      return `<button class="chip ${ui.picked.has(u.id) ? 'on' : ''}" style="--c:${C(f)}" ${on(() => { ui.err=''; ui.picked.has(u.id) ? ui.picked.delete(u.id) : ui.picked.add(u.id); render(); })}>${portrait(f,u.type)}${esc(name(u))}${planned ? ` → ${AREAS[planned.to].name}` : ''}</button>`;
    }).join('') || '<span class="muted">None here. Click an Area with your Units.</span>'}</div>` : '<div class="muted">Click an Area with your Units.</div>'}
      ${targets.length ? '<div class="row targets">'+targets.map(t=>B(AREAS[t].name,()=>clickArea(t),'target')).join('')+'</div>' : ''}
      ${cost ? '<div class="row plans">'+ui.moves.map((m,i)=>B(name(S.units[m.unit])+' · '+AREAS[S.units[m.unit].loc as AreaId].name+' → '+AREAS[m.to].name+' ×',()=>{ui.moves.splice(i,1);ui.err='';render();},'remove')).join('')+'</div>' : ''}
      ${abandoned.map(g=>'<div class="err">'+AREAS[g.area].name+' Gate will be uncontrolled</div>').join('')}
      ${pending>power?'<div class="err">Insufficient Power. Remove a planned move.</div>':''}
      <div class="row" style="margin-top:8px">${!ui.picked.size && cost && ok({ type: 'move', moves: ui.moves }) ? B(`Confirm move (${cost} Power)`, () => send(f, { type: 'move', moves: ui.moves }), 'main') : ''}${B('Cancel', () => { ui.err=""; ui.moving = false; ui.moves = []; ui.picked.clear(); render(); })}</div>`);
  }

  if (a) {
    const local: string[] = [];
    const explain = new Set(['recruit', 'buildGate', 'summon', 'awaken', 'battle', 'capture', 'dreams']);
    const add = (t: string, sub: string, cost: number | string | null, cmd: Command, cls = '') => { const result=apply(S,f,cmd);
      if(!result.ok) {
        // Show core actions that are blocked, with the reason, instead of hiding them.
        const relevant = explain.has(cmd.type) && !/not your|bad area|cannot Awaken that|no enemy Cultist there|no enemy Acolyte there/.test(result.error)
          && (cmd.type !== 'battle' && cmd.type !== 'capture' && cmd.type !== 'dreams' || unitsAt(a, (cmd as { enemy: FactionId }).enemy).length > 0)
          && (cmd.type !== 'dreams' || S.f[f].spellbooks.includes('Dreams'));
        if (relevant) local.push(`<button class="card off" disabled title="${esc(result.error)}"><span class="t">${esc(t)}</span><span class="s">${esc(result.error.charAt(0).toUpperCase() + result.error.slice(1))}</span>${cost !== null ? `<span class="cost">${cost} Power</span>` : ''}</button>`);
        return;
      }
      if(cmd.type==='summon') cost=Math.max(0, UNIT_DEFS[cmd.unit].cost - (S.f[f].spellbooks.includes('ThousandYoung') && Object.values(S.units).some(u=>u.faction===f&&u.type==='ShubNiggurath'&&(isArea(u.loc)||u.loc==='submerged')) ? 1 : 0));
      const piece = cmd.type==='summon'||cmd.type==='awaken'?cmd.unit:cmd.type==='recruit'?'Acolyte':null;
      local.push(card(t,sub,cost,()=>chooseAction(f,cmd,t,cost),cls,piece?portrait(f,piece):'')); };
    if (unitsAt(a, f).length && S.f[f].power > 0 && !S.turnState.mainDone) local.push(card('Move', 'Send Units from here', '1 Power per Unit', () => { ui.moving = true; ui.err=''; render(); }));
    add('Recruit Cultist', 'A new Acolyte joins here', 1, { type: 'recruit', area: a });
    add('Build Gate', 'Your Cultist opens a Gate', 3, { type: 'buildGate', area: a });
    for (const t of FACTIONS[f].units) {
      const d = UNIT_DEFS[t];
      if (d.kind === 'monster') add(`Summon ${d.name}`, `Combat ${t === 'Undead' || t === 'Byakhee' ? 'varies' : d.combat}`, d.cost, { type: 'summon', unit: t, area: a });
      if (d.kind === 'goo') {
        const sac = mapUnits(f).filter((u) => u.type === 'Acolyte').sort((x, y) => Number(S.gates.some((q) => q.controller === x.id)) - Number(S.gates.some((q) => q.controller === y.id))).slice(0, 2).map((u) => u.id);
        add(`Awaken ${d.name}`, 'Bring forth your Great Old One', t === 'Cthulhu' && S.f[f].awakened.Cthulhu ? 4 : d.cost, { type: 'awaken', unit: t, area: a, sacrifice: t === 'ShubNiggurath' ? sac : undefined }, 'main');
      }
    }
    for (const e of enemies) {
      add(`Battle ${FACTIONS[e].name}`, (() => { const m = combatOf(S, f, a, e), t = combatOf(S, e, a, f); const ev = (n: number) => `≈${(n / 6).toFixed(1)} Kill, ${(n / 3).toFixed(1)} Pain`; return `You ${m} dice (${ev(m)}) · they ${t} (${ev(t)})`; })(), 1, { type: 'battle', area: a, enemy: e }, 'warn');
      add(`Capture ${FACTIONS[e].name} Cultist`, 'Take a prisoner', 1, { type: 'capture', area: a, enemy: e });
      add(`Dreams on ${FACTIONS[e].name}`, 'Steal an Acolyte', 2, { type: 'dreams', area: a, enemy: e });
      add(`Zingaya on ${FACTIONS[e].name}`, 'Acolyte becomes Undead', 1, { type: 'zingaya', area: a, enemy: e });
    }
    for (const x of S.seats) add(`Avatar: ${FACTIONS[x].name}`, 'Shub-Niggurath swaps in', 1, { type: 'avatar', area: a, faction: x });
    add('Control Gate', 'Free', null, { type: 'controlGate', area: a });
    add('Abandon Gate', 'Free', null, { type: 'abandonGate', area: a });
    add('Shriek of the Byakhee', 'Choose Byakhee to fly here', 1, { type: 'shriek', byakhee: mapUnits(f).filter((u) => u.type === 'Byakhee' && u.loc !== a).map((u) => u.id), to: a });
    const king = mapUnits(f).find((u) => u.type === 'KingInYellow');
    if (king) add('Screaming Dead', 'Choose the King’s followers', 1, { type: 'screamingDead', to: a, undead: unitsAt(king.loc, f).filter((u) => u.type === 'Undead').map((u) => u.id) });
    add('He Who Must Not Be Named', 'Hastur appears here', 1, { type: 'heWhoMustNotBeNamed', to: a });
    add('Cthulhu rises', 'Surface with your army', 0, { type: 'unsubmerge', area: a });
    if (f === 'GC' && S.f.GC.spellbooks.includes('Devolve')) {
      const ac = unitsAt(a,'GC').filter(u=>u.type==='Acolyte').sort((x,y)=>Number(S.gates.some(g=>g.controller===x.id))-Number(S.gates.some(g=>g.controller===y.id)))[0];
      if (ac) add('Devolve', 'Acolyte becomes a Deep One', null, { type: 'devolve', units: [ac.id] });
    }
    const controller=S.gates.find(g=>g.area===a);
    const owner=controller?.controller?S.units[controller.controller].faction:null;
    g.push(`<div class="location">${B('‹ Areas',()=>{ui.sel=null;ui.err='';render()},'return')}${AREAS[a].name} ${controller?glyph('gate')+(owner?FACTIONS[owner].name:'Uncontrolled'):''}
    ${roster(a)}</div><div class="cards">${local.join('') || '<span class="muted">Nothing to do here.</span>'}</div>`);
  } else g.push(`<div class="coach">${coach(f)}</div>`);
  const occupied=M(S).areas.filter(x=>unitsAt(x,f).length);
  const jumps=occupied.map(x=>B((S.gates.some(q=>q.area===x&&q.controller&&S.units[q.controller].faction===f)?medal('gate'):'')+AREAS[x].name+' · '+unitsAt(x,f).length,()=>clickArea(x),x===a?'jump here':'jump')).join('');
  if(jumps && !a) g.unshift('<div class="march">'+jumps+'</div>');

  const glob: string[] = [];
  const addG = (t: string, sub: string, cost: number | string | null, cmd: Command) => { if (ok(cmd)) glob.push(card(t, sub, cost, () => chooseAction(f,cmd,t,cost))); };
  const cth = mapUnits(f).find((u) => u.type === 'Cthulhu');
  if (cth) addG('Submerge', 'Choose companions to dive', 1, { type: 'submerge', units: unitsAt(cth.loc, f).filter((u) => u.id !== cth.id).map((u) => u.id) });
  for (const t of ['Undead', 'Byakhee', 'Acolyte'] as UnitType[]) addG(`Desecrate (+${UNIT_DEFS[t].name})`, 'The King defiles this land', S.f[f].spellbooks.includes('ThirdEye') && mapUnits(f).some(u=>u.type==='Hastur') ? 1 : 2, { type: 'desecrate', gain: t });
  if (Object.values(S.units).some((u) => u.faction === f && u.type === 'Cthulhu' && u.loc === 'submerged')) {
    glob.push(card('Rise from the deep', `Cthulhu and ${pl(Object.values(S.units).filter((u) => u.faction === f && u.loc === 'submerged').length - 1, 'Unit')} wait below. Pick any Area, then "Cthulhu rises"`, 0, () => { ui.err = 'Click any Area on the map, then choose "Cthulhu rises".'; render(); }));
  }
  addG('The Thousand Forms', 'Roll a die against your enemies', 0, { type: 'thousandForms' });
  addG('Ghroth', 'The Fungi sing', 2, { type: 'ghroth' });
  addG('Spellbook offering', 'Pay 4 as your Action', 4, { type: 'payForSpellbook', amount: 4 });
  addG('Spellbook offering', 'Pay 6 as your Action', 6, { type: 'payForSpellbook', amount: 6 });
  addG('Double offering', 'Pay 10 for both', 10, { type: 'payForSpellbook', amount: 10 });
  addG('Sacrifice two Cultists', 'Earns a Spellbook', 0, { type: 'sacrificeTwo', units: mapUnits(f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist').slice(0, 2).map((u) => u.id) });
  for (const e of enemies) addG(`Grant 3 Doom to ${FACTIONS[e].name}`, 'Earns a Spellbook', 0, { type: 'grantDoom', faction: e });
  if (glob.length) g.push(`<div class="group">Anywhere</div><div class="cards">${glob.join('')}</div>`);

  const st = S.f[f];
  return dock(f, `${st.power} Power${S.turnState.mainDone ? ' · Action taken: you may end your turn' : S.turnState.chained?' · Take your bonus Action':st.spellbooks.length===6?' · Battle is Unlimited':' · Take one Action'}`, '<div class="orders"><div>'+g.join('')+'</div></div>');
}

// ---------------------------------------------------------------- battle

function retreatDests(side: 'A' | 'D'): AreaId[] {
  const b = s!.battle!; const enemy = side === 'A' ? b.defender : b.attacker;
  return (M(s!).adj[b.area] ?? []).filter((a) => !unitsAt(a, enemy).length);
}
const inBattle = (f: FactionId) => { const b = s!.battle!; return unitsAt(b.area, f).filter((u) => !b.exempt.includes(u.id)); };

function battleHeader(): string {
  const b = s!.battle!;
  const side = (f: FactionId, k: 'A' | 'D') => {
    const us = inBattle(f), n = new Map<string, number>();
    for (const u of us) n.set(UNIT_DEFS[u.type].name, (n.get(UNIT_DEFS[u.type].name) ?? 0) + 1);
    const dice = b.rolls[k];
    const results=dice?`<div class="tally">${glyph('kill')} ${dice.filter(v=>v===6).length} Kill · ${glyph('pain')} ${dice.filter(v=>v===4||v===5).length} Pain · ${glyph('miss')} ${dice.filter(v=>v<=3).length} Miss</div>`:'';
    return `<div class="side" style="--c:${C(f)}"><h4>${seal(f)}${k==='A'?'Attacker':'Defender'} · ${FACTIONS[f].name}</h4>${results}<div class="muted">${[...n].map(([x, c]) => `${c} ${esc(x)}`).join(', ') || 'no Units'}</div>
      ${dice ? `<div class="dice">${dice.map((d) => `<span class="die ${d === 6 ? 'k' : d >= 4 ? 'p' : ''}">${medal(d===6?'kill':d>=4?'pain':'miss')}${d}</span>`).join('') || '<span class="muted">no dice</span>'}</div>` : ''}</div>`;
  };
  return `<div class="sides">${side(b.attacker, 'A')}<div class="vs">vs</div>${side(b.defender, 'D')}</div>`;
}

function autoAssign(owner: FactionId, kills: number, pains: number): Record<string, string> {
  const regen = s!.f[owner].spellbooks.includes('Regenerate');
  const lossRank=(u:Unit)=>(UNIT_DEFS[u.type].kind==='goo'?99:UNIT_DEFS[u.type].cost)+(s!.gates.some(g=>g.controller===u.id) ? 0.5 : 0);
  const us = inBattle(owner).sort((x,y)=>lossRank(x)-lossRank(y));
  const out: Record<string, string[]> = {};
  const cap = (u: Unit) => (u.type === 'Starspawn' && regen ? 2 : 1);
  const noKill = (u: Unit) => u.type === 'Nyarlathotep' && s!.f[owner].spellbooks.includes('Emissary') && !inBattle(owner === s!.battle!.attacker ? s!.battle!.defender : s!.battle!.attacker).some((x) => UNIT_DEFS[x.type].kind === 'goo');
  const kc = (u: Unit) => (out[u.id] ?? []).filter((x) => x === 'kill').length;
  for (let pass = 1; pass <= 2; pass++) for (const u of us) if (kills > 0 && !noKill(u) && cap(u) >= pass && kc(u) === pass - 1) { (out[u.id] ??= []).push('kill'); kills--; }
  for (const u of us) {
    const r = out[u.id] ?? [];
    if (kc(u) >= cap(u)) continue; // dead
    while (pains > 0 && r.length < cap(u)) { r.push('pain'); pains--; }
    if (r.length) out[u.id] = r;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join(',')]));
}

function battleDock(p: Prompt, f: FactionId): string {
  const S = s!, b = S.battle!;
  const enemy = f === b.attacker ? b.defender : b.attacker;
  const head = battleHeader();
  const where = `Battle in ${AREAS[b.area].name}`;
  switch (p.kind) {
    case 'preBattle': {
      const o = preOptions(S, f), mine = inBattle(f), x: string[] = [];
      if (o.includes('devour')) x.push(card('Devour', 'The enemy loses a Unit of their choice', null, () => send(f, { type: 'devour' })));
      if (o.includes('absorb')) { const sh = mine.find((u) => u.type === 'Shoggoth')!; x.push(card('Absorb', 'Shoggoth eats the Units you tick below', null, () => send(f, { type: 'absorb', shoggoth: sh.id, eat: [...ui.picked] }))); }
      if (o.includes('abduct')) x.push(card('Abduct', 'Ticked Nightgaunts each take an enemy', null, () => send(f, { type: 'abduct', nightgaunts: [...ui.picked] })));
      if (o.includes('invisibility')) x.push(card('Invisibility', 'Ticked Units sit out the battle', null, () => send(f, { type: 'invisibility', targets: [...ui.picked] })));
      if (o.includes('seekAndDestroy')) x.push(card('Seek and Destroy', 'All Hunting Horrors join', null, () => send(f, { type: 'seekAndDestroy', horrors: mapUnits(f).filter((u) => u.type === 'HuntingHorror' && u.loc !== b.area).map((u) => u.id) })));
      const tickable = [...mine, ...(o.includes('invisibility') ? inBattle(enemy) : [])].filter((u) => UNIT_DEFS[u.type].kind !== 'goo');
      return dock(f, `${where} · Pre-Battle`, head + `<div class="group">Abilities</div><div class="cards">${x.join('')}</div>` +
        (o.some((k) => k !== 'devour' && k !== 'seekAndDestroy') ? `<div class="group">Tick Units for the ability</div><div class="row">${tickable.map((u) => `<button class="chip ${ui.picked.has(u.id) ? 'on' : ''}" style="--c:${C(u.faction)}" ${on(() => { ui.err=''; ui.picked.has(u.id) ? ui.picked.delete(u.id) : ui.picked.add(u.id); render(); })}>${esc(name(u))}</button>`).join('')}</div>` : '') +
        `<div class="row" style="margin-top:8px">${B(f===b.attacker?'Finish attacker abilities':'Finish abilities & roll', () => send(f, { type: 'preDone' }), 'main')}</div>`);
    }
    case 'chooseVictims': return pickUnits(f, `${where} · ${p.reason === 'devour' ? 'Devour' : 'Abduct'}: choose ${p.count} of your Monsters or Cultists to lose`, inBattle(f).filter((u) => UNIT_DEFS[u.type].kind !== 'goo'), Math.min(p.count, inBattle(f).filter((u) => UNIT_DEFS[u.type].kind !== 'goo').length), (ids) => send(f, { type: 'chooseVictims', units: ids }));
    case 'assign': {
      const owner = p.side === 'A' ? b.attacker : b.defender, r = b.results[p.side]!;
      const regen = S.f[owner].spellbooks.includes('Regenerate');
      const us = inBattle(owner);
      if (!Object.keys(ui.assign).length) ui.assign = autoAssign(owner, r.kills, r.pains);
      const opts = (u: Unit) => ['', 'pain', 'kill', ...(u.type === 'Starspawn' && regen ? ['pain,pain', 'kill,pain', 'kill,kill'] : [])];
      const label: Record<string, string> = { '': 'Safe', pain: 'Pain', kill: 'Kill', 'pain,pain': '2 Pain', 'kill,pain': 'Kill+Pain', 'kill,kill': '2 Kills' };
      const used = Object.values(ui.assign).flatMap((v) => v.split(',')).filter(Boolean);
      return dock(f, `${where} · ${owner === f ? 'Your' : `${FACTIONS[owner].name}'s`} losses: ${pl(r.kills,'Kill')}, ${pl(r.pains,'Pain')}${owner !== f ? ' (Vengeance: you choose)' : ''}`, head +
        `<div class="group">Suggested losses · Assigned ${used.filter((x) => x === 'kill').length}/${r.kills} Kills · ${used.filter((x) => x === 'pain').length}/${r.pains} Pains. Pained Units must flee.</div>` +
        us.map((u) => `<div class="urow"><span class="n">${portrait(u.faction,u.type)}${esc(name(u))}</span>${opts(u).map((o) => `<button class="chip ${(ui.assign[u.id] ?? '') === o ? 'on' : ''}" style="--c:${o.includes('kill') ? '#a3242b' : o ? '#d9a441' : '#6fd08c'}" ${on(() => { ui.assign[u.id] = o; render(); })}>${label[o]}</button>`).join('')}</div>`).join('') +
        `<div class="row lock">${B('Confirm losses', () => { const results: Record<string, ('kill' | 'pain')[]> = {}; for (const [k, v] of Object.entries(ui.assign)) if (v) results[k] = v.split(',') as ('kill' | 'pain')[]; send(f, { type: 'assign', results }); }, 'main')}</div>`);
    }
    case 'necrophagy': return pickUnits(f, `${where} · Necrophagy: send Ghouls to feast (each adds a Pain to both sides)`, mapUnits(f).filter((u) => u.type === 'Ghoul'), 99, (ids) => send(f, { type: 'necrophagy', ghouls: ids }), true);
    case 'extraPain': return pickUnits(f, `${where} · Necrophagy: ${p.count} more of your Units must flee`, inBattle(f).filter((u) => !(b.pained[p.side] ?? []).includes(u.id) && !b.necroGhouls.includes(u.id)), p.count, (ids) => send(f, { type: 'extraPain', units: ids }));
    case 'harbinger': return dock(f, `${where} · The Harbinger: a Great Old One fell`, head + `<div class="cards">${card(`${p.power} Power`, 'Half its Awaken cost', null, () => send(f, { type: 'harbinger', choice: 'power' }))}${card('2 Elder Signs', 'Hidden Doom', null, () => send(f, { type: 'harbinger', choice: 'elder' }))}</div>`);
    case 'retreatOrder': return dock(f, `${where} · Madness: who flees first?`, head + `<div class="row">${B(FACTIONS[b.attacker].name, () => send(f, { type: 'retreatOrder', first: 'A' }))}${B(FACTIONS[b.defender].name, () => send(f, { type: 'retreatOrder', first: 'D' }))}</div>`);
    case 'retreat': {
      const owner = p.side === 'A' ? b.attacker : b.defender, dests = retreatDests(p.side);
      const pained = (b.pained[p.side] ?? []).filter((id) => S.units[id].loc === b.area).map((id) => S.units[id]);
      for (const u of pained) if (!ui.retreat[u.id]) ui.retreat[u.id] = dests[0];
      return dock(f, `${where} · ${FACTIONS[owner].name}'s Pained Units flee (destinations glow on the map)`, head +
        `<div class="row">All to: ${dests.map((d) => B(AREAS[d].name, () => { for (const u of pained) ui.retreat[u.id] = d; render(); }, 'chip')).join('')}</div>` +
        pained.map((u) => `<div class="urow"><span class="n">${portrait(u.faction,u.type)}${esc(name(u))}</span>${dests.map((d) => `<button class="chip ${ui.retreat[u.id] === d ? 'on' : ''}" ${on(() => { ui.retreat[u.id] = d; render(); })}>${AREAS[d].name}</button>`).join('')}</div>`).join('') +
        `<div class="row" style="margin-top:8px">${B('Flee', () => send(f, { type: 'retreat', dest: { ...ui.retreat } }), 'main')}</div>`);
    }
    case 'surrounded': return dock(f, `${where} · Surrounded! One Pained Unit is lost, the rest hold their ground`, head + `<div class="cards">${(b.pained[p.side] ?? []).map((id) => card(name(S.units[id]), 'Lose this one', null, () => send(f, { type: 'surrendered', unit: id }))).join('')}</div>`);
    default: return dock(f, `Unhandled: ${p.kind}`, '');
  }
}

load();
render();

