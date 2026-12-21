// Hotseat prototype UI: plain DOM, re-rendered from the engine state on every change.
import { activePrompt, apply, createGame, M, preOptions, type Command } from '../src/engine/engine';
import { FACTIONS, UNIT_DEFS, type FactionId, type SpellbookId, type UnitType } from '../src/engine/data';
import { AREAS, isArea, type AreaId, type MapId } from '../src/engine/map';
import type { GameState, Prompt, Unit } from '../src/engine/types';
// Board art from the private reference folder (local use only; replace before any public build).
import board4 from '../reference/tts-assets/images/386_4_Player_Board_A.jpeg';
import board3 from '../reference/tts-assets/images/385_3_Player_Board.jpeg';

const BOARD: Record<MapId, string> = { '3p': board3, '4p': board4 };
// Anchor points (board pixels, 3000 x 1497) where each Area's stack is drawn.
const ANCHOR: Record<AreaId, [number, number]> = {
  NorthPacific: [190, 560], ArcticOcean: [1369, 230], NorthAtlantic: [1311, 760], SouthAtlantic: [1596, 1150],
  SouthPacific: [1060, 1300], IndianOcean: [2738, 1150], NorthAmerica: [792, 470], SouthAmerica: [1037, 1110],
  Australia: [280, 1180], Antarctica: [1759, 1430], Scandinavia: [2085, 300], Europe: [1707, 470],
  NorthAsia: [2546, 370], SouthAsia: [2749, 570], Arabia: [2406, 690], WestAfrica: [1847, 860], EastAfrica: [2155, 1090],
  Asia: [2580, 560], Africa: [1900, 980],
};
const SHORT: Record<UnitType, string> = {
  Acolyte: 'Cultist', DeepOne: 'Deep One', Shoggoth: 'Shoggoth', Starspawn: 'Starspawn', Cthulhu: 'CTHULHU',
  Nightgaunt: 'Nightgaunt', FlyingPolyp: 'Polyp', HuntingHorror: 'H.Horror', Nyarlathotep: 'NYARLATHOTEP',
  Ghoul: 'Ghoul', Fungi: 'Fungi', DarkYoung: 'Dark Young', ShubNiggurath: 'SHUB-NIGGURATH',
  Undead: 'Undead', Byakhee: 'Byakhee', KingInYellow: 'KING IN YELLOW', Hastur: 'HASTUR',
};
const BOOK_TEXT: Record<SpellbookId, string> = {
  Devolve: 'Between any Actions, turn Acolytes into Deep Ones.',
  Absorb: 'Pre-Battle: Shoggoth eats your Units, +3 dice each.',
  Regenerate: 'Starspawn can take 2 results; dies only to 2 Kills.',
  Submerge: 'Cthulhu dives with his army; resurfaces anywhere.',
  Dreams: '3 Power: replace an enemy Acolyte with yours.',
  YhaNthlei: '+1 Power per enemy-held Ocean Gate (Cthulhu in play).',
  Abduct: 'Pre-Battle: each Nightgaunt sacrificed kills an enemy non-GOO.',
  Invisibility: 'Pre-Battle: each Polyp exempts a non-GOO Unit.',
  SeekAndDestroy: 'Pre-Battle: Hunting Horrors fly in from anywhere.',
  Madness: 'You choose where all Pained Units retreat, in any battle.',
  Emissary: 'Nyarlathotep cannot be Killed unless an enemy GOO fights.',
  ThousandForms: 'Roll d6: enemies pay it between them, or you gain it.',
  Frenzy: 'Your Cultists have Combat 1.',
  Necrophagy: 'Post-Battle: Ghouls jump in; +1 Pain to both sides each.',
  Ghroth: '2 Power: roll vs Areas with Fungi; enemies lose Acolytes.',
  RedSign: 'Dark Young give Power, build and control Gates.',
  BloodSacrifice: 'Doom phase: sacrifice a Cultist for an Elder Sign.',
  ThousandYoung: 'Ghouls, Fungi, Dark Young cost 1 less.',
  Passion: '+1 Power when an enemy Action removes your Cultists.',
  Zingaya: '1 Power: enemy Acolyte with your Undead becomes Undead.',
  Shriek: '1 Power: all chosen Byakhee fly to one Area.',
  ScreamingDead: '1 Power: King and Undead move, then a 2nd Action.',
  HeWhoMustNotBeNamed: '1 Power: Hastur jumps to any Cultist, then a 2nd Action.',
  ThirdEye: 'Desecrate costs 1 and grants an Elder Sign.',
};

// ---------------------------------------------------------------- state

const SAVE_KEY = 'cw-hotseat-v1';
let s: GameState | null = null;
let history: GameState[] = [];
const ui = { confirmNew: false, sel: null as AreaId | null, picked: new Set<string>(), moves: [] as { unit: string; to: AreaId }[], err: '', peek: false };

function save() { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ s, history: history.slice(-50) })); } catch { /* storage unavailable */ } }
function hasSave() { try { return !!localStorage.getItem(SAVE_KEY); } catch { return false; } }
function load(): boolean {
  try { const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null'); if (d?.s) { s = d.s; history = d.history ?? []; return true; } } catch { /* ignore */ }
  return false;
}

function send(fid: FactionId, cmd: Command) {
  const r = apply(s!, fid, cmd);
  if (!r.ok) { ui.err = r.error; render(); return; }
  history.push(s!); s = r.state;
  ui.err = ''; ui.picked.clear(); ui.moves = []; ui.peek = false;
  save(); render();
}
const legal = (fid: FactionId, cmd: Command) => apply(s!, fid, cmd).ok;

// ---------------------------------------------------------------- tiny templating with delegated handlers

let handlers: (() => void)[] = [];
const esc = (x: string) => x.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const btn = (label: string, fn: () => void, cls = '') => `<button class="${cls}" data-h="${handlers.push(fn) - 1}">${esc(label)}</button>`;
document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest('[data-h]') as HTMLElement | null;
  if (el) handlers[Number(el.dataset.h)]?.();
});
const val = (id: string) => (document.getElementById(id) as HTMLInputElement | HTMLSelectElement | null)?.value ?? '';
const checked = (prefix: string) => [...document.querySelectorAll<HTMLInputElement>(`input[id^="${prefix}"]:checked`)].map((x) => x.id.slice(prefix.length));

const fname = (f: FactionId) => `<span class="swatch" style="background:${FACTIONS[f].color}"></span>${FACTIONS[f].name}`;
const uname = (u: Unit) => `${UNIT_DEFS[u.type].name}${UNIT_DEFS[u.type].count > 1 ? ' #' + u.id.split('-').pop() : ''}${s!.gates.some((g) => g.controller === u.id) ? ' (on Gate)' : ''}`;
const unitsAt = (area: string, f?: FactionId) => Object.values(s!.units).filter((u) => u.loc === area && (!f || u.faction === f));
const onMapOf = (f: FactionId) => Object.values(s!.units).filter((u) => u.faction === f && isArea(u.loc));
const checklist = (prefix: string, us: Unit[]) => `<div class="units">${us.map((u) => `<label><input type="checkbox" id="${prefix}${u.id}"> ${esc(uname(u))} <span class="muted">${isArea(u.loc) ? AREAS[u.loc].name : ''}</span></label>`).join('') || '<span class="muted">none</span>'}</div>`;

// ---------------------------------------------------------------- setup screen

function renderSetup() {
  handlers = [];
  const all: FactionId[] = ['GC', 'CC', 'BG', 'YS'];
  document.getElementById('app')!.innerHTML = `<div id="setup">
    <h2>Cthulhu Wars - hotseat prototype</h2>
    <p class="muted">Pick 2 to 4 factions. 3 factions use the 3-player map; 2 and 4 use the 4-player map.</p>
    ${all.map((f) => `<label class="row"><input type="checkbox" id="f-${f}" checked> ${fname(f)}</label>`).join('')}
    ${ui.err ? `<div class="err">${esc(ui.err)}</div>` : ''}
    <div class="row">Seed <input id="seed" value="${Math.floor(Math.random() * 1e6)}" size="8"></div>
    <div class="row">${btn('Start game', () => {
      const seats = all.filter((f) => (document.getElementById('f-' + f) as HTMLInputElement).checked);
      if (seats.length < 2) { ui.err = 'Pick at least 2 factions'; return renderSetup(); }
      s = createGame(seats, Number(val('seed')) || 1); history = []; save(); render();
    }, 'primary')}${hasSave() ? btn('Continue saved game', () => { if (load()) render(); }) : ''}</div></div>`;
}

// ---------------------------------------------------------------- main render

function render() {
  if (!s) return renderSetup();
  handlers = [];
  const p = activePrompt(s);
  document.getElementById('app')!.innerHTML = `<div id="game">
    <div id="mapwrap"><div id="map"><img src="${BOARD[s.map]}" alt="board">${renderAreas(p)}</div></div>
    <div id="side">${renderSide(p)}</div></div>`;
}

function destHighlights(p?: Prompt): Set<string> {
  if (!p || !s!.battle) return new Set();
  if (p.kind === 'retreat') return new Set(retreatDests(p.side));
  return new Set();
}

function renderAreas(p?: Prompt) {
  const dests = destHighlights(p);
  return M(s!).areas.map((a) => {
    const [x, y] = ANCHOR[a];
    const g = s!.gates.find((gg) => gg.area === a);
    const gc = g ? (g.controller ? FACTIONS[s!.units[g.controller].faction].color : '#999') : '';
    const chips = s!.seats.map((f) => {
      const us = unitsAt(a, f); if (!us.length) return '';
      const counts = new Map<UnitType, number>();
      for (const u of us) counts.set(u.type, (counts.get(u.type) ?? 0) + 1);
      const txt = [...counts].map(([t, n]) => (n > 1 ? `${n} ` : '') + SHORT[t]).join(', ');
      return `<span class="chip" style="background:${FACTIONS[f].color}">${esc(txt)}</span>`;
    }).join('');
    const cls = ['area', ui.sel === a ? 'sel' : '', dests.has(a) ? 'dest' : ''].join(' ');
    return `<div class="${cls}" style="left:${(x / 3000) * 100}%;top:${(y / 1497) * 100}%" data-h="${handlers.push(() => clickArea(a)) - 1}">
      <div class="name">${g ? `<span class="gate" style="border-color:${gc};background:${g.controller ? gc : 'transparent'}"></span>` : ''}${AREAS[a].name}${s!.desecrated.includes(a) ? ' <span class="des">✶</span>' : ''}</div>${chips}</div>`;
  }).join('');
}

function clickArea(a: AreaId) {
  const p = activePrompt(s!);
  if (p?.kind === 'action' && ui.picked.size) {
    for (const id of ui.picked) { ui.moves = ui.moves.filter((m) => m.unit !== id); ui.moves.push({ unit: id, to: a }); }
    ui.picked.clear();
  } else ui.sel = a;
  render();
}

function renderSide(p?: Prompt) {
  const S = s!;
  const cost = S.ritual.instantDeath ? 10 : S.ritual.track[S.ritual.pos];
  const head = `<div class="row"><b>Turn ${S.turn}</b> · ${S.phase} · First: ${FACTIONS[S.first].name} ${S.direction === 1 ? '↻' : '↺'} · Ritual cost ${S.ritual.instantDeath ? 'INSTANT DEATH' : cost}</div>`;
  const facts = `<table class="factions">${S.seats.map((f) => {
    const st = S.f[f];
    const es = ui.peek && p?.faction === f ? `[${st.elderSigns.join(',')}]` : String(st.elderSigns.length);
    return `<tr class="${p?.faction === f ? 'cur' : ''}"><td>${fname(f)}</td><td>⚡${st.power}</td><td>☠${st.doom}</td><td>ES ${es}</td>
      <td title="${esc(st.spellbooks.join(', '))}">📖${st.spellbooks.length}/6</td></tr>`;
  }).join('')}</table>`;
  const books = S.seats.map((f) => S.f[f].spellbooks.length ? `<div class="muted">${FACTIONS[f].name}: ${S.f[f].spellbooks.join(', ')}</div>` : '').join('');
  const tools = `<div class="row">${btn('Undo', () => { if (history.length) { s = history.pop()!; ui.err = ''; save(); render(); } })}
    ${p?.kind === 'action' && S.f.GC?.spellbooks.includes('Devolve') && ui.sel && unitsAt(ui.sel, 'GC').some((u) => u.type === 'Acolyte')
      ? btn('GC: Devolve an Acolyte here', () => send('GC', { type: 'devolve', units: [unitsAt(ui.sel!, 'GC').find((u) => u.type === 'Acolyte')!.id] })) : ''}
    ${p?.faction ? btn('Peek Elder Signs', () => { ui.peek = !ui.peek; render(); }) : ''}
    ${S.phase !== 'over' ? S.seats.filter((f) => S.f[f].elderSigns.length).map((f) => btn(`Reveal ${f} Elder Signs`, () => send(f, { type: 'revealElderSigns' }))).join('') : ''}
    ${ui.confirmNew
      ? btn('Yes, abandon this game', () => { ui.confirmNew = false; s = null; history = []; try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ } render(); }, 'danger') + btn('Keep playing', () => { ui.confirmNew = false; render(); })
      : btn('New game', () => { ui.confirmNew = true; render(); }, 'danger')}</div>`;
  return `${head}${facts}${books}<h3>Decision</h3><div class="prompt">${p ? renderPrompt(p) : ''}${ui.err ? `<div class="err">${esc(ui.err)}</div>` : ''}</div>
    ${renderAreaPanel(p)}<h3>Tools</h3>${tools}
    <h3>Log</h3><div class="log">${S.log.slice(-40).reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div>`;
}

function renderAreaPanel(p?: Prompt) {
  const a = ui.sel; if (!a) return '<h3>Area</h3><div class="muted">Click an Area on the map.</div>';
  const S = s!, g = S.gates.find((x) => x.area === a);
  const acting = p?.kind === 'action' ? p.faction : null;
  const rows = S.seats.map((f) => {
    const us = unitsAt(a, f); if (!us.length) return '';
    return `<div>${fname(f)}<div class="units">${us.map((u) => acting === f
      ? `<label><input type="checkbox" ${ui.picked.has(u.id) ? 'checked' : ''} data-h="${handlers.push(() => { ui.picked.has(u.id) ? ui.picked.delete(u.id) : ui.picked.add(u.id); render(); }) - 1}"> ${esc(uname(u))}</label>`
      : `<div>· ${esc(uname(u))}</div>`).join('')}</div></div>`;
  }).join('');
  return `<h3>${AREAS[a].name}${AREAS[a].ocean ? ' (Ocean)' : ''}</h3>
    <div class="muted">${g ? `Gate: ${g.controller ? FACTIONS[S.units[g.controller].faction].name : 'abandoned'}` : 'No Gate'}${S.desecrated.includes(a) ? ' · Desecrated' : ''}</div>
    ${rows || '<div class="muted">empty</div>'}${acting ? '<div class="muted">Tick your Units, then click a destination Area to plan a Move.</div>' : ''}`;
}

// ---------------------------------------------------------------- prompts

function renderPrompt(p: Prompt): string {
  const S = s!;
  if (p.kind === 'gameOver') return `<b>Game over.</b> ${S.winners!.length ? 'Winner: ' + S.winners!.map(fname).join(' & ') : 'Everyone loses. Humanity survives.'}`;
  const f = p.faction as FactionId;
  const who = `<div class="who">${fname(f)}</div>`;
  switch (p.kind) {
    case 'action': return who + renderActions(f);
    case 'chooseSpellbook': return who + `<div class="muted">${esc(FACTIONS[f].reqs.find((r) => r.id === p.req)!.text)}: take a Spellbook</div>` +
      FACTIONS[f].spellbooks.filter((b) => !S.f[f].spellbooks.includes(b)).map((b) => `<div class="row">${btn(b, () => send(f, { type: 'chooseSpellbook', spellbook: b }))}<span class="muted">${BOOK_TEXT[b]}</span></div>`).join('');
    case 'firstPlayerTie': return who + 'Tie for First Player: choose<br>' + p.tied.map((x) => btn(FACTIONS[x].name, () => send(f, { type: 'chooseFirst', faction: x }))).join('');
    case 'direction': return who + 'You are First Player. Turn order: ' + btn('Clockwise', () => send(f, { type: 'direction', dir: 1 })) + btn('Counter-clockwise', () => send(f, { type: 'direction', dir: -1 }));
    case 'ritual': {
      const cost = S.ritual.instantDeath ? 10 : S.ritual.track[S.ritual.pos];
      return who + `Ritual of Annihilation for ${cost} Power?<br>` + btn('Perform Ritual', () => send(f, { type: 'ritual', perform: true }), 'primary') + btn('Skip', () => send(f, { type: 'ritual', perform: false }));
    }
    case 'pledge': return who + `Thousand Forms rolled ${p.roll}. Pledge Power (if pledges reach ${p.roll}, you all pay; otherwise Crawling Chaos gains ${p.roll}).<div class="row"><input id="amt" type="number" min="0" value="0" size="4">${btn('Pledge', () => send(f, { type: 'pledge', amount: Number(val('amt')) }))}</div>`;
    case 'ghrothPledge': return who + `Ghroth: enemies must lose ${p.need} Acolyte(s) between them. Offer how many of yours?<div class="row"><input id="amt" type="number" min="0" value="0" size="4">${btn('Offer', () => send(f, { type: 'ghrothPledge', amount: Number(val('amt')) }))}</div>`;
    case 'ghrothAssign': return who + `Assign the remaining ${p.need} Acolyte loss(es):` + S.seats.filter((x) => x !== f).map((x) => `<div class="row">${fname(x)} <input id="ga-${x}" type="number" min="0" value="0" size="3"></div>`).join('') +
      btn('Assign', () => { const counts: Partial<Record<FactionId, number>> = {}; for (const x of S.seats) if (x !== f) counts[x] = Number(val('ga-' + x)) || 0; send(f, { type: 'ghrothAssign', counts }); });
    case 'loseAcolytes': return who + `Ghroth: lose ${p.count} Acolyte(s)` + checklist('pk-', onMapOf(f).filter((u) => u.type === 'Acolyte')) + btn('Confirm', () => send(f, { type: 'loseAcolytes', units: checked('pk-') }));
    case 'chooseCaptive': {
      const what = { capture: 'is Captured', dreams: 'is lost to Dreams', zingaya: 'becomes Undead', avatar: 'swaps with Shub-Niggurath' }[p.reason];
      const us = unitsAt(p.area, f).filter((u) => (p.reason === 'avatar' ? UNIT_DEFS[u.type].kind !== 'goo' : p.reason === 'capture' ? UNIT_DEFS[u.type].kind === 'cultist' : u.type === 'Acolyte'));
      return who + `Choose which Unit in ${AREAS[p.area].name} ${what}:<br>` + us.map((u) => btn(uname(u), () => send(f, { type: 'chooseCaptive', unit: u.id }))).join('');
    }
    case 'bloodSacrifice': return who + 'Blood Sacrifice: eliminate a Cultist for an Elder Sign?<br>' +
      onMapOf(f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist').map((u) => btn(`${uname(u)} (${AREAS[u.loc as AreaId].name})`, () => send(f, { type: 'bloodSacrifice', unit: u.id }))).join('') + btn('No', () => send(f, { type: 'bloodSacrifice', unit: null }));
    default: return who + renderBattlePrompt(p, f);
  }
}

function battleLine() {
  const b = s!.battle!;
  return `<div class="muted">Battle in ${AREAS[b.area].name}: ${FACTIONS[b.attacker].name} vs ${FACTIONS[b.defender].name}${b.rolls.A ? ` · dice A [${b.rolls.A.join(' ')}] D [${b.rolls.D!.join(' ')}]` : ''}</div>`;
}
const inBattleUnits = (f: FactionId) => { const b = s!.battle!; return unitsAt(b.area, f).filter((u) => !b.exempt.includes(u.id)); };
function retreatDests(side: 'A' | 'D'): AreaId[] {
  const b = s!.battle!; const enemy = side === 'A' ? b.defender : b.attacker;
  return (M(s!).adj[b.area] ?? []).filter((a) => !unitsAt(a, enemy).length);
}

function renderBattlePrompt(p: Prompt, f: FactionId): string {
  const S = s!, b = S.battle!;
  const enemy = f === b.attacker ? b.defender : b.attacker;
  switch (p.kind) {
    case 'preBattle': {
      const o = preOptions(S, f); const mine = inBattleUnits(f);
      let h = battleLine() + 'Pre-Battle abilities:<br>';
      if (o.includes('devour')) h += btn('Devour', () => send(f, { type: 'devour' })) + '<br>';
      if (o.includes('absorb')) {
        const sh = mine.find((u) => u.type === 'Shoggoth')!;
        h += `<div>Absorb into ${esc(uname(sh))}:</div>${checklist('ab-', mine.filter((u) => u.id !== sh.id && UNIT_DEFS[u.type].kind !== 'goo'))}${btn('Absorb', () => send(f, { type: 'absorb', shoggoth: sh.id, eat: checked('ab-') }))}`;
      }
      if (o.includes('abduct')) h += `<div>Abduct with:</div>${checklist('nd-', mine.filter((u) => u.type === 'Nightgaunt'))}${btn('Abduct', () => send(f, { type: 'abduct', nightgaunts: checked('nd-') }))}`;
      if (o.includes('invisibility')) h += `<div>Make invisible (max ${mine.filter((u) => u.type === 'FlyingPolyp').length}):</div>${checklist('iv-', [...mine, ...inBattleUnits(enemy)].filter((u) => UNIT_DEFS[u.type].kind !== 'goo'))}${btn('Invisibility', () => send(f, { type: 'invisibility', targets: checked('iv-') }))}`;
      if (o.includes('seekAndDestroy')) h += `<div>Seek and Destroy:</div>${checklist('sd-', onMapOf(f).filter((u) => u.type === 'HuntingHorror' && u.loc !== b.area))}${btn('Bring Horrors', () => send(f, { type: 'seekAndDestroy', horrors: checked('sd-') }))}`;
      return h + '<div class="row">' + btn('Done - roll dice', () => send(f, { type: 'preDone' }), 'primary') + '</div>';
    }
    case 'chooseVictims': return battleLine() + `${p.reason === 'devour' ? 'Devour' : 'Abduct'}: eliminate ${p.count} of your Monsters/Cultists` +
      checklist('pk-', inBattleUnits(f).filter((u) => UNIT_DEFS[u.type].kind !== 'goo')) + btn('Confirm', () => send(f, { type: 'chooseVictims', units: checked('pk-') }));
    case 'assign': {
      const side = p.side, owner = side === 'A' ? b.attacker : b.defender, r = b.results[side]!;
      const regen = S.f[owner].spellbooks.includes('Regenerate');
      const opts = (u: Unit) => ['', 'kill', 'pain', ...(u.type === 'Starspawn' && regen ? ['kill,kill', 'kill,pain', 'pain,pain'] : [])];
      return battleLine() + `Assign ${r.kills} Kill(s) and ${r.pains} Pain(s) to ${FACTIONS[owner].name}:` +
        inBattleUnits(owner).map((u) => `<div class="row">${esc(uname(u))} <select id="as-${u.id}">${opts(u).map((o) => `<option value="${o}">${o || '-'}</option>`).join('')}</select></div>`).join('') +
        btn('Apply', () => {
          const results: Record<string, ('kill' | 'pain')[]> = {};
          for (const u of inBattleUnits(owner)) { const v = val('as-' + u.id); if (v) results[u.id] = v.split(',') as ('kill' | 'pain')[]; }
          send(f, { type: 'assign', results });
        }, 'primary');
    }
    case 'necrophagy': return battleLine() + 'Necrophagy: send Ghouls (each adds 1 Pain to both sides)' +
      checklist('ng-', onMapOf(f).filter((u) => u.type === 'Ghoul')) + btn('Send', () => send(f, { type: 'necrophagy', ghouls: checked('ng-') })) + btn('None', () => send(f, { type: 'necrophagy', ghouls: [] }));
    case 'extraPain': return battleLine() + `Necrophagy: choose ${p.count} more Unit(s) to retreat` +
      checklist('pk-', inBattleUnits(f).filter((u) => !(b.pained[p.side] ?? []).includes(u.id) && !b.necroGhouls.includes(u.id))) + btn('Confirm', () => send(f, { type: 'extraPain', units: checked('pk-') }));
    case 'harbinger': return battleLine() + `Harbinger (${SHORT[p.goo]}): ` + btn(`+${p.power} Power`, () => send(f, { type: 'harbinger', choice: 'power' })) + btn('2 Elder Signs', () => send(f, { type: 'harbinger', choice: 'elder' }));
    case 'retreatOrder': return battleLine() + 'Madness: who retreats first? ' + btn(FACTIONS[b.attacker].name, () => send(f, { type: 'retreatOrder', first: 'A' })) + btn(FACTIONS[b.defender].name, () => send(f, { type: 'retreatOrder', first: 'D' }));
    case 'retreat': {
      const owner = p.side === 'A' ? b.attacker : b.defender, dests = retreatDests(p.side);
      const pained = (b.pained[p.side] ?? []).filter((id) => S.units[id].loc === b.area).map((id) => S.units[id]);
      return battleLine() + `Retreat ${FACTIONS[owner].name}'s Pained Units:` + pained.map((u) => `<div class="row">${esc(uname(u))} → <select id="rt-${u.id}">${dests.map((d) => `<option value="${d}">${AREAS[d].name}</option>`).join('')}</select></div>`).join('') +
        btn('Retreat', () => { const dest: Record<string, AreaId> = {}; for (const u of pained) dest[u.id] = val('rt-' + u.id) as AreaId; send(f, { type: 'retreat', dest }); }, 'primary');
    }
    case 'surrounded': return battleLine() + 'Surrounded! Lose one Pained Unit; the rest stay:<br>' + (b.pained[p.side] ?? []).map((id) => btn(uname(S.units[id]), () => send(f, { type: 'surrendered', unit: id }))).join('');
    default: return `Unhandled prompt ${p.kind}`;
  }
}

// ---------------------------------------------------------------- action menu

function renderActions(f: FactionId): string {
  const S = s!, a = ui.sel, st = S.f[f];
  const out: string[] = [];
  const offer = (label: string, cmd: Command, cls = '') => { if (legal(f, cmd)) out.push(btn(label, () => send(f, cmd), cls)); };
  const enemies = S.seats.filter((x) => x !== f);

  if (ui.moves.length) {
    out.push(`<div><b>Planned move</b> (${ui.moves.length} Power):</div>` + ui.moves.map((m) => `<div class="muted">${esc(uname(S.units[m.unit]))} → ${AREAS[m.to].name}</div>`).join(''));
    out.push(btn('Confirm move', () => send(f, { type: 'move', moves: ui.moves }), 'primary') + btn('Clear', () => { ui.moves = []; render(); }));
  }
  if (a) {
    out.push(`<h3>In ${AREAS[a].name}</h3>`);
    offer('Recruit Cultist', { type: 'recruit', area: a });
    offer('Build Gate (3)', { type: 'buildGate', area: a });
    for (const t of FACTIONS[f].units) {
      if (UNIT_DEFS[t].kind === 'monster') offer(`Summon ${UNIT_DEFS[t].name}`, { type: 'summon', unit: t, area: a });
      if (UNIT_DEFS[t].kind === 'goo') {
        const sac = onMapOf(f).filter((u) => u.type === 'Acolyte').sort((x, y) => Number(S.gates.some((g) => g.controller === x.id)) - Number(S.gates.some((g) => g.controller === y.id))).slice(0, 2).map((u) => u.id);
        offer(`AWAKEN ${UNIT_DEFS[t].name}`, { type: 'awaken', unit: t, area: a, sacrifice: t === 'ShubNiggurath' ? sac : undefined }, 'primary');
      }
    }
    for (const e of enemies) {
      offer(`Battle ${FACTIONS[e].name}`, { type: 'battle', area: a, enemy: e }, 'danger');
      offer(`Capture ${FACTIONS[e].name} Cultist`, { type: 'capture', area: a, enemy: e });
      offer(`Dreams on ${FACTIONS[e].name} (3)`, { type: 'dreams', area: a, enemy: e });
      offer(`Zingaya on ${FACTIONS[e].name}`, { type: 'zingaya', area: a, enemy: e });
    }
    for (const x of S.seats) offer(`Avatar: swap with ${FACTIONS[x].name}`, { type: 'avatar', area: a, faction: x });
    offer('Take control of Gate (free)', { type: 'controlGate', area: a });
    offer('Abandon Gate (free)', { type: 'abandonGate', area: a });
    offer('Shriek: all Byakhee here', { type: 'shriek', byakhee: onMapOf(f).filter((u) => u.type === 'Byakhee' && u.loc !== a).map((u) => u.id), to: a });
    const king = onMapOf(f).find((u) => u.type === 'KingInYellow');
    if (king) offer('Screaming Dead: King + Undead here', { type: 'screamingDead', to: a, undead: unitsAt(king.loc, f).filter((u) => u.type === 'Undead').map((u) => u.id) });
    offer('He Who Must Not Be Named: Hastur here', { type: 'heWhoMustNotBeNamed', to: a });
    offer('Cthulhu rises here', { type: 'unsubmerge', area: a });
    if (f === 'BG' && FACTIONS.BG.units.some((t) => UNIT_DEFS[t].kind === 'monster')) {
      const mons = FACTIONS.BG.units.filter((t) => UNIT_DEFS[t].kind === 'monster');
      out.push(`<div class="row">Summon several: ${mons.map((t) => `${SHORT[t]} <input id="bs-${t}" type="number" min="0" value="0" style="width:40px">`).join(' ')}${btn('Summon batch', () => {
        const list = mons.flatMap((t) => Array.from({ length: Number(val('bs-' + t)) || 0 }, () => ({ unit: t, area: a })));
        if (!list.length) return;
        send(f, { type: 'summon', unit: list[0].unit, area: a, more: list.slice(1) });
      })}</div>`);
    }
  }
  out.push('<h3>Anywhere</h3>');
  const cthulhu = onMapOf(f).find((u) => u.type === 'Cthulhu');
  if (cthulhu) offer('Submerge (with all Units there)', { type: 'submerge', units: unitsAt(cthulhu.loc, f).filter((u) => u.id !== cthulhu.id).map((u) => u.id) });
  for (const g of ['Undead', 'Byakhee', 'Acolyte'] as UnitType[]) offer(`Desecrate (gain ${SHORT[g]})`, { type: 'desecrate', gain: g });
  offer('Thousand Forms', { type: 'thousandForms' });
  offer('Ghroth (2)', { type: 'ghroth' });
  offer('Spellbook: pay 4', { type: 'payForSpellbook', amount: 4 });
  offer('Spellbook: pay 6', { type: 'payForSpellbook', amount: 6 });
  offer('Spellbook: pay 10 (both)', { type: 'payForSpellbook', amount: 10 });
  const two = onMapOf(f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist').slice(0, 2).map((u) => u.id);
  offer('Spellbook: eliminate 2 Cultists', { type: 'sacrificeTwo', units: two });
  for (const e of enemies) offer(`Spellbook: give ${FACTIONS[e].name} 3 Doom`, { type: 'grantDoom', faction: e });
  if (st.spellbooks.includes('Devolve') && ui.picked.size) {
    const ids = [...ui.picked].filter((id) => S.units[id].type === 'Acolyte');
    if (ids.length) offer(`Devolve ${ids.length} ticked Acolyte(s)`, { type: 'devolve', units: ids });
  }
  out.push('<div class="row">' + (legal(f, { type: 'endTurn' }) ? btn('End turn', () => send(f, { type: 'endTurn' }), 'primary') : '') + btn('Pass (lose all Power)', () => send(f, { type: 'pass' }), 'danger') + '</div>');
  if (!a) out.unshift('<div class="muted">Select an Area for local actions.</div>');
  return out.join(' ');
}

if (!load()) renderSetup(); else render();
