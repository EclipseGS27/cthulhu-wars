import { reduced, setReduced } from './motion';
// Game client: 3D ritual table + HUD over the rules engine (hotseat for now; the server will slot in at apply()).
// Layout and feel follow docs/ui-review.md: the board sits on a table, the HUD lives in the bands above and below it,
// and every HUD zone is a persistent element that only redraws when its own content changes.
import '@fontsource/im-fell-english-sc/latin-400.css';
import '@fontsource/alegreya-sans/latin-400.css';
import '@fontsource/alegreya-sans/latin-700.css';
import '@fontsource/alegreya/latin-400.css';
import '@fontsource/alegreya/latin-400-italic.css';
import '@fontsource/alegreya/latin-700.css';
import './game.css';
import { die, result, showRoll } from './dice';
import { glyph, medal, actionMark } from './insignia';
import { ledger, patron, portrait, rule } from './ledger';
import { codex, fmt } from './codex';
import { BOOK_TEXT, FACTION_TEXT, OATH_TEXT, UNIT_COMBAT_TEXT, UNIT_COST_TEXT, face } from './cards';
import { setBattleMusic, setMenuMusic, rollSound, play, sting, audioSettings, setAudio, duck } from './audio';
import { cineLeft, hold as holdCards, moments, titleCard } from './fx';
import { MOODS, type Mood } from './candles';
import { juice, burst } from './juice';
import { seal } from './seals';
import { activePrompt, moveTargets, apply, combatOf, createGame, gateCount, hasAbility, iceTax, M, preOptions, priestOf, promotable, ritualCostFor, spentTurn, stranded, summonCost, unlimitedBattle, unspent, type Command, unitTypes } from '../src/engine/engine';
import { bookName, FACTIONS, UNIT_DEFS, type FactionId, type SpellbookId, type UnitType } from '../src/engine/data';
import { AREAS, isArea, type AreaId } from '../src/engine/map';
import type { GameState, Prompt, Unit } from '../src/engine/types';
import { BoardScene } from './scene';
import { AID } from './aid';
import './menu.css';
import { clearNet, dot, isHere, keepTable, myTables, net, tablePanel, whoIs, type Net, type OnlineCtx } from './online';
import { botMove, type BotLevel } from '../src/engine/bot';
import { afterMenuPaint, ALL, backdrop, go, menu, menuKey, menuPage, seg, type BotSpeed, type MenuCtx } from './menu';
import { markTerms, termHtml, type UnitWord } from './terms';
import { PHASES, phaseCards, rail } from './phases';
import { wakings } from './awaken';
import { drop, held, hurry, perform, plan, showing, type Hooks } from './shows';
import { openViewer } from './viewer';
import { SHORT } from './short';
import { type Course, Tutorial, type View } from './tutorial';
import { finish, finishedCard, introCard } from './learn';

const BOOK: Record<SpellbookId, string> = BOOK_TEXT; // full card text, never shortened
const PHASE: Record<string, string> = { first: 'First Player', doom: 'Doom Phase', action: 'Action Phase', over: 'Game Over' };
// Faction colours: P = pigment for frames and fills, C = light value for text and glow.
const P = (f: FactionId) => ({ GC: '#2f7d62', CC: '#34508f', BG: '#8e1f26', YS: '#a8801f', OW: '#6b2f86', SL: '#a8561a', WW: '#4d7f92' })[f];
const C = (f: FactionId) => ({ GC: '#8fe0bc', CC: '#a2bfff', BG: '#ff8a78', YS: '#f2d27a', OW: '#dba4f5', SL: '#ffb072', WW: '#c4ecf7' })[f];
const ROMAN = ['I', 'II', 'III', 'IV'];

// ---------------------------------------------------------------- state

const SAVE = 'cw-client-v1';
/** The saved game, or nothing when it is missing or damaged. */
const saved = () => { try { const d = JSON.parse(localStorage.getItem(SAVE) ?? 'null'); return d?.s?.units && Array.isArray(d.s.seats) && d.s.f && Array.isArray(d.s.log) ? d : null; } catch { return null; } };
const hasSave = () => !!saved();
let s: GameState | null = null;
let history: GameState[] = [];
/** An order that still needs an Area: the glowing ones can be clicked. */
type Aim = { title: string; say: string; areas: AreaId[]; go: (a: AreaId) => void };
const ui = {
  sel: null as AreaId | null, err: '', moving: false, picked: new Set<string>(), moves: [] as { unit: string; to: AreaId }[],
  setup: new Set<FactionId>(['GC', 'CC', 'BG', 'YS']), chron: false, peek: false, gateAsk: null as Command | null, assign: {} as Record<string, string>, retreat: {} as Record<string, AreaId>,
  openReqs: new Set<string>(), menu: false, prefs: false, table: false, unread: 0, showOff: localStorage.getItem('cw-off') !== 'hide', side: localStorage.getItem('cw-boards') !== 'top', rits: localStorage.getItem('cw-rits') !== 'shut', turnShown: 0, botSpeed: (localStorage.getItem('cw-bot-speed') ?? 'normal') as BotSpeed, priests: localStorage.getItem('cw-priests') === 'on', handed: null as FactionId | null, staged: null as AreaId | null,
  aim: null as Aim | null,
  /** A power aimed at an Area with several victims: only the choice between them is shown. */
  whom: '' as Command['type'] | '',
  /** which kind of Battle result the next click on a Unit gives; empty: whatever is still missing */ loss: '' as '' | 'kill' | 'pain', /** results that had only one place to go */ sure: new Set<string>(), /** the Spellbook choice is tucked away to look at the map */ bookAside: false, /** the Area under the pointer in a list, lit on the map */ over: null as AreaId | null,
  arm: '' as '' | 'absorb' | 'abduct' | 'invisibility' | 'seekAndDestroy',
  reqs: localStorage.getItem('cw-reqs') !== 'off', mood: (localStorage.getItem('cw-mood') ?? 'candle') as Mood,
  handoff: (localStorage.getItem('cw-handoff') ?? 'auto') as 'auto' | 'click', autoEnd: localStorage.getItem('cw-auto-end') !== 'off',
};
let bots: Partial<Record<FactionId, BotLevel>> = {}; // computer-run factions in this local game
let tutor: Tutorial | null = null;
function save() { if (tutor) return; try { localStorage.setItem(SAVE, JSON.stringify({ s, bots, history: history.slice(-60) })); } catch { /* no storage */ } }
function load() { const d = saved(); if (d) { s = d.s; bots = d.bots ?? {}; history = Array.isArray(d.history) ? d.history : []; } }
const resetUi = () => { Object.assign(ui, { err: '', moving: false, moves: [], assign: {}, retreat: {}, peek: false, arm: '', aim: null, gateAsk: null, whom: '', loss: '' }); ui.picked.clear(); ui.sure.clear(); };

// The room link is an invitation. The seat key never goes in the URL.
let room = location.hash.startsWith('#table=') ? location.hash.slice(7) : '';
let revision = -1, game = -1, me: FactionId | undefined, sending = false, polling = false, canUndo = 0;
const token = localStorage.getItem('cw-seat') || crypto.randomUUID().replaceAll('-', '');
localStorage.setItem('cw-seat', token);
const netStatus = document.createElement('div');
netStatus.className = 'netStatus';
document.body.append(netStatus);
/** Whose point of view the HUD shows while someone else decides. */
const isBot = (f?: FactionId | null) => !room && !!f && !!bots[f];
const humans = () => s!.seats.filter((f) => !bots[f]);
const seat = (): FactionId | undefined => (room ? me : humans().length === 1 || !ui.handed ? humans()[0] : ui.handed);
const waitingOn = (p: Prompt | undefined) => (p?.faction && (room ? p.faction !== me : isBot(p.faction)) ? p.faction : null);
/** Back to the list of tables. The seat stays yours. */
function leaveRoom() {
  const ws = line; line = null; live = false; ws?.close();
  room = ''; heard = -1; me = undefined; revision = game = wanted = -1; canUndo = clockEnds = 0; note = ''; clearNet(); ui.table = false; netStatus.textContent = '';
  window.history.replaceState(null, '', location.pathname + location.search);
  toMenu(); menu.page = 'online'; menu.joinError = ''; render();
}
/** Sit down at a table by its code or its id. */
function enterRoom(id: string) {
  room = id; heard = -1; revision = game = wanted = -1; note = ''; clearNet(); menu.page = 'room'; retry = 0;
  window.history.replaceState(null, '', `${location.pathname}#table=${id}`);
  play('select'); render(); void syncRoom('poll'); listen();
}
let note = '', copied = '';
const onlineCtx = (): OnlineCtx => ({
  name: localStorage.getItem('cw-name') ?? '', note, copied, leave: leaveRoom, act: (a, extra) => void syncRoom(a, extra),
  host: (seat, size) => void syncRoom('create', { seat, size, name: localStorage.getItem('cw-name') ?? '', options: { highPriests: ui.priests } }),
  join: (text) => {
    const id = text.match(/[a-f0-9]{32}/)?.[0] ?? text.toUpperCase().replace(/^.*#TABLE=/, '').replace(/[^A-Z0-9]/g, '');
    if (!/^([a-f0-9]{32}|[A-HJ-NP-Z2-9]{6})$/.test(id)) { menu.joinError = 'That is not a table code. It has six letters and digits.'; play('error'); return render(); }
    enterRoom(id);
  },
  copy: async (what) => {
    const text = what === 'code' ? net.code : `${location.origin}${location.pathname}#table=${net.code || room}`;
    try { await navigator.clipboard.writeText(text); copied = what; render(); setTimeout(() => { copied = ''; if (!s) render(); }, 2000); } catch { window.prompt('Copy this', text); }
  },
  say: async () => { const el = document.getElementById('sayIn') as HTMLInputElement | null, text = el?.value.trim(); if (!text) return; el!.value = ''; if (!await syncRoom('say', { text })) { const now = document.getElementById('sayIn') as HTMLInputElement | null; if (now) now.value = text; } else document.getElementById('sayIn')?.focus(); },
  forget: (id) => { keepTable(id); render(); },
});
document.addEventListener('change', (e) => {
  const el = e.target as HTMLInputElement; if (el.id !== 'nameIn') return;
  const name = el.value.trim().slice(0, 18); try { localStorage.setItem('cw-name', name); } catch { /* no storage */ }
  if (room && me) void syncRoom('name', { name });
});
document.addEventListener('keydown', (e) => {
  const el = e.target; if (e.key !== 'Enter' || !(el instanceof HTMLInputElement)) return;
  if (el.id === 'nameIn') el.blur(); else if (el.id === 'codeIn') onlineCtx().join(el.value); else if (el.id === 'sayIn') onlineCtx().say();
});
/** Ask after the tables in the list: whose turn is it? */
let looked = 0;
async function lookAround() {
  if (!tables || performance.now() - looked < 20000 && looked) return; looked = performance.now();
  await Promise.all(myTables().map(async (t) => {
    try {
      const r = await fetch('/api/table', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ room: t.room, token, action: 'peek' }) }), d = await r.json();
      if (r.status === 404) keepTable({ ...t, stage: 'gone' }); else if (r.ok) remember(d, t.at);
    } catch { /* offline: show what we knew */ }
  }));
  if (!s && menu.page === 'online') render();
}
function remember(d: Net & { room: string; turn?: number; waiting?: FactionId }, at = Date.now()) {
  if (!d.me) return;
  keepTable({ room: d.room, seats: d.seats, me: d.me, stage: d.stage, turn: d.turn, mine: d.waiting === d.me, at, who: d.seats.map((f) => f === d.me ? 'You' : d.bots[f] && !d.taken.includes(f) ? 'a bot' : d.names[f] || FACTIONS[f].name) });
}
// The hosted server says at once when a table changes. Without that line (local play, a bad connection) the client asks every couple of seconds.
let line: WebSocket | null = null, live = false, wanted = -1, retry = 0, beat = 0;
function listen() {
  if (line || !room || Date.now() < retry) return;
  const ws = line = new WebSocket(`${location.origin.replace(/^http/, 'ws')}/ws/${room}`);
  ws.onopen = () => { live = true; ws.send(`me:${token}`); void syncRoom('poll'); };
  ws.onmessage = (e) => {
    if (String(e.data).startsWith('{')) return setHere(JSON.parse(e.data).here);
    const n = Number(e.data); if (n > revision) { wanted = n; void syncRoom('poll'); }
  };
  ws.onclose = () => { if (line !== ws) return; line = null; live = false; retry = Date.now() + (import.meta.env?.DEV ? 6e5 : 4000); };
}
function setHere(here?: FactionId[]) { if (String(here) === String(net.here)) return; net.here = here; if (net.stage) render(); }
let heard = -1;
/** Keep what the server said about the table, and pass on new talk. */
function absorb(d: Net & { room: string }) {
  const { stage, size, seats, taken, host, names, wins, ready, bots: machines, here, priests, chat } = d;
  Object.assign(net, { code: d.room.length === 6 ? d.room : '', stage, size, seats, taken, me: d.me, host, names, wins, ready, bots: machines, here, priests, chat });
  me = d.me; remember(d);
  const last = chat.at(-1)?.n ?? 0;
  if (heard >= 0) for (const c of chat.filter((c) => c.n > heard && c.f !== me).slice(-3)) { play('click', .8); if (s && !ui.table) { ui.unread++; tellFeed(c.f, `<b>${esc(c.name || FACTIONS[c.f].name)}</b> ${esc(c.text)}`, 9000); } }
  heard = last;
}
async function syncRoom(action: string, extra = {}): Promise<boolean> {
  const poll = action === 'poll', talk = action === 'say' || action === 'name', at = room;
  if (!talk && sending || (poll && (polling || document.querySelector('dialog.reveal')))) return false;
  if (poll) polling = true; else if (!talk) sending = true;
  try {
    const response = await fetch('/api/table', {method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({room,token,action,revision,...extra}),signal:AbortSignal.timeout(10000)});
    const data = await response.json();
    if (at !== room) return false;
    if (!response.ok) throw new Error(data.error);
    if ((poll || talk) && sending) return true;
    netStatus.textContent = ''; if (note) { note = ''; if (!s) render(); }
    if (data.unchanged) { setHere(data.here); return true; }
    if (data.revision <= revision) return true;
    if (talk && document.querySelector('dialog.reveal')) { net.chat = data.chat; heard = data.chat.at(-1)?.n ?? heard; render(); return true; }
    if (action === 'create' || room !== data.room) { room = data.room; window.history.replaceState(null, '', `${location.pathname}#table=${room}`); }
    if (action === 'create') play('select');
    revision = data.revision; canUndo = data.undo ?? 0; clockEnds = data.left !== undefined ? performance.now() + data.left : 0;
    absorb(data); listen(); const asked = net.appeal?.stage; net.appeal = data.appeal; if (data.appeal && data.appeal.stage !== asked) { if (data.appeal.stage === 'asked' && data.appeal.by === me) play('turn', .8); if (data.appeal.stage === 'refused' && data.appeal.f === me) play('error', .7); }
    if (!data.state) {
      if (data.stage !== 'lobby') { leaveRoom(); menu.joinError = 'That game has already begun. If you were playing, open it in the browser you joined with.'; render(); return true; }
      game = data.game; if (s) toMenu(); menu.page = 'room'; render(); return true;
    }
    const next = data.was === game && !!s && !!data.event, quiet = next && !!data.event.pick, same = data.game === game && !!s; game = data.game;
    if (same) render();
    else if (quiet) { // somebody chose a Spellbook while you were planning: nothing of yours is disturbed
      const prev = s!; s = data.state; if (ripe?.s === prev) ripe = { s: s!, f: ripe.f }; if (data.event.f === me) ui.bookAside = false; render(); afterChange(prev, s!);
    } else if (next) {
      if (action !== 'play') document.querySelector<HTMLDialogElement>('dialog.folio[open]:has(section .wax)')?.close(); // an order sheet is about the old position; rulebook and ledgers stay open
      const from = s!.log; if (data.event.f !== me) for (const l of fresh(from, data.state.log).slice(0, 3)) tellFeed(data.event.f, esc(l), 5200, l);
      acceptState(data.state,data.event.f,data.event.cmd);
    } else {
      const back = (action === 'undo' || data.rewound) && !!s; if (!s) { Object.assign(ui, { turnShown: 0, staged: null, handed: null }); markerPos.clear(); scene.home_(); }
      s = data.state; history = []; resetUi(); if (!back) ui.sel = null; scene.rites = !back; clearStage(); render(); scene.rites = true; afterChange(null,s!);
    }
    if (me && net.bots[me] && !document.hidden) setTimeout(() => { if (me && net.bots[me]) void syncRoom('sit'); }, 50); // welcome back: the bot gives your seat up
    paintAppeal(); return true;
  } catch (err) {
    if (at !== room) return false;
    const msg = err instanceof Error && !/fetch|JSON|timed|abort/i.test(err.message) && !(err instanceof SyntaxError) ? err.message : '';
    if (/Table not found|Invalid invitation/.test(msg) && !s) { leaveRoom(); menu.joinError = /found/.test(msg) ? 'There is no such table. Check the code, or ask for a new link.' : 'That link is incomplete. Ask your friend to send it again.'; render(); return false; }
    if (action === 'step' || action === 'late') { wanted = revision + 1; return false; } // somebody else's browser was quicker
    if (!s) { note = msg || 'No connection. Trying again…'; if (!poll) play('error'); if (menu.page === 'online') menu.joinError = note; render(); }
    else { netStatus.textContent = msg || 'Connection lost. Reconnecting…'; if (!poll) play('error'); }
    return false;
  } finally { if (poll) polling = false; else if (!talk) sending = false; }
}
/** The lines a move added to the Log. The server keeps only the last 200. */
function fresh(was: string[], now: string[]) {
  let from = was.length; if (now.length === 200) { const tail = was.slice(-4).join('\n'); for (from = now.length; from > 4 && now.slice(from - 4, from).join('\n') !== tail; from--); }
  return now.slice(from).filter((l) => !/^(Rolls|Battle over|Turn |First Player)/.test(l));
}
window.addEventListener('hashchange', () => location.reload());
const oathSeal = (f: FactionId) => `<button class="oathBtn" style="--c:${C(f)};--p:${P(f)}" ${on(() => chooseAction(f, { type: 'oath' }, 'Unspeakable Oath', null))} ${tipOf(`<h4>${FACTIONS[f].name}: Unspeakable Oath</h4><p>${fmt(OATH_TEXT)}</p>`)} aria-label="Unspeakable Oath, ${FACTIONS[f].name}"><i><img src="./units/${face(f, 'HighPriest')}.webp" alt=""></i><span><b>Sacrifice High Priest</b><small>${humans().length > 1 && !room && f !== seat() ? `${FACTIONS[f].name} · ` : ''}+2 Power</small></span></button>`;
/** One line for everyone who could swear right now. */
const oaths = (list: FactionId[]) => { const able = list.filter((f) => legal(f, { type: 'oath' })); return able.map(oathSeal).join(''); };
/** Dragon Ascending may be used at any time, and Windwalker may take one Spellbook whenever it likes. */
function anytime(list: FactionId[], turn: FactionId | null) {
  const S = s!, out: string[] = [];
  if (list.includes('OW') && S.f.OW && S.seats.some((e) => e !== 'OW' && S.f[e].power > S.f.OW.power && legal('OW', { type: 'dragonAscending', faction: e })))
    out.push(`<button class="plaque sm" style="--c:${C('OW')}" ${on(ascendSheet)} ${tipOf(riteHtml('Dragon Ascending', null, BOOK_TEXT.DragonAscending))}>${medal('DragonAscending')}Dragon Ascending</button>`);
  if (list.includes('WW') && (room || turn === 'WW') && legal('WW', { type: 'takeSpellbook' }))
    out.push(`<button class="plaque sm" style="--c:${C('WW')}" ${on(() => chooseAction('WW', { type: 'takeSpellbook' }, 'Claim free Spellbook', null))} ${tipOf(riteHtml('Claim free Spellbook', null, `One of Windwalker\'s six requirements is free, once per game. Waiting makes it worth more. Its rule: ${FACTIONS.WW.reqs.find((x) => x.id === 'WW_AnyTime')!.text}`))}>Claim free Spellbook<small>${reqProgress('WW', 'WW_AnyTime').toLowerCase()}</small></button>`);
  return out.join('');
}
const dragonTargets = () => s!.seats.filter((e) => e !== 'OW' && legal('OW', { type: 'dragonAscending', faction: e }));
function ascendSheet() {
  const S = s!, list = dragonTargets();
  sheet(FACTIONS.OW.name, `<section><h2>Dragon Ascending</h2><p class="cardtext">${fmt(BOOK_TEXT.DragonAscending)}</p><p>You have ${S.f.OW.power} Power. Whose Power do you match?</p><div class="dchoices">${list.map((e) => `<button class="wax" data-e="${e}">${FACTIONS[e].name} · ${S.f[e].power} Power</button>`).join('')}</div></section>`, C('OW'));
  const d = document.querySelector<HTMLDialogElement>('dialog[open]')!;
  d.querySelectorAll<HTMLElement>('[data-e]').forEach((b) => { b.onclick = () => { d.close(); send('OW', { type: 'dragonAscending', faction: b.dataset.e as FactionId }); }; });
}
function waitingOrders(f: FactionId, p: Prompt) {
  return `<p class="ctx">Waiting for ${FACTIONS[f].name}</p>` +
    (seat() === 'GC' && !tutor && p.kind === 'action' && s!.f.GC.spellbooks.includes('Devolve')
      ? B('Devolve', () => chooseAction('GC', { type:'devolve',units:[] },'Devolve',0),'plaque') : '') + (seat() && !tutor ? anytime([seat()!], null) : '') + (seat() && (!tutor || tutor.course === 'priests') ? oaths([seat()!]) : '');
}

function send(f: FactionId, cmd: Command) {
  if (document.querySelector('dialog.reveal')) return;
  if (room) {
    if (me === f) void syncRoom('play',{cmd});
    return;
  }
  if (tutor && !isBot(f)) {
    const ok = tutor.allows(view(), cmd);
    if (ok !== true) { tutor.hint = ok; play('error'); return render(); }
    tutor.hint = '';
  }
  const r = apply(s!, f, cmd);
  if (!r.ok) { ui.err = r.error; play('error'); return render(); }
  acceptState(r.state, f, cmd);
}

// ---------------------------------------------------------------- The Thousand Forms: one minute to agree
let clockEnds = 0, clockFor = '';
setInterval(() => {
  const p = s && activePrompt(s); if (!s || p?.kind !== 'pledge') { clockFor = ''; if (!room) clockEnds = 0; return; }
  if (!room) { const key = `${s.turn}:${s.log.length - Object.keys(s.pledges!.offers).length}:${p.roll}`.split(':')[0] + p.roll; if (clockFor !== key) { clockFor = key; clockEnds = performance.now() + 60000; } }
  if (!clockEnds) return; const left = Math.max(0, Math.ceil((clockEnds - performance.now()) / 1000)), el = document.querySelector<HTMLElement>('[data-clock]');
  if (el) { el.textContent = `0:${String(Math.min(59, left)).padStart(2, '0')}`; el.classList.toggle('late', left <= 10); if (left <= 10 && left && el.dataset.at !== String(left)) { el.dataset.at = String(left); play('click', .6); } }
  if (left > 0) return;
  if (room) { if (performance.now() - clockEnds > 700) { clockEnds = performance.now() + 2500; void syncRoom('late'); } } // whoever notices first tells the table
  else if (!isBot(p.faction)) { play('error'); send(p.faction, { type: 'pledge', amount: 0 }); }
}, 250);
let riseTimer = 0;
// ---------------------------------------------------------------- the last scene
let ending = false, endAt = 0;
function endWorld(S: GameState, atOnce = false) {
  const w = S.winners ?? []; ending = !atOnce; endAt = performance.now(); setBattleMusic(false);
  if (!atOnce) { document.body.dataset.ending = '1'; setTimeout(() => { if (document.body.dataset.ending) document.body.dataset.ending = 'late'; }, 1500); holdCards(16000); duck(w.length ? -10 : -5, 11500); play('horn', .8, undefined, .8); play('dread', 1, undefined, .7); }
  scene.ruin(S, w, atOnce);
}
/** Forget any show or ending: another position is about to be painted. */
function clearStage() { drop(); ending = false; delete document.body.dataset.ending; document.getElementById('cine')?.classList.remove('show'); }
const showHooks: Hooks = {
  C, hold: holdCards, annihilate: (f, gates, at, life) => scene.annihilate(f, gates, at, life), calm: () => scene.calmDown(), screenOf: (a) => scene.screenOf(a),
  gods: (f) => scene.gods(f).map((p) => scene.toScreen(p)), glint: (f) => { for (const p of scene.gods(f)) scene.glint(p); }, middle: () => ({ x: innerWidth / 2, y: innerHeight / 2 }),
  blocked: () => scene.summoning || !!document.querySelector('dialog.reveal[open]'),
  area: (a) => AREAS[a].name, portrait: (f) => `./units/${patron[f]}.webp`,
  counter: (f, what) => document.querySelector<HTMLElement>(`.cart[data-f="${f}"] [data-key="${what === 'doom' ? 'dm' : 'sg'}-${f}"]`),
  repaint: () => { if (!s) return; const p = activePrompt(s); if (ui.side) paint('boards', () => boards(p)); else { const [l, r] = sides(); paint('cartL', () => carts(l, p)); paint('cartR', () => carts(r, p)); } paint('altar', ui.side ? wideAltar : altar); moveMarkers(); },
};
/** Doom and hidden Elder Signs as the counters should show them now. */
const doomNow = (f: FactionId) => held.doom[f] ?? s!.f[f].doom, signsNow = (f: FactionId) => held.sign[f] ?? s!.f[f].elderSigns.length, powerNow = (f: FactionId) => held.power[f] ?? s!.f[f].power;
const skipShow = (e: Event) => { if (ending && scene.ending && performance.now() - endAt > 1500) { e.preventDefault(); e.stopPropagation(); scene.skipEnd(); } else if (hurry()) holdCards(0); };
addEventListener('pointerdown', skipShow, true); addEventListener('keydown', (e) => { if (['Escape', ' ', 'Enter'].includes(e.key) && (showing() || ending)) { e.preventDefault(); e.stopPropagation(); skipShow(e); } }, true);
// ---------------------------------------------------------------- a turn with nothing left in it ends itself, after a moment to take it back
const GRACE = 2200; let ripe: { s: GameState; f: FactionId } | null = null, waited = 0;
/** 0 to 1 while the turn is about to end itself. Only a move of your own starts it, never an Undo. */
const ending_ = (f: FactionId) => ui.autoEnd && !tutor && ripe?.s === s && ripe?.f === f;
setInterval(() => {
  if (!ripe) return; if (ripe.s !== s || !ui.autoEnd || tutor || !spentTurn(s, ripe.f)) { ripe = null; return; }
  const busy = sending || ui.menu || ui.table || ui.chron || ui.moving || ui.aim || scene.summoning || showing() || cineLeft() > 0 || document.hidden || !!document.querySelector('dialog[open], #aid.show, .holding, #signPeek:popover-open'); if (busy) return;
  waited += 100; document.querySelector<HTMLElement>('#sealBtn.soon')?.style.setProperty('--soon', String(Math.min(1, waited / GRACE)));
  if (waited < GRACE) return; const f = ripe.f; ripe = null; send(f, { type: 'endTurn' });
}, 100);
/** The next player is asked, on the table itself, to hand a finished turn back. */
const appealEl = document.createElement('div'); appealEl.id = 'appeal'; appealEl.setAttribute('aria-live', 'polite'); document.body.append(appealEl);
function paintAppeal() {
  const q = room && s ? net.appeal : undefined, on_ = q?.stage === 'asked' && q.by === me; appealEl.classList.toggle('show', on_);
  const html = on_ ? `<span style="--c:${C(q.f)}">${seal(q.f)}</span><p><b>${esc(whoIs(q.f))}</b> asks to take back their last move.</p><button class="wax" data-yes="1">Allow it</button><button class="wax ghost" data-yes="">Refuse</button>` : ''; if (appealEl.innerHTML !== html) appealEl.innerHTML = html;
}
appealEl.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-yes]'); if (b) void syncRoom('answer', { on: !!b.dataset.yes }).then(paintAppeal); });
/** Your turn has just ended: the button that asks for it back. */
const askBack = () => { const q = net.appeal; if (!room || !q || q.f !== me) return ''; return q.stage === 'open' ? `<button class="undoPl ask" ${on(() => void syncRoom('ask'))} title="Works until ${FACTIONS[q.by].name} moves. Dice and drawn Elder Signs stay.">${medal('undo')}<span>Ask to undo</span></button>` : `<p class="asked">${q.stage === 'asked' ? `Asked ${esc(whoIs(q.by))} for an Undo` : `${esc(whoIs(q.by))} said no`}</p>`; };
function acceptState(state: GameState, f: FactionId, cmd: Command) {
  const next = activePrompt(state);
  if (!isBot(f) && (!next || !('faction' in next) || next.faction !== f)) ui.sel = null; // a bot's move keeps your selection
  if (!room) history.push(s!);
  const prev = s!; s = state; waited = 0; ripe = (room ? f === me : !isBot(f)) && spentTurn(s, f) ? { s, f } : null;
  resetUi(); if (!room) save();
  const current = s;
  const finish = () => {
    const cards = phaseCards(prev, current, { C, repaint: showHooks.repaint, spot: (a) => scene.screenOf(a), heads: (ids) => scene.heads(ids), bless: (a, c, k, how) => scene.bless(a, c, k, how), cheer: (ids, c, step) => scene.cheer(ids, c, step) });
    drop(); const over = current.phase === 'over' && prev.phase !== 'over'; for (const c of cards) c.hold(); let show = plan(prev, current); // the counters wait for the count
    const last = () => {
      document.body.classList.remove('phasing'); if (over) ending = true;
      if (show) holdCards(show.ms); render(); moments(prev, current, stageHooks);
      const played = show ? perform(show, showHooks) : null; afterChange(prev, current); // the next faction's banner waits for the show
      if (!over) return; if (played) void played.then((ok) => { if (ok) endWorld(current); }); else endWorld(current);
    };
    if (cards.length || show?.rites.length) scene.home_(); // what pays is spread over the whole map: step back and see all of it
    if (!cards.length) return last();
    // the turn's phases play out over the board, one card at a time, before anyone has to decide anything
    render(); document.body.classList.add('phasing');
    const next = () => { const c = cards.shift(); if (!c || s !== current) return last(); reveal(c.html, tutor ? 3.6e6 : c.ms, next, 'phase'); c.run(document.querySelector<HTMLElement>('dialog.reveal.phase')!); };
    if (show) { const first = show; show = null; void perform(first, showHooks).then((ok) => { if (!ok || s !== current) return; for (const c of cards) c.hold(); showHooks.repaint(); next(); }); return; } // what was just scored comes before the next Phase
    next();
  };
  if (cmd.type === 'awaken') { // let the god rise before the Spellbook card covers the table
    clearTimeout(riseTimer); document.body.dataset.rise = '1';
    riseTimer = window.setTimeout(() => { if (!scene.summoning) delete document.body.dataset.rise; }, 3300);
  }
  const roll = current.lastRoll;
  if (roll && roll.sequence !== prev.lastRoll?.sequence) {
    setBattleMusic(true);
    // the dice tumble inside the war table, over the armies as they stood when the dice were thrown
    document.body.classList.add('battle', 'rolling');
    if (ui.staged !== roll.area) { ui.staged = roll.area; scene.stage(roll.area); }
    return rollStage(prev, current, roll, finish);
  }
  if (cmd.type === 'desecrate' && current.lastDesecrate) {
    const { area, roll, target, success } = current.lastDesecrate;
    rollSound(1);
    return reveal(`<h3>Desecration · ${AREAS[area].name}</h3>
      ${die(roll, 0, 0, false)}<p>Roll ${target} or lower · ${pl(target, 'Unit')}</p>
      <strong>${success ? 'Desecrated' : roll <= target ? 'Failed · No tokens left' : 'Failed'} · Rolled ${roll}</strong>${isBot(f) ? '' : '<p class="goOn">Click to continue</p>'}`, isBot(f) ? 2400 : 8000, finish, success ? 'won' : 'lost');
  }
  if (cmd.type === 'dreadCurse') {
    const line = [...current.log].reverse().find((l) => l.startsWith('Dread Curse of Azathoth on')) ?? '', dice = (line.split('rolled ')[1] ?? '').split(', ').map(Number).filter(Boolean), n = (k: string) => dice.filter((d) => result(d) === k).length;
    rollSound(dice.length); scene.flare(C('OW'));
    return reveal(`<h3>Dread Curse · ${AREAS[cmd.area].name}</h3><span class="pool curseDice">${dice.map((d, i) => die(d, i, 0)).join('')}</span><strong>${pl(n('kill'), 'Kill')} · ${pl(n('pain'), 'Pain')}</strong>`, 2400, finish);
  }
  if (cmd.type === 'buildGate' || cmd.type === 'summon') {
    updateBoard();
    const gate = cmd.type === 'buildGate';
    const image = gate ? './hud/gate.png' : `./units/${cmd.unit}.webp`;
    return reveal(`<img class="arrival" src="${image}" alt="">
      <h3>${gate ? 'Gate built' : UNIT_DEFS[cmd.unit].name + ' summoned'}</h3>
      ${FACTIONS[f].name} · ${AREAS[cmd.area].name}`, 1050, finish);
  }
  finish();
}

/** Each side throws its own dice. Then the war table drops out of the way and the armies strike, one after the other. */
function rollStage(prev: GameState, current: GameState, roll: Roll, finish: () => void) {
  const before = prev.battle?.rolls, same = (x?: number[], y?: number[]) => !!x && !!y && String(x) === String(y);
  const w: War = { S: current.battle ? current : prev, area: roll.area, A: roll.attacker, D: roll.defender, exempt: (current.battle ?? prev.battle)?.exempt ?? [] };
  reveal(warTable(null, w, roll), 3.6e6, finish, 'warRoll');
  const d = document.querySelector<HTMLDialogElement>('dialog.reveal.warRoll')!; let fighting = false, timer = 0;
  const wait = (ms: number, fn: () => void) => { timer = window.setTimeout(() => { if (d.isConnected) fn(); }, ms); };
  d.onclick = () => { if (fighting) d.close(); }; d.oncancel = (e) => { if (!fighting) e.preventDefault(); };
  d.addEventListener('close', () => clearTimeout(timer));
  const sides = (['A', 'D'] as const).map((k) => {
    const f = k === 'A' ? roll.attacker : roll.defender, dice = k === 'A' ? roll.attack : roll.defense, el = d.querySelector<HTMLElement>(k === 'A' ? '.ws.att' : '.ws.def')!, pool = el.querySelector<HTMLElement>('.pool')!, score = el.querySelector<HTMLElement>('.score')!;
    return { k, f, dice, el, pool, score, html: pool.innerHTML, words: score.innerHTML, done: !dice.length || same(before?.[k], dice), human: room ? me === f : !isBot(f) };
  });
  const redo = sides.some((x) => x.done && x.dice.length); // Channel Power: only the changed dice are thrown again
  for (const x of sides) if (!x.done) {
    x.pool.innerHTML = x.dice.map(() => '<span class="well blank"></span>').join(''); x.score.classList.remove('late');
    x.score.innerHTML = x.human ? `<button class="wax red rollBtn">Roll ${x.dice.length === 1 ? 'your die' : `your ${x.dice.length} dice`}</button>` : `${FACTIONS[x.f].name} picks up ${x.dice.length === 1 ? 'a die' : `${x.dice.length} dice`}…`;
    x.score.querySelector('button')?.addEventListener('click', (e) => { e.stopPropagation(); cast(x); });
  }
  const quiet = d.querySelector<HTMLElement>('footer p')!, say = (t: string) => { quiet.innerHTML = t; };
  const ask = () => {
    const left = sides.filter((x) => !x.done); if (!left.length) return wait(redo ? 1500 : 1900, fight);
    const mine = left.find((x) => x.human); say(mine ? `<b style="color:${C(mine.f)}">${FACTIONS[mine.f].name}</b>, throw your dice · 6 is a Kill, 4 or 5 a Pain, 1 to 3 a Miss` : '6 is a Kill, 4 or 5 a Pain, 1 to 3 a Miss');
    d.querySelector<HTMLElement>('.rollBtn')?.focus();
    const bot = left.find((x) => !x.human); if (bot && (bot.k === 'A' || !left.some((x) => x.k === 'A'))) wait(tutor ? 1500 : 1000, () => cast(bot));
  };
  const cast = (x: (typeof sides)[number]) => {
    if (x.done) return; x.done = true; clearTimeout(timer); x.pool.innerHTML = x.html; x.score.innerHTML = x.words; x.score.classList.add('late');
    x.score.style.setProperty('--d', `${Math.min(11, x.dice.length) * 38 + 850}ms`); rollSound(x.dice.length, 0, x.k === 'A' ? -.25 : .25); wait(Math.min(11, x.dice.length) * 38 + 1050, ask);
  };
  const fight = () => {
    if (redo) return d.close();
    fighting = true; d.classList.add('fighting'); document.body.classList.add('fighting');
    d.addEventListener('close', () => document.body.classList.remove('fighting'));
    const line = document.createElement('p'); line.className = 'clashLine'; d.append(line);
    const turn = (i: number) => {
      if (i > 1) return wait(350, () => d.close()); const f = sides[i].f, n = (r: string) => sides[i].dice.filter((v) => result(v) === r).length;
      line.style.setProperty('--c', C(f)); line.innerHTML = `${seal(f)}<b>${FACTIONS[f].name} strikes</b><span>${pl(n('kill'), 'Kill')} · ${pl(n('pain'), 'Pain')}</span><small>Click to skip</small>`;
      line.classList.remove('in'); void line.offsetWidth; line.classList.add('in');
      wait(Math.min(3800, scene.clash(roll.area, [roll.attacker, roll.defender], f)) + 250, () => turn(i + 1));
    };
    wait(450, () => turn(0));
  };
  d.addEventListener('keydown', (e) => { if (e.key !== ' ' && e.key !== 'Enter') return; e.preventDefault(); if (fighting) d.close(); else d.querySelector<HTMLElement>('.rollBtn')?.click(); });
  ask();
}

// Commit the command once. Keep the old controls inert until the result is visible.
function reveal(html: string, ms: number, finish: () => void, cls = '') {
  tip.style.display = 'none'; rite.classList.remove('show');
  const d = document.createElement('dialog');
  d.className = 'reveal ' + cls;
  d.innerHTML = html;
  document.body.append(d);
  d.showModal();
  const timer = window.setTimeout(() => d.close(), ms);
  d.onclick = () => d.close();
  d.onclose = () => { clearTimeout(timer); d.remove(); finish(); };
}

const legal = (f: FactionId, cmd: Command) => apply(s!, f, cmd).ok;

// ---------------------------------------------------------------- zones

/** A touch smaller than full size on big screens. Small windows keep every bit of size they have. */
const hudScale = () => { const x = Math.min(1, innerWidth / 1920, innerHeight / 1080); return x > .8 ? Math.max(.8, x * .94) : x; };
type Zone = { el: HTMLElement; html: string; h: (() => void)[]; tips: string[] };
const Z: Record<string, Zone> = {};
const hud = document.getElementById('hud')!;
function fitHud() {
  document.documentElement.style.setProperty('--hud-scale', String(hudScale()));
  document.documentElement.style.setProperty('--extra', `${innerWidth / hudScale() - 1920}px`);
}
fitHud();
window.addEventListener('resize', fitHud);
let cur: Zone | null = null;
function zoneOf(id: string) {
  if (!Z[id]) { const el = document.createElement('div'); el.id = 'z-' + id; el.className = 'zone empty'; hud.append(el); Z[id] = { el, html: '\u0000', h: [], tips: [] }; }
  return Z[id];
}
/** Rebuild a zone's handlers every render, but only touch its DOM when its markup changed. */
function paint(id: string, build: () => string) {
  const z = zoneOf(id), prev = cur; cur = z; z.h = []; z.tips = [];
  const html = build(); cur = prev;
  if (html !== z.html) {
    const typed = [...z.el.querySelectorAll<HTMLInputElement>('input[type=text]')].map((x) => ({ id: x.id, v: x.value, was: x.defaultValue, at: x === document.activeElement ? x.selectionStart : null })); // half-written words survive a repaint
    z.el.innerHTML = html; z.html = html; z.el.classList.toggle('empty', !html); juice(z.el);
    for (const x of typed) { const el = document.getElementById(x.id) as HTMLInputElement | null; if (!el) continue; if (x.v !== x.was) el.value = x.v; if (x.at !== null) { el.focus(); el.setSelectionRange(x.at, x.at); } }
    if (['reqs', 'overlay', 'orders'].includes(id)) markTerms(z.el); }
}
const on = (fn: () => void) => `data-h="${cur!.el.id}|${cur!.h.push(fn) - 1}"`;
const hold = (fn: () => void, ms: number) => `data-hold="${cur!.el.id}|${cur!.h.push(fn) - 1}" style="--hold:${ms}ms"`;
const tipOf = (html: string) => html ? `data-tip="${cur!.el.id}|${cur!.tips.push(html) - 1}"` : '';
const zoneFor = (ref: string) => { const [id, i] = ref.split('|'); return { z: Z[id.slice(2)], i: Number(i) }; };

document.addEventListener('click', (e) => {
  const el = (e.target as HTMLElement).closest('[data-h]') as HTMLElement | null;
  if (!el || (el as HTMLButtonElement).disabled) return;
  const { z, i } = zoneFor(el.dataset.h!); z?.h[i]?.();
});
// Press-and-hold confirmation (Pass, Ritual, Abandon game): a ring fills; releasing early cancels.
let holdTimer = 0;
document.addEventListener('pointerdown', (e) => {
  const el = (e.target as HTMLElement).closest('[data-hold]') as HTMLElement | null;
  if (!el) return;
  const { z, i } = zoneFor(el.dataset.hold!), ms = parseFloat(getComputedStyle(el).getPropertyValue('--hold')) || 800;
  el.classList.add('holding'); play('dread', 0.5);
  holdTimer = window.setTimeout(() => { el.classList.remove('holding'); z?.h[i]?.(); }, ms);
});
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) document.addEventListener(ev, () => { clearTimeout(holdTimer); document.querySelectorAll('.holding').forEach((x) => x.classList.remove('holding')); }, true);
// Rite tooltips: full card text and outcome preview above the hovered control.
const rite = document.createElement('div'); rite.id = 'rite'; document.body.append(rite);
document.addEventListener('pointerover', (e) => {
  const over = ((e.target as HTMLElement).closest<HTMLElement>('[data-over]')?.dataset.over || null) as AreaId | null; if (over !== ui.over) { ui.over = over; lightFlight(); }
  const el = (e.target as HTMLElement).closest('[data-term], [data-tip]') as HTMLElement | null;
  if (!el || document.querySelector('.replayTray')) { rite.classList.remove('show'); return; }
  if (e.relatedTarget instanceof Node && el.contains(e.relatedTarget)) return;
  const html = el.dataset.term?.startsWith('unit:') ? unitCard(el.dataset.term) : el.dataset.term ? termHtml(el.dataset.term) : (() => { const { z, i } = zoneFor(el.dataset.tip!); return z?.tips[i]; })(); if (!html) return;
  const host = el.closest('dialog') ?? document.body; if (rite.parentElement !== host) host.append(rite); // a tooltip outside an open dialog would sit under it
  rite.innerHTML = html; rite.classList.toggle('unitCard', !!el.dataset.term?.startsWith('unit:')); rite.scrollTop = 0; rite.classList.add('show');
  const r = el.getBoundingClientRect(), w = rite.offsetWidth, h = rite.offsetHeight;
  const beside = r.top < h + 20 && innerHeight - r.bottom < h + 20;
  if (beside) {
    rite.style.left = `${Math.max(8, r.left > w + 16 ? r.left - w - 10 : Math.min(innerWidth - w - 8, r.right + 10))}px`;
    rite.style.top = `${Math.max(8, Math.min(innerHeight - h - 8, r.top - h / 2))}px`;
    return;
  }
  const above = r.top - h - 12 > 8;
  rite.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  rite.style.top = `${above ? r.top - h - 12 : Math.min(innerHeight - h - 8, r.bottom + 12)}px`;
});

document.addEventListener('contextmenu', (e) => { if (!(e.target as HTMLElement).closest('input, textarea')) e.preventDefault(); }); // the right button turns the camera
document.addEventListener('dragstart', (e) => e.preventDefault());
document.addEventListener('wheel', e => {
  if (rite.classList.contains('show') && rite.scrollHeight > rite.clientHeight) {
    e.preventDefault();
    rite.scrollTop += e.deltaY;
  }
}, { passive: false });

// ---------------------------------------------------------------- helpers

const pl = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
const esc = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const B = (label: string, fn: () => void, cls = '') => `<button class="${cls}" ${on(fn)}>${label}</button>`;
const unitsAt = (a: string, f?: FactionId) => Object.values(s!.units).filter((u) => u.loc === a && (!f || u.faction === f));
const unitsIn = (S: GameState, a: string, f: FactionId) => Object.values(S.units).filter((u) => u.loc === a && u.faction === f);
const mapUnits = (f: FactionId) => Object.values(s!.units).filter((u) => u.faction === f && isArea(u.loc));
const name = (u: Unit) => UNIT_DEFS[u.type].name + (s!.gates.some((g) => g.controller === u.id) ? ' (Gate)' : '');
const val = (id: string) => (document.getElementById(id) as HTMLInputElement | null)?.value ?? '';
const art = (u: Unit) => `./units/${face(u.faction, u.type)}.webp`;
const gooInPlay = (f: FactionId, t: UnitType) => Object.values(s!.units).some((u) => u.faction === f && u.type === t && (isArea(u.loc) || u.loc === 'submerged'));
// Card text behind an order, for the rite tooltip.
const CARD_TEXTS = [...Object.values(BOOK_TEXT), ...Object.values(FACTION_TEXT).flatMap((x) => [x.ability, ...x.goos.flatMap((g) => [g.awaken, ...g.abilities])])];
const fullFor = (t: string) => CARD_TEXTS.find((x) => { const h = x.slice(0, x.indexOf(' (')).replace(/^How to Awaken /, 'Awaken '); return h.length > 3 && (t.startsWith(h) || t.startsWith(h.replace(/^The /, ''))); });
// Core Actions (rulebook), shown in full on hover.
const CORE: Record<string, string> = {
  move: 'Move (Action): Pay 1 Power per Unit moved. Each moved Unit goes to an adjacent Area. Moving out of an Area leaves any Gate your Unit controlled there uncontrolled.',
  oath: OATH_TEXT,
  recruit: 'Recruit a Cultist (Action: Cost 1): Place an Acolyte Cultist from your Pool in any Area where you have a Unit (or anywhere if you have no Units on the map).',
  buildGate: 'Build a Gate (Action: Cost 3): Place a Gate in an Area that has none, where you have a Cultist. That Cultist controls the Gate.',
  summon: 'Summon a Monster (Action: Cost varies): Place a Monster from your Pool at a Gate you control. Pay its cost.',
  battle: 'Battle (Action: Cost 1): Declare Battle against one enemy faction in an Area where both of you have Units. Both sides roll Combat dice: 6 = Kill, 4-5 = Pain, 1-3 = Miss. Killed Units are eliminated; Pained Units retreat to an adjacent Area without enemy Units.',
  capture: 'Capture (Action: Cost 1): If your Monster or Great Old One shares an Area with an enemy Cultist and no enemy Monster or Great Old One protects it, take the Cultist. During Gather Power it returns to its owner and gives you 1 Power.',
  controlGate: 'Control a Gate (free): Put your Cultist on an uncontrolled Gate in its Area.',
  abandonGate: 'Abandon a Gate (free): Your Cultist leaves the Gate. Every faction earns 1 Power per abandoned Gate during Gather Power.',
  payForSpellbook: 'Crawling Chaos Spellbook requirement: As your Action for a Round, pay 4 Power / pay 6 Power (You may earn both Spellbooks in a single Action by paying 10 Power).',
  sacrificeTwo: 'Black Goat Spellbook requirement: As your Action for a Round, eliminate 2 of your Cultists.',
  grantDoom: 'Yellow Sign Spellbook requirement: As your Action for a Round, select another player. That player gains three Doom points.',
  revealElderSigns: 'Elder Signs: Reveal them at any time to add their hidden values (1 to 3 each) to your Doom.',
};
const riteHtml = (title: string, cost: number | string | null, text: string | undefined, preview = '', reason = '') =>
  `<h4>${esc(title)}</h4>${cost !== null && cost !== '' ? `<div class="rc">${glyph('power')} ${typeof cost === 'number' ? `${cost} Power` : esc(String(cost))}</div>` : ''}${text ? `<p>${fmt(text)}</p>` : ''}${preview}${reason ? `<p class="why">${esc(reason)}</p>` : ''}`;

// ---------------------------------------------------------------- 3D

const tip = document.getElementById('tip')!;
const scene = new BoardScene(document.getElementById('stage')!, (a) => clickArea(a), (a, x, y) => {
  if (!s || !a) { tip.style.display = 'none'; if (s) updateBoard(); return; }
  const g = s.gates.find((q) => q.area === a);
  const rows = s.seats.map((f) => { const us = unitsAt(a, f); if (!us.length) return ''; const n = new Map<string, number>(); for (const u of us) n.set(UNIT_DEFS[u.type].name, (n.get(UNIT_DEFS[u.type].name) ?? 0) + 1); return `<div style="color:${C(f)}">${[...n].map(([k, v]) => `${v} ${esc(k)}`).join(', ')}</div>`; }).join('');
  const piece = scene.hoverUnit && s.units[scene.hoverUnit];
  tip.innerHTML = piece ? scout(piece, a) : `<b>${AREAS[a].name}</b>${AREAS[a].ocean ? ' <span class="muted">Ocean</span>' : ''}<div class="muted">${g ? (g.controller ? `Gate of ${FACTIONS[s.units[g.controller].faction].name}` : 'Abandoned Gate') : 'No Gate'}${s.desecrated.includes(a) ? ' · Desecrated' : ''}${s.iceAge === a ? ' · Ice Age: enemies of Windwalker pay 1 more here' : ''}</div>${rows}`;
  tip.classList.toggle('unit', !!piece); tip.style.display = 'block'; tip.style.left = `${Math.min(x + 16, innerWidth - tip.offsetWidth - 8)}px`; tip.style.top = `${y + 12 + tip.offsetHeight < innerHeight - 8 ? y + 12 : Math.max(8, y - tip.offsetHeight - 16)}px`; // above the pointer when there is no room below
  updateBoard();
});
/** Prompts that take an ordinary Action: a turn, or Sleeper's Energy Nexus just before a Battle. */
const acting = (p: Prompt | null | undefined): p is Extract<Prompt, { kind: 'action' | 'nexus' }> => p?.kind === 'action' || p?.kind === 'nexus';
/** Areas a prompt lets you click. */
function promptAreas(p: Prompt | undefined): AreaId[] {
  if (p?.kind === 'setup') return p.areas;
  if (p?.kind === 'serpentReturn') return M(s!).areas;
  if (p?.kind === 'deathBelow') return M(s!).areas.filter((a) => unitsAt(a, p.faction).length > 0);
  if (p?.kind === 'curseRetreat') return M(s!).adj[s!.curse!.area];
  if (p?.kind === 'howl') return M(s!).adj[s!.battle!.area];
  return [];
}
/** Whether a click on this Unit would pick it (or put it back). Those are the ones a near miss still hits. */
const movable = (id: string) => { const p = s && activePrompt(s), u = s?.units[id]; if (p && flight(p)?.units.includes(id)) return true; return !!p && !!u && !waitingOn(p) && !ui.aim && acting(p) && u.faction === p.faction && isArea(u.loc) && (p.kind === 'action' || u.loc === p.area) && !s!.turnState.mainDone && s!.f[p.faction].power > 0 && !(ui.picked.size && targets().has(u.loc)); };
scene.eager = movable;
// Clicking a standee: pick it to move, mark it for losses, or select its Area.
scene.onUnit = (id) => {
  if (!s) return false;
  const p = activePrompt(s), u = s.units[id];
  if (waitingOn(p)) return false;
  if (flight(p)?.units.includes(id)) { pickRunner(id); return true; }
  if (p?.kind === 'assign' && s.battle && u.loc === s.battle.area) {
    const owner = p.side === 'A' ? s.battle.attacker : s.battle.defender;
    return u.faction === owner; // losses are chosen on the war table
  }
  if (ui.aim) return false;
  if (acting(p) && u.faction === p.faction && isArea(u.loc) && (p.kind === 'action' || u.loc === p.area) &&
      !s.turnState.mainDone && s.f[p.faction].power > 0) {
    if (ui.picked.size && targets().has(u.loc)) return false;
    if (!ui.picked.has(id) && !pickable(id)) { render(); return true; }
    ui.moving = true;
    if (ui.moves.some((m) => m.unit === id)) ui.moves = ui.moves.filter((m) => m.unit !== id);
    else if (ui.picked.has(id)) ui.picked.delete(id); else { ui.picked.add(id); ui.sel = u.loc; }
    if (!ui.moves.length && !ui.picked.size) ui.moving = false;
    ui.err = ''; render(); return true;
  }
  return false;
};
const skipHint = document.createElement('div'); skipHint.id = 'skipRite'; skipHint.textContent = 'Click to skip'; document.body.append(skipHint);
let riteAt = 0;
const riteSounds: Partial<Record<UnitType, [Parameters<typeof play>[0], number][]>> = { Cthulhu: [['submerge', .7], ['dread', .8]], Nyarlathotep: [['dread', .75], ['gate', .6]], ShubNiggurath: [['ritual', .8], ['gate', .55]], Hastur: [['dread', 1], ['gate', .8]], YogSothoth: [['portal', .8], ['chorus', .8]], Tsathoggua: [['snore', .85], ['ritual', .6]], RhanTegoth: [['freeze', .75], ['troll', .7]], Ithaqua: [['gale', .9], ['freeze', 1]], KingInYellow: [['ritual', 1.1], ['dread', 1.15]] };
/** Each new god has a voice of its own. */
const roars: Partial<Record<UnitType, [Parameters<typeof play>[0], number]>> = { KingInYellow: ['roar', 1.15], Cthulhu: ['roar', .8], YogSothoth: ['curse', .6], Tsathoggua: ['growl', .55], RhanTegoth: ['troll', .7], Ithaqua: ['screech', .5] };
scene.onRite = (beat, type, f, a) => {
  if (beat === 'start') {
    riteAt = performance.now(); document.body.classList.add('summoning'); document.body.dataset.rise = '1'; clearTimeout(riseTimer); holdCards(8000); duck(-9, 6800);
    for (const [name, rate] of riteSounds[type] ?? []) play(name, 1, undefined, rate);
    scene.flare(C(f), 5.2);
  }
  if (beat === 'bolt') play('battle', .5, undefined, .9 + Math.random() * .3);
  if (beat === 'roar') { { const [name, rate] = roars[type] ?? ['roar', .95]; play(name, 1.2, undefined, rate); } sting(f, .8); titleCard(UNIT_DEFS[type].name, `in ${AREAS[a].name}`, C(f), 'big', { over: 'A Great Old One awakens', god: type }); holdCards(3400); }
  if (beat === 'end') { document.body.classList.remove('summoning'); delete document.body.dataset.rise; holdCards(cineLeft() > 900 ? 900 : cineLeft()); }
};
scene.onEnd = (beat) => {
  if (!ending) return; const w = s?.winners ?? [], win = w[0];
  if (beat === 'strike') { play('bolt', 1.3, undefined, .8); play('slam', 1.3, undefined, .7); play('ritual', 1, undefined, .75); setTimeout(() => play('gate', 1, undefined, .55), 500); }
  if (beat === 'burst') { play('slam', 1.5, undefined, .55); play('battle', 1, undefined, .7); play('chorus', 1.2, undefined, .8); play('gale', .8, undefined, .7); }
  if (beat === 'rise') { play('portal', .9, undefined, .7); play('chorus', 1.1, undefined, .65); }
  if (beat === 'roar') { play('roar', 1.5, undefined, .62); play('slam', 1.2, undefined, .6); play('victory', 1.1); if (win) sting(win, 1); titleCard(`${w.map((x) => FACTIONS[x].name).join(' & ')} ${w.length > 1 ? 'triumph' : 'triumphs'}`, 'The stars are right', C(win), 'doom'); }
  if (beat === 'spared') { play('wind', 1); play('victory', .6, undefined, .85); titleCard('Humanity endures', 'No god held all six Spellbooks', '#e8e2d4', 'doom'); }
  if (beat === 'done') { ending = false; document.getElementById('cine')?.classList.remove('show'); delete document.body.dataset.ending; holdCards(0); render(); }
};
const skipRite = (e: Event) => { if (scene.summoning && performance.now() - riteAt > 500) { e.preventDefault(); e.stopPropagation(); scene.skipRite(); holdCards(1100); } };
addEventListener('pointerdown', skipRite, true); addEventListener('keydown', (e) => { if (['Escape', ' ', 'Enter'].includes(e.key)) skipRite(e); }, true);
const stageHooks = {
  flyTo: (a: AreaId, z?: number) => { if (!ui.side) scene.flyTo(a, z); }, // the framing beside the boards already shows every Area
  punch: () => scene.fovPunch(),
  gateAt: (a: AreaId) => scene.screenOf(a),
  flare: (color: string) => scene.flare(color),
  rite: () => scene.summoning, omen: (kind: 'ice' | 'curse' | 'beyond', a: AreaId, from?: AreaId) => scene.omen(kind, a, from),
  marker: (f: FactionId) => document.querySelector<HTMLElement>(`#z-altar .dm[data-f="${f}"]`),
  pip: (f: FactionId) => document.querySelector<HTMLElement>(`.cart[data-f="${f}"] .pips i:nth-child(${s!.f[f].spellbooks.length || 1})`),
};

function updateBoard() {
  if (!s) return;
  const hover = scene.hovered;
  const preview = ui.moving && hover && ui.picked.size && [...ui.picked].every((id) => reach(s!.units[id]).has(hover)) ? hover : null;
  const run = flight();
  if (run) { const id = runner(run); scene.plan(s, new Set(id ? [id] : []), run.units.filter((u) => ui.retreat[u]).map((u) => ({ unit: u, to: ui.retreat[u] })), id && hover && run.to.includes(hover) ? hover : null); }
  else scene.plan(s, ui.moving ? ui.picked : new Set(), ui.moves, preview);
  lightFlight();
  scene.sync(s, highlights());
  syncLabels();
}
function reach(u: Unit) { return moveTargets(s!, u); }
function targets(): Set<AreaId> {
  const t = new Set<AreaId>();
  if (!s || !ui.moving || !ui.picked.size) return t;
  const sets = [...ui.picked].map((id) => reach(s!.units[id]));
  for (const a of sets[0] ?? []) if (sets.every((x) => x.has(a))) t.add(a);
  return t;
}
function highlights(): Map<string, string> {
  const h = new Map<string, string>();
  const p = s && activePrompt(s);
  if (!s || !p) return h;
  const f = 'faction' in p && p.faction ? p.faction : null;
  if (ui.sel) h.set(ui.sel, f ? FACTIONS[f].color : '#ffffff');
  for (const a of targets()) h.set(a, '#6fd08c');
  if (p.kind !== 'curseRetreat' && p.kind !== 'howl') for (const a of ui.aim ? ui.aim.areas : promptAreas(p)) if (a !== ui.sel || ui.aim) h.set(a, '#6fd08c');
  for (const m of ui.moves) h.set(m.to, '#c9aa6e');
  if (p.kind === 'retreat' && s.battle) { const free = retreatDests(p.side); for (const a of M(s).adj[s.battle.area]) if (!free.includes(a)) h.set(a, '#4a4a4a'); }
  if (p.kind === 'ghrothPlace') for (const a of M(s).areas) if (!h.has(a)) h.set(a, '#6fd08c55');
  if (s.battle) h.set(s.battle.area, '#e0614f');
  return h;
}

/** Units that have to flee: who they are and where they may go, whoever decides it. */
function flight(p = s ? activePrompt(s) : undefined): { units: string[]; to: AreaId[] } | null {
  if (!s || !p || waitingOn(p)) return null;
  if (p.kind === 'retreat' && s.battle) return { units: painedNow(p.side), to: retreatDests(p.side) };
  return p.kind === 'curseRetreat' ? { units: p.units, to: promptAreas(p) } : null;
}
/** The Unit the next click on an Area sends. Nobody is picked in advance, except when there is only one Unit in all. */
const runner = (x: { units: string[] }): string | null => x.units.find((id) => ui.picked.has(id)) ?? (x.units.length === 1 && !ui.retreat[x.units[0]] ? x.units[0] : null);
function pickRunner(id: string) { const had = ui.picked.has(id); ui.picked.clear(); if (!had) ui.picked.add(id); ui.err = ''; play('click', .6); render(); }
function fleeTo(x: { units: string[]; to: AreaId[] }, a: AreaId) {
  const id = runner(x) ?? (x.units.length === 1 ? x.units[0] : null);
  if (!id) { ui.err = 'Click a Unit first, then the Area it runs to.'; play('error', .6); return render(); }
  ui.err = ''; ui.retreat[id] = a; ui.picked.clear(); play('click', .6); render();
}
/** The map shows where they can run: amber to choose, green where somebody goes. */
function lightFlight() {
  const p = s ? activePrompt(s) : undefined, x = flight(p);
  if (!x && p?.kind === 'howl' && !waitingOn(p)) { const to = ui.retreat.howl; return scene.lightAreas({ open: promptAreas(p).filter((a) => a !== to), chosen: to ? [to] : [], over: ui.over ?? scene.hovered }); }
  if (!x) return scene.lightAreas(null);
  const chosen = [...new Set(x.units.map((id) => ui.retreat[id]).filter(Boolean))], done = x.units.every((id) => ui.retreat[id]) && !runner(x);
  scene.lightAreas({ open: done ? [] : x.to.filter((a) => !chosen.includes(a)), chosen, over: ui.over ?? scene.hovered });
}

function clickArea(a: AreaId) {
  if (!s) return;
  const p = activePrompt(s);
  if (p?.kind === 'retreat' && s.battle) { // send the picked Unit to the clicked Area
    if (waitingOn(p)) return;
    if (retreatDests(p.side).includes(a)) return fleeTo(flight(p)!, a);
    const foe = p.side === 'A' ? s.battle.defender : s.battle.attacker; ui.err = M(s).adj[s.battle.area].includes(a) ? `${FACTIONS[foe].name} is in ${AREAS[a].name}. Retreat somewhere without them.` : `${AREAS[a].name} is not next to this Battle.`; play('error'); render();
    return;
  }
  if (ui.aim) { const aim = ui.aim; if (!aim.areas.includes(a)) { ui.err = 'Choose one of the glowing Areas, or press Esc.'; return render(); } ui.aim = null; return aim.go(a); }
  if (p?.kind === 'curseRetreat') { if (promptAreas(p).includes(a) && !waitingOn(p)) fleeTo({ units: p.units, to: promptAreas(p) }, a); return; }
  if (p?.kind === 'howl') { if (promptAreas(p).includes(a)) { ui.retreat.howl = a; render(); } return; }
  if (ui.moving && ui.picked.size) {
    const ok = [...ui.picked].every((id) => reach(s!.units[id]).has(a));
    ui.err = '';
    if (ok) { for (const id of ui.picked) { ui.moves = ui.moves.filter((m) => m.unit !== id); ui.moves.push({ unit: id, to: a }); } ui.picked.clear(); play('click', 0.6); return render(); }
    ui.err = 'Out of range. Each unit moves once per Action. Choose a highlighted destination.';
    return render();
  }
  ui.err = '';
  ui.sel = a; if (!ui.moving) ui.picked.clear(); render();
}

// ---------------------------------------------------------------- region labels: gate marker at rest, name on demand

const labelLayer = document.createElement('div'); labelLayer.id = 'labels'; document.getElementById('stage')!.after(labelLayer);
const labelEls = new Map<string, HTMLElement>();
labelLayer.addEventListener('click', (e) => { const a = (e.target as HTMLElement).closest<HTMLElement>('[data-take]')?.dataset.take as AreaId | undefined, p = s && activePrompt(s); if (a && p?.kind === 'action' && !waitingOn(p)) takeGate(p.faction, a); });
function syncLabels() {
  if (!s) { labelLayer.innerHTML = ''; labelEls.clear(); return; }
  const S = s, tg = targets(), p = activePrompt(S), mine = p?.kind === 'action' && !waitingOn(p) ? new Set(openGates(p.faction).map((g) => g.area)) : new Set<AreaId>();
  const lit = highlights(); scene.wraps = S.battle ? [] : ['NorthPacific', 'IndianOcean'].filter((a) => ui.sel === a || lit.has(a) || scene.hoverArea === a) as AreaId[];
  const dests = ui.aim ? ui.aim.areas : p?.kind === 'retreat' && S.battle ? retreatDests(p.side) : promptAreas(p);
  for (const a of M(S).areas) {
    let el = labelEls.get(a);
    if (!el) { el = document.createElement('div'); el.dataset.area = a; labelLayer.append(el); labelEls.set(a, el); }
    const barred = p?.kind === 'retreat' && !!S.battle && M(S).adj[S.battle.area].includes(a) && !dests.includes(a);
    const show = barred || ui.sel === a || tg.has(a) || S.battle?.area === a || dests.includes(a as AreaId) || ui.moves.some((m) => m.to === a);
    const cls = ['rl', show ? 'show' : '', S.iceAge === a ? 'frozen' : '', ui.sel === a ? 'sel' : '', S.gates.some((g) => g.area === a) ? 'gated' : '', S.battle?.area === a ? 'war' : '', tg.has(a) || dests.includes(a as AreaId) ? 'tgt' : '', barred ? 'no' : ''].join(' ');
    const holds = S.gates.find((g) => g.area === a), owner = holds?.controller ? S.units[holds.controller].faction : null;
    const plates = S.battle ? '' : S.seats.filter((f) => unitsAt(a, f).length).map((f) => { const n = unitsAt(a, f).length, foe = S.seats.find((e) => e !== f && unitsAt(a, e).length) ?? S.seats.find((e) => e !== f)!, might = combatOf(S, f, a, foe); return `<i class="plate" style="--c:${C(f)};--p:${P(f)}">${seal(f)}<b>${n}</b>${might ? `<img src="./hud/battle.png" alt=""><b>${might}</b>` : ''}${owner === f ? '<img class="g" src="./hud/gate.png" alt="">' : ''}</i>`; }).join('') + (!S.battle && S.desecrated.includes(a) && S.seats.some((f) => unitsAt(a, f).length) ? '<i class="plate holy"><img class="g" src="./hud/YS.png" alt="">Desecrated</i>' : '') + (holds && !owner ? mine.has(a) ? `<button class="plate take" data-take="${a}"><img class="g" src="./hud/gate.png" alt="">Take this Gate</button>` : '<i class="plate open"><img class="g" src="./hud/gate.png" alt="">Empty Gate</i>' : '');
    const html = `<span class="an">${AREAS[a].name}</span>${plates ? `<span class="plates">${plates}</span>` : ''}`;
    if (el.className !== cls) el.className = cls;
    if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
    if (scene.twinAt(a)) { // the piece of this ocean on the far side of the board
      const k = `${a}~`; let far = labelEls.get(k); if (!far) { far = document.createElement('div'); far.dataset.area = a; labelLayer.append(far); labelEls.set(k, far); }
      const fc = `${cls.replace(' gated', '')} far`, fh = `<span class="an">${AREAS[a].name}</span>${plates ? `<span class="plates">${plates.replace(/<button[^]*?<\/button>/g, '')}</span>` : ''}<span class="farTag">${a === 'IndianOcean' ? '← ' : ''}same Area as the far side${a === 'IndianOcean' ? '' : ' →'}</span>`;
      if (far.className !== fc) far.className = fc; if (far.dataset.html !== fh) far.innerHTML = far.dataset.html = fh;
    }
  }
  placeLabels();
}
function placeLabels() {
  if (!s) return;
  const floor = innerHeight - 262 * (parseFloat(document.documentElement.style.getPropertyValue('--hud-scale')) || 1);
  for (const [a, el] of labelEls) {
    const p = a.endsWith('~') ? scene.twinAt(a.slice(0, -1) as AreaId)! : scene.labelAt(a as AreaId);
    el.style.display = p.visible ? '' : 'none';
    el.style.transform = `translate(${p.x}px, ${Math.min(p.y, floor - el.offsetHeight)}px) translate(-50%, 0)`; // never behind the console
  }
}
scene.onFrame = () => { placeLabels(); placeRings(); botTick(); };

// ---------------------------------------------------------------- render

let shown = '', wasMine = true, acts = false, cueAt = 0;
/** A bell when your Actions begin, once whatever is playing has finished. A screen passed between friends has the banner instead. */
function cueTurn(p: Prompt | undefined) {
  if (p?.kind === 'nexus' || s!.battle) return; // a Battle does not end the turn
  const now = p?.kind === 'action' && !waitingOn(p) && !tutor && (!!room || humans().length === 1);
  if (now && !acts) { clearInterval(cueAt); const since = performance.now(); cueAt = window.setInterval(() => {
    if (!acts || !s) return clearInterval(cueAt); if ((showing() || cineLeft() > 0 || scene.summoning || document.querySelector('dialog.reveal')) && performance.now() - since < 20000) return;
    clearInterval(cueAt); play('yourturn'); document.getElementById('z-seal')?.animate([{ filter: 'brightness(1.9)' }, { filter: 'none' }], { duration: 900 }); }, 120); }
  acts = now;
}
function render() {
  setMenuMusic(!s); scene.asleep = !s;
  setBattleMusic(!!s?.battle);
  tip.style.display = 'none'; rite.classList.remove('show');
  if (!s) {
    for (const id of ['console', 'cartL', 'altar', 'cartR', 'boards', 'sys', 'reqs', 'folio', 'orders', 'seal', 'overlay', 'menu', 'drawer']) paint(id, () => '');
    document.body.className = `title pg-${menu.page}${shown === menu.page ? ' same' : ''}`; shown = menu.page;
    if (menu.page === 'online') void lookAround();
    const x = menuCtx();
    paint('mback', () => backdrop(x)); paint('setup', () => menuPage(x)); afterMenuPaint(); syncLabels(); syncTutor(); coach(undefined); return;
  }
  paint('mback', () => ''); paint('setup', () => ''); shown = '';
  tutor?.check(view());
  const p = activePrompt(s);
  if (p?.kind === 'nexus' && !ui.aim) ui.sel = p.area;
  if (s.curse && p?.kind.startsWith('curse')) ui.sel = null;
  document.body.className = [s.battle ? 'battle' : '', p?.kind === 'gameOver' ? 'over' : '', s.phase === 'doom' ? 'doomPhase' : '', ui.menu ? 'paused' : '', ui.side ? 'side' : '', p?.kind === 'gameOver' && !ending && s.winners?.length ? 'ruined' : '', document.body.classList.contains('phasing') ? 'phasing' : ''].join(' ');
  const [left, right] = sides(); scene.setSide(ui.side);
  paint('cartL', () => ui.side ? '' : carts(left, p));
  paint('altar', ui.side ? wideAltar : altar);
  paint('cartR', () => ui.side ? '' : carts(right, p));
  slide('boards', () => ui.side ? boards(p) : '');
  paint('console', () => s!.battle || p?.kind === 'gameOver' ? '' : '<i class="crest"></i>');
  const waiting = waitingOn(p);
  paint('sys', sys);
  paint('reqs', () => reqPanel(p));
  paint('folio', () => s!.battle ? '' : waiting ? folioHead(seat()!, 'Your faction') + (ui.sel ? roster(ui.sel,seat()!,false) : armies(seat()!)) : folio(p));
  paint('orders', () => s!.battle ? '' : waiting ? waitingOrders(waiting,p!) : orders(p));
  paint('seal', () => s!.battle ? '' : waiting ? (room ? waitSeal(waiting) : '') : sealZone(p));
  paint('overlay', () => waiting && !s!.battle && !(room && s!.picks?.some((x) => x.faction === me)) ? '' : overlay(p));
  paint('menu', pauseMenu);
  paint('drawer', drawer);
  if (room) {
    const mine = !!p?.faction && p.faction === me; document.title = p?.kind === 'gameOver' ? 'Game over · Cthulhu Wars' : mine ? '● Your turn · Cthulhu Wars' : 'Cthulhu Wars';
    if (mine && !wasMine && p?.kind !== 'action') play('turn', .55); wasMine = mine;
  } else if (document.title !== 'Cthulhu Wars') document.title = 'Cthulhu Wars';
  cueTurn(p); moveMarkers();
  updateBoard();
  syncTutor(); coach(activePrompt(s));
}

// ---------------------------------------------------------------- title

function startLocal(seats: FactionId[], who: Partial<Record<FactionId, BotLevel>>) {
  s = createGame(seats, Math.floor(Math.random() * 1e9), { highPriests: ui.priests, duel: seats.length === 2, manual: true }); bots = who; history = []; tutor = null;
  Object.assign(ui, { handed: null, turnShown: 0, sel: null, staged: null }); resetUi(); markerPos.clear();
  save(); render(); scene.home_(); afterChange(null, s);
}
function menuCtx(): MenuCtx {
  const x: MenuCtx = {
    on, render, C, P, hasSave: hasSave(), web: tables, tips: tips.on, setTips, side: ui.side, setSide, facing: scene.facing, setFacing, models: (f) => showModels(f), quality: () => scene.quality.choice, setQuality: (q) => { scene.quality.choose(q); render(); }, online: onlineCtx(), handoff: ui.handoff,
    get autoEnd() { return ui.autoEnd; }, set autoEnd(v) { ui.autoEnd = v; }, get priests() { return ui.priests; }, set priests(v) { ui.priests = v; try { localStorage.setItem('cw-priests', v ? 'on' : 'off'); } catch { /* ignore */ } },
    get botSpeed() { return ui.botSpeed; }, set botSpeed(v) { ui.botSpeed = v; },
    resume: () => { load(); tutor = null; Object.assign(ui, { handed: null, turnShown: 0, staged: null }); render(); scene.home_(); if (s) afterChange(null, s); },
    learn: (id) => startTutorial(id), priestLesson: () => startTutorial('priests'), rulebook: () => openCodex(),
    begin: () => {
      const who: Partial<Record<FactionId, BotLevel>> = {};
      for (const f of ALL) if (menu.seats[f] === 'bot') who[f] = menu.level;
      startLocal(ALL.filter((f) => menu.seats[f] !== 'out'), who);
    },
  };
  return x;
}
/** Back to the main menu. The game stays saved unless it was abandoned or finished. */
function toMenu(discard = false) {
  if (discard && !tutor) try { localStorage.removeItem(SAVE); } catch { /* ignore */ }
  document.querySelectorAll('dialog.reveal').forEach((d) => d.remove());
  clearStage(); s = null; tutor = null; bots = {}; history = []; Object.assign(ui, { sel: null, menu: false, chron: false, staged: null, handed: null }); resetUi();
  endCeremony(); scene.home_(); go('main', render, false);
}

// ---------------------------------------------------------------- tutorial

const view = (): View => ({ s: s!, sel: ui.sel, picked: ui.picked, moves: ui.moves });
const tutEl = document.createElement('aside'); tutEl.id = 'tutor'; tutEl.setAttribute('aria-live', 'polite'); document.body.append(tutEl);
const ringLayer = document.createElement('div'); ringLayer.id = 'rings'; document.body.append(ringLayer);
const dim = document.createElement('div'); dim.id = 'tutDim'; ringLayer.before(dim);
let tutHtml = '';
function startTutorial(course: Course) {
  s = Tutorial.start(course); bots = { CC: 'easy' }; tutor = new Tutorial(course); history = []; Object.assign(ui, { handed: null, turnShown: s.turn, sel: null, staged: null, menu: false, chron: false }); resetUi(); markerPos.clear(); said = '';
  endCeremony(); scene.unstage(); play('book'); render(); scene.home_();
}
let said = '', told = -1, at = -1; const askedQ = new Set<string>();
/** The panel your Acolyte speaks from: what he says, what to do, and how, if you need it. */
function syncTutor() {
  const body = document.body; body.classList.toggle('tutoring', !!tutor && !!s);
  if (!tutor || !s) { if (tutHtml) { tutEl.innerHTML = tutHtml = ''; ringLayer.innerHTML = ''; dim.classList.remove('on'); } document.documentElement.removeAttribute('data-see'); return; }
  const t = tutor, c = t.card(view());
  document.documentElement.dataset.see = t.see().join(' '); body.classList.toggle('tclear', t.clear); body.classList.toggle('ttasks', t.tasks(view()));
  if (t.index !== at) { if (t.index > at && at >= 0 && !t.over) play('select', .7); at = t.index; }
  if (c && c.say !== said) { said = c.say; told = -1; }
  const html = !c ? finishedCard(t.lesson) : c.intro ? introCard(c.intro, c.next!) : `${c.say ? `<div class="tTalk"><span class="tFace"></span><div class="tPage"><p class="tLine">${c.say}</p>${c.next ? `<div class="tBtns"><button class="wax" data-t="next">${c.next}</button></div>` : ''}${c.ask ? `<div class="tAsks">${c.ask.map(([q, a], i) => `<button class="tAsk ${askedQ.has(q) ? 'heard' : ''} ${told === i ? 'on' : ''}" data-t="ask:${i}">${q}</button>${told === i ? `<div class="tMore">${a}</div>` : ''}`).join('')}</div>` : ''}</div></div>` : ''}
    ${c.goal ? `<div class="tGoal"><div><b>${c.goal}</b>${c.todo ? `<p>${c.todo}</p>` : ''}${t.hint ? `<p class="tHint">${t.hint}</p>` : ''}</div>${c.todo || c.free ? '' : '<button class="plaque sm" data-t="help">Show me</button>'}</div>` : !c.say || !c.next ? '<p class="tWait">Crawling Chaos is taking its turn.</p>' : ''}
    <div class="tFoot"><span class="tDots">${Array.from({ length: t.total }, (_, i) => `<i class="${i < t.index ? 'f' : i === t.index ? 'n' : ''}"></i>`).join('')}</span><button data-t="again">Start again</button><button data-t="quit">Leave lesson</button></div>`;
  if (html === tutHtml) return;
  const fresh = !!c?.say && !tutHtml.includes(`<p class="tLine">${c.say}</p>`);
  tutEl.innerHTML = tutHtml = html; tutEl.classList.toggle('fin', !c || !!c.intro); if (c) markTerms(tutEl);
  if (fresh) { tutEl.classList.remove('turn'); void tutEl.offsetWidth; tutEl.classList.add('turn'); play('book', 0.35); }
  if (!c) { finish(t.course); play('victory', .5); }
}
setInterval(() => { if (tutor && s) syncTutor(); }, 1000); // help arrives after a while without any click
tutEl.addEventListener('click', (e) => {
  const what = (e.target as HTMLElement).closest<HTMLElement>('[data-t]')?.dataset.t; if (!what || !tutor) return;
  play('click', .5);
  if (what === 'quit') { toMenu(); return go('learn', render, false); }
  if (what === 'real') { toMenu(); return go('solo', render, false); }
  if (what.startsWith('lesson:')) return startTutorial(what.slice(7) as Course);
  if (what === 'again') return startTutorial(tutor.course);
  if (what.startsWith('ask:')) { const i = Number(what.slice(4)), q = tutor.card(view())?.ask?.[i]?.[0]; told = told === i ? -1 : i; if (q) askedQ.add(q); }
  else if (what === 'help') tutor.help(); else { ui.sel = null; tutor.next(); }
  render();
});
/** Gold rings follow whatever the current step points at, on the HUD or on the board. */
function placeRings() {
  const spots = tutor && s && !document.querySelector('dialog[open]') && !cer.classList.contains('show') ? tutor.spots(view()) : [];
  type Box = { x: number; y: number; w: number; h: number; dot?: boolean }; const boxes: Box[] = [], lit: Box[] = [];
  for (const q of spots) {
    if ('area' in q) { const p = scene.screenOf(q.area); boxes.push({ x: p.x - 46, y: p.y - 46, w: 92, h: 92, dot: true }); continue; }
    const el = document.querySelector(q.sel); if (!el?.checkVisibility({ visibilityProperty: true })) continue;
    const r = el.getBoundingClientRect(); if (r.width) boxes.push({ x: r.left - 6, y: r.top - 6, w: r.width + 12, h: r.height + 12 });
    const card = el.matches('.ws') ? null : el.closest('.decree, .war'); if (card) { const c = card.getBoundingClientRect(); lit.push({ x: c.left, y: c.top, w: c.width, h: c.height }); } // a button is no use without the text around it
  }
  // everything but the thing being taught goes dark; the holes are cut out of one sheet
  const W = innerWidth, H = innerHeight, holes = (lit.length ? lit.slice(0, 1) : boxes).map((b) => { const g = b.dot ? 60 : 0, x = b.x - g, y = b.y - g, w = b.w + g * 2, h = b.h + g * 2, r = b.dot ? w / 2 : 10; return `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`; }).join('');
  dim.classList.toggle('on', !!holes); const cut = holes && `path(evenodd, "M0 0h${W}v${H}h${-W}z${holes}")`; if (cut && dim.dataset.cut !== cut) { dim.dataset.cut = cut; dim.style.clipPath = cut; }
  while (ringLayer.children.length > boxes.length) ringLayer.lastChild!.remove();
  while (ringLayer.children.length < boxes.length) ringLayer.append(document.createElement('i'));
  boxes.forEach((b, i) => {
    const el = ringLayer.children[i] as HTMLElement, css = `left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px`;
    if (el.className !== (b.dot ? 'dot' : '')) el.className = b.dot ? 'dot' : '';
    if (el.style.cssText.replace(/ /g, '') !== css + ';') el.style.cssText = css;
  });
}

// ---------------------------------------------------------------- one-time tips for the first games after the lesson

const tips = { on: localStorage.getItem('cw-tips') !== 'off', seen: new Set((localStorage.getItem('cw-tips-seen') ?? '').split(',')) };
const TIPS: [string, string, (S: GameState, f: FactionId) => boolean][] = [
  ['start', 'Spread out first. Send a Cultist next door, then build a second Gate there. More Gates mean more Power next turn.', (S) => S.turn === 1],
  ['books', 'Your Spellbook requirements are on the left. You need all six to win, so let them steer you. Press R to hide the list.', (S, f) => S.turn >= 1 && S.f[f].spellbooks.length === 0 && Object.values(S.units).some((u) => u.faction === f && UNIT_DEFS[u.type].kind === 'monster' && isArea(u.loc))],
  ['awaken', 'You can awaken your Great Old One now. It is usually the best thing you can buy: it wins Battles and brings Elder Signs at every Ritual.', (S, f) => boardOrders(f).some((o) => o.cmd.type === 'awaken' && !o.reason)],
  ['capture', 'An enemy Cultist stands unprotected beside one of your Monsters. Capture takes it off the map for 1 Power.', (S, f) => boardOrders(f).some((o) => o.cmd.type === 'capture')],
  ['last', 'You are low on Power. Whoever still has Power keeps acting after you, so spend your last points where nobody can answer.', (S, f) => S.turn >= 2 && S.f[f].power <= 2],
];
const coachEl = document.createElement('aside'); coachEl.id = 'coach'; coachEl.setAttribute('aria-live', 'polite'); document.body.append(coachEl);
function setTips(on: boolean) { tips.on = on; if (on) tips.seen.clear(); try { localStorage.setItem('cw-tips', on ? 'on' : 'off'); localStorage.setItem('cw-tips-seen', [...tips.seen].join(',')); } catch { /* no storage */ } render(); }
function coach(p: Prompt | undefined) {
  const f = s && p?.kind === 'action' && !room && !tutor && tips.on && humans().length === 1 && !isBot(p.faction) && !s.turnState.mainDone && !ui.aim && !ui.moving ? p.faction : null;
  const tipNow = f && TIPS.find(([id, , when]) => !tips.seen.has(id) && when(s!, f)), html = tipNow ? `<p><b>Tip</b> ${tipNow[1]}</p><button data-tip-ok="${tipNow[0]}">Got it</button><button data-tip-ok="off" class="quiet">No more tips</button>` : '';
  if (coachEl.dataset.now !== (tipNow ? tipNow[0] : '')) { coachEl.dataset.now = tipNow ? tipNow[0] : ''; coachEl.innerHTML = html; }
}
coachEl.addEventListener('click', (e) => {
  const id = (e.target as HTMLElement).closest<HTMLElement>('[data-tip-ok]')?.dataset.tipOk; if (!id) return;
  play('click', 0.6); if (id === 'off') return setTips(false);
  tips.seen.add(id); try { localStorage.setItem('cw-tips-seen', [...tips.seen].join(',')); } catch { /* no storage */ } render();
});

// ---------------------------------------------------------------- bots

const PACE: Record<BotSpeed, number> = { slow: 1700, normal: 850, fast: 220 };
const feed = document.createElement('div'); feed.id = 'botFeed'; document.body.append(feed);
/** Whether this copy of the game was served by the table server. A plain file host cannot run online tables. */
let tables = true;
void fetch('/api/table', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((r) => (r.headers.get('content-type') ?? '').includes('json'), () => false).then((ok) => { if (!ok) { tables = false; if (!s) render(); } });
let botAt = 0;
/** One bot decision at a time, only while nothing is covering the table. */
function botTick() {
  const p = s ? activePrompt(s) : undefined, machine = room ? !!p?.faction && !!net.bots[p.faction] && !!me && !net.bots[me] : isBot(p?.faction);
  if (!p?.faction || !machine || ui.menu || scene.summoning || showing() || tutor?.reading || document.querySelector('dialog[open]') || cer.classList.contains('show')) { botAt = 0; return; }
  const now = performance.now();
  if (!botAt) { botAt = now + (tutor ? tutor.pace : PACE[ui.botSpeed]) + (room && net.here && net.taken.find((f) => net.here!.includes(f) && !net.bots[f]) !== me ? 4000 : 0); return; } // online, one browser sets the pace and the others stand by
  if (now < botAt) return;
  botAt = 0;
  if (room) { void syncRoom('step'); return; }
  const f = p.faction, from = s!.log.length;
  let cmd = tutor ? Tutorial.rival(s!, tutor.course) : botMove(s!, bots[f]), r = apply(s!, f, cmd);
  for (let i = 0; i < 6 && !r.ok && !tutor; i++) { console.warn('bot', f, cmd, r.error); cmd = botMove(s!, 'easy'); r = apply(s!, f, cmd); } // never leave the table waiting on a bot
  tutor?.note(s!, cmd);
  if (!r.ok) { console.error('bot', f, cmd, r.error); if (p.kind === 'action') send(f, { type: 'pass' }); return; }
  const lines = r.state.log.slice(from).filter((l) => !/^(Rolls|Battle over|Turn |First Player)/.test(l));
  send(f, cmd);
  for (const l of lines.slice(0, 3)) tellFeed(f, esc(l), 5200, l);
}
/** A short note at the side: what a rival just did, or said. */
function tellFeed(f: FactionId, html: string, ms: number, line = '') {
  const el = document.createElement('p'), who = s?.seats.find((x) => line.startsWith(FACTIONS[x].name)) ?? f; el.style.setProperty('--c', C(who)); el.style.animationDuration = `${ms}ms`; el.innerHTML = `${seal(who)}<span>${html}</span>`;
  feed.append(el); setTimeout(() => el.remove(), ms);
  while (feed.children.length > 4) feed.firstChild!.remove();
}
/** Online, while someone else decides: who the table is waiting for. */
const waitSeal = (f: FactionId) => `<div class="waitSeal" style="--c:${C(f)};--p:${P(f)}"><span class="wRing">${seal(f)}</span><div><small>${isHere(f) ? 'Waiting for' : 'Away'}</small><b>${whoIs(f)}</b><em>${FACTIONS[f].name}</em>${room && canUndo > 0 ? backBtn('ask') : askBack()}</div></div>`;

// ---------------------------------------------------------------- cartouches and the Doom Altar

function playOrder(dir: number = s!.direction): FactionId[] {
  const S = s!, i = S.seats.indexOf(S.first), n = S.seats.length;
  return Array.from({ length: n }, (_, k) => S.seats[((i + k * dir) % n + n) % n]);
}
function sides(): [FactionId[], FactionId[]] {
  const seats = s!.seats;
  if (seats.length === 2) return [[seats[0]], [seats[1]]];
  return [seats.slice(0, 2), seats.slice(2)];
}
function carts(list: FactionId[], p: Prompt | undefined) {
  const S = s!, order = playOrder();
  const active = p?.kind === 'action' ? p.faction : null, deciding = p && 'faction' in p && p.kind !== 'action' ? p.faction : null;
  return list.map((f) => {
    const st = S.f[f], all = Object.values(S.units);
    const sub = all.filter((u) => u.faction === f && u.loc === 'submerged').length, caps = all.filter((u) => u.loc === 'captured' && u.capturedBy === f).length;
    const notes = [st.hibernating ? 'hibernating' : '', f === 'SL' && S.slumber ? 'Gate asleep' : '', ...(f === 'SL' ? Object.values(S.sorcery ?? {}).map((x) => `borrows ${FACTIONS[x].name}`) : [])].filter(Boolean);
    const reqs = FACTIONS[f].reqs.map((r) => `<li class="${st.reqsMet.includes(r.id) ? 'met' : ''}">${r.text}</li>`).join('');
    return `<button class="cart ${f === active ? 'on' : ''} ${f === deciding ? 'deciding' : ''}" aria-label="${FACTIONS[f].name}" data-f="${f}" style="--c:${C(f)};--p:${P(f)}" ${on(() => inspect(f))}>
      <span class="cseal">${seal(f)}</span>
      <span class="ord">${ROMAN[order.indexOf(f)]}${S.first === f ? '<i class="firstTok" title="First Player"></i>' : ''}</span>
      <span class="stats"><span title="Power">${glyph('power')}<b data-num="${powerNow(f)}" data-key="pw-${f}" data-float>${powerNow(f)}</b></span><span title="Doom">${glyph('doom')}<b data-num="${doomNow(f)}" data-key="dm-${f}">${doomNow(f)}</b></span><span class="sm" title="Controlled Gates">${glyph('gate')}<b>${gateCount(S, f)}</b></span>${st.elderSigns.length ? `<span class="sm" data-signs="${f}" title="Hidden Elder Signs${signOwner() === f ? '. Hold E to look at yours' : ''}">${glyph('sign')}<b data-num="${signsNow(f)}" data-key="sg-${f}">${signsNow(f)}</b></span>` : ''}</span>
      <span class="pips">${Array.from({ length: 6 }, (_, i) => `<i class="${i < st.spellbooks.length ? 'got' : ''}"></i>`).join('')}</span>
      ${sub || caps || f === deciding || notes.length ? `<span class="tags">${f === deciding ? '<em>deciding…</em> ' : ''}${sub ? `${sub} submerged` : ''}${sub && caps ? ' · ' : ''}${caps ? `${caps} captive${caps > 1 ? 's' : ''}` : ''}${(sub || caps) && notes.length ? ' · ' : ''}${notes.join(' · ')}</span>` : ''}
      <span class="reqdrop"><b>${FACTIONS[f].name} · Spellbook requirements ${st.reqsMet.length}/6</b><ul>${reqs}</ul></span></button>`;
  }).join('');
}
const markerPos = new Map<FactionId, number>();
function altar() {
  const S = s!, r = S.ritual, cost = r.instantDeath ? 10 : r.track[r.pos];
  const same = new Map<number, number>();
  const marks = S.seats.map((f) => {
    const d = Math.min(doomNow(f), 30), k = same.get(d) ?? 0; same.set(d, k + 1);
    const pct = d / 30 * 100, from = markerPos.get(f) ?? pct;
    return `<span class="dm" data-f="${f}" data-pct="${pct}" style="left:${from}%;--c:${C(f)};--k:${k}" title="${FACTIONS[f].name}: ${S.f[f].doom} Doom${S.f[f].elderSigns.length ? ` and ${pl(S.f[f].elderSigns.length, 'hidden Elder Sign')}` : ''}">${seal(f)}</span>`;
  }).join('');
  const ticks = [5, 10, 15, 20, 25].map((t) => `<i style="left:${t / 30 * 100}%"><em>${t}</em></i>`).join('');
  const steps = r.track.map((v, i) => `<span class="tok ${r.instantDeath ? 'past' : i === r.pos ? 'now' : i < r.pos ? 'past' : ''}">${v}</span>`).join('');
  const ritualRule = 'Ritual of Annihilation (Doom Phase): Pay the current cost in Power. Gain 1 Doom for each Gate you control and 1 Elder Sign for each of your own Great Old Ones in play. Other players\' do not count. Then the Ritual marker advances. A Ritual on the last space triggers Instant Death: the game ends after this Doom Phase.';
  return `<div class="altarArt" title="The game ends after a Doom phase in which anyone reaches 30 Doom"><div class="chan">${ticks}${marks}<span class="end">30</span></div></div>
    <div class="altarLine"><span class="phase">Turn ${S.turn} · ${PHASE[S.phase]}</span><span class="rits" title="${ritualRule}">${steps}<span class="tok skull ${r.instantDeath ? 'now' : ''}"></span></span><span class="next">Next Ritual <b>${r.instantDeath ? '☠' : cost}</b></span>${S.opts?.duel ? `<span class="next" title="Two players: before each turn, pay Power equal to Decay. It rises each time a player with no Power would act, and returns to 0 at Gather Power.">Decay <b>${S.decay ?? 0}</b></span>` : ''}</div>
    <div class="firstLine">First: <b style="color:${C(S.first)}">${FACTIONS[S.first].name}</b> ${S.direction === 1 ? '↻' : '↺'}</div>`;
}
/** A Spellbook's full card, for hovering wherever its picture appears. */
const bookTip = (f: FactionId, b: SpellbookId) => `<h4>${bookName(b)}</h4><div class="rc">${FACTIONS[f].name}${s!.f[f].spent?.includes(b) ? ' · already used' : ''}</div><p>${fmt(BOOK_TEXT[b])}</p>`;
const UNLIMITED = 'Battle is an Unlimited Action for this faction. In its turn it may start as many Battles as it likes, before or after its one normal Action. Each still costs 1 Power, and only one can be fought in each Area.';
/** The faction boards down the right edge, first to act on top. */
function boards(p: Prompt | undefined) {
  const S = s!, order = playOrder(), all = Object.values(S.units);
  const active = p?.kind === 'action' ? p.faction : null, deciding = p && 'faction' in p && p.kind !== 'action' ? p.faction : null;
  return `<div class="bHead">${order.length > 2 ? `Turn order ${S.direction === 1 ? '↻' : '↺'}` : 'Turn order'}</div>` + order.map((f, i) => {
    const st = S.f[f], six = st.spellbooks.length === 6, free = unlimitedBattle(S, f), caps = all.filter((u) => u.loc === 'captured' && u.capturedBy === f).length, sub = all.filter((u) => u.faction === f && u.loc === 'submerged').length;
    const notes = [room ? `<span class="who">${dot(f)}${f === me ? 'You' : whoIs(f)}</span>` : '', f === deciding ? 'deciding…' : S.picks?.some((x) => x.faction === f) ? 'choosing a Spellbook…' : '', st.hibernating ? 'hibernating' : '', sub ? `${sub} submerged` : '', caps ? pl(caps, 'captive') : '', f === 'SL' && S.slumber ? 'Gate asleep' : '', ...(f === 'SL' ? Object.values(S.sorcery ?? {}).map((x) => `borrows ${FACTIONS[x].name}`) : [])].filter(Boolean);
    const mine = signOwner(), passed = !room && humans().length > 1;
    const stat = (icon: string, n: number, title: string, text: string, key = '') => `<span class="st" ${key === 'sg' ? `data-signs="${f}"` : ''} ${tipOf(`<h4>${title}: ${n}</h4>${text.startsWith('<') ? text : `<p>${text}</p>`}`)}>${glyph(icon)}<b ${key ? `data-num="${n}" data-key="${key}-${f}"${key === 'pw' ? ' data-float' : ''}` : ''}>${n}</b></span>`;
    const about = `<h4>${FACTIONS[f].name}</h4><p>${fmt(FACTION_TEXT[f].ability)}</p><p class="mini"><b>Spellbooks ${st.spellbooks.length}/6:</b> ${st.spellbooks.map(bookName).join(', ') || 'none yet'}</p><ul class="mini">${FACTIONS[f].reqs.map((r) => `<li class="${st.reqsMet.includes(r.id) ? 'met' : ''}">${r.text}</li>`).join('')}</ul>`;
    return `<div class="cart board ${f === active ? 'on' : ''} ${f === deciding ? 'deciding' : ''} ${st.power ? '' : 'spent'} ${six ? 'six' : ''}" data-f="${f}" style="--c:${C(f)};--p:${P(f)}">
      <button class="cseal" aria-label="${FACTIONS[f].name}: open the faction sheet" ${on(() => inspect(f))} ${tipOf(about)}>${seal(f)}</button>
      <div class="bTop"><b class="bName">${FACTIONS[f].name}</b><span class="bOrd">${S.first === f ? '<i class="firstTok" title="First Player"></i>' : ''}${ROMAN[i]}</span></div>
      <div class="stats">${stat('power', powerNow(f), 'Power', st.power ? 'What this faction can still spend this turn.' : 'Out of Power: this faction does nothing until the next turn.', 'pw')}${stat('doom', doomNow(f), 'Doom', 'Victory points everyone can see. 30 ends the game.', 'dm')}${stat('gate', gateCount(S, f), 'Gates controlled', 'Each gives 2 Power and 1 Doom every turn.')}${stat('sign', signsNow(f), 'Hidden Elder Signs', mine === f && st.elderSigns.length ? passed ? '<p>Press and hold here, or hold <b>E</b>, to look at yours.</p>' : `${signsHtml(f)}<p class="mini">Only you see this. Hold <b>E</b> to look from anywhere.</p>` : `Secret Doom, worth 1 to 3 each: ${st.elderSigns.length ? `between ${st.elderSigns.length} and ${st.elderSigns.length * 3} more Doom` : 'none held'}.`, 'sg')}</div>
      <div class="pips">${Array.from({ length: 6 }, (_, k) => { const b = st.spellbooks[k]; return b ? `<i class="got" style="background-image:url(./hud/${b}.png)" ${tipOf(bookTip(f, b))}></i>` : `<i ${tipOf('<h4>Empty Spellbook slot</h4><p>Earned by meeting one of this faction\'s requirements.</p>')}></i>`; }).join('')}</div>
      ${free ? `<div class="unl" ${tipOf(`<h4>Unlimited Battle</h4><p>${UNLIMITED}</p>${six ? '<p>With all six Spellbooks it can also win the game.</p>' : '<p>In a two-player game, either player\'s six Spellbooks unlock this for both.</p>'}`)}>${glyph('battle')}<b>Unlimited Battle</b></div>` : ''}
      ${notes.length ? `<div class="bNotes">${notes.join(' · ')}</div>` : ''}</div>`;
  }).join('');
}
/** Paint a list of boards and let any that changed place glide there. */
function slide(id: string, build: () => string) {
  const el = zoneOf(id).el, was = new Map([...el.querySelectorAll<HTMLElement>('[data-f]')].map((x) => [x.dataset.f, x.offsetTop]));
  paint(id, build); if (reduced.matches) return;
  for (const x of el.querySelectorAll<HTMLElement>('[data-f]')) { const from = was.get(x.dataset.f); if (from !== undefined && Math.abs(from - x.offsetTop) > 4) x.animate([{ transform: `translateY(${from - x.offsetTop}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 650, easing: 'cubic-bezier(.3,1.2,.4,1)' }); }
}
/** The wide top band: the phase on the left, the Doom track, the Ritual on the right. */
function wideAltar() {
  const S = s!, r = S.ritual, cost = r.instantDeath ? 10 : r.track[r.pos], phase = S.phase === 'over' ? 'action' : S.phase === 'first' ? 'first' : S.phase, info = PHASES.find((x) => x[0] === phase)!;
  const same = new Map<number, FactionId[]>(); for (const f of S.seats) { const d = Math.min(30, doomNow(f)); same.set(d, [...same.get(d) ?? [], f]); }
  const marks = S.seats.map((f) => {
    const d = Math.min(doomNow(f), 30), group = same.get(d)!, k = group.indexOf(f), n = group.length, pct = d / 30 * 100, from = markerPos.get(f) ?? pct;
    return `<span class="dm ${n > 1 ? 'tied' : ''} ${n > 2 ? 'four' : ''}" data-f="${f}" data-pct="${pct}" style="left:${from}%;--c:${C(f)};--dx:${n < 2 ? 0 : n === 3 && k === 2 ? 0 : k % 2 ? 13 : -13}px;--dy:${n < 3 ? 0 : k < 2 ? -13 : 13}px" title="${FACTIONS[f].name}: ${S.f[f].doom} Doom${S.f[f].elderSigns.length ? ` and ${pl(S.f[f].elderSigns.length, 'hidden Elder Sign')}` : ''}">${seal(f)}${k === group.length - 1 ? `<b>${doomNow(f)}</b>` : ''}</span>`;
  }).join('');
  const steps = r.track.map((v, i) => `<span class="tok ${r.instantDeath || i < r.pos ? 'past' : i === r.pos ? 'now' : ''}">${v}</span>`).join('');
  const at = PHASES.indexOf(info), signs = [glyph('power'), '<i class="firstTok"></i>', glyph('doom'), glyph('battle')];
  return `<div class="phaseBox"><div class="turnNo"><small>Turn</small><b>${S.turn}</b></div><div><h2>${S.phase === 'over' ? 'Game over' : info[1]}</h2><ol class="pips4">${PHASES.map((x, i) => `<li class="${i === at ? 'now' : i < at ? 'past' : ''}" ${tipOf(`<h4>${i + 1}. ${x[1]}</h4><p>${x[2]}</p>`)}>${signs[i]}</li>`).join('')}</ol><p>${S.phase === 'over' ? '' : info[2]}</p></div></div>
    <div class="altarArt" title="The game ends after a Doom phase in which anyone reaches 30 Doom"><div class="chan">${[5, 10, 15, 20, 25].map((t) => `<i style="left:${t / 30 * 100}%"><em>${t}</em></i>`).join('')}${marks}<span class="end">30</span></div></div>
    <div class="ritBox ${ui.rits ? '' : 'shut'}" ${tipOf(termHtml('ritual') + '<p>The row of numbers is the price of each Ritual in turn. After the last one the marker reaches the skull: the game ends after that Doom Phase. Players who have not had their turn in it may still perform one last Ritual, for 10 Power.</p>')}><h3>${r.instantDeath ? 'Instant Death' : ui.rits ? 'Ritual cost' : 'Ritual'}</h3>${r.instantDeath || ui.rits ? '' : `<b class="cost">${cost}</b><small>Power</small>`}${ui.rits ? `<div class="rits">${steps}<span class="tok skull ${r.instantDeath ? 'now' : ''}"></span></div>${S.opts?.duel ? `<small title="Two players: before each turn, pay Power equal to Decay. It rises each time a player with no Power would act, and returns to 0 at Gather Power.">Decay ${S.decay ?? 0}</small>` : ''}` : ''}<button class="fold" aria-expanded="${ui.rits}" title="${ui.rits ? 'Fold away' : 'Show the whole Ritual track'}" ${on(() => { ui.rits = !ui.rits; try { localStorage.setItem('cw-rits', ui.rits ? 'open' : 'shut'); } catch { /* ignore */ } render(); })}>${ui.rits ? '‹' : '›'}</button></div>`;
}
function setSide(on: boolean) { ui.side = on; try { localStorage.setItem('cw-boards', on ? 'side' : 'top'); } catch { /* ignore */ } render(); }
function setFacing(v: 'action' | 'camera') { scene.facing = v; try { localStorage.setItem('cw-facing', v); } catch { /* ignore */ } render(); }
function showModels(f?: FactionId) { openViewer(ALL, C, (busy) => { scene.asleep = busy || !s; }, f && { f, t: FACTIONS[f].units.at(-1)! }); }
function moveMarkers() {
  if (!s) return;
  requestAnimationFrame(() => {
    for (const el of Array.from(document.querySelectorAll<HTMLElement>('#z-altar .dm'))) {
      const f = el.dataset.f as FactionId, pct = Number(el.dataset.pct);
      if (markerPos.get(f) !== pct) { el.style.left = `${pct}%`; markerPos.set(f, pct); }
    }
  });
}

// ---------------------------------------------------------------- system medallions, event feed, Log drawer

function sys() {
  return `<button class="medal-btn menuMed" title="Menu (Esc)" ${on(() => { ui.menu = !ui.menu; render(); })}><span class="burger"></span></button>
    <div class="sysR"><button class="medal-btn" title="Rulebook (F1)" ${on(() => openCodex())}>${medal('rules')}</button><button class="medal-btn" title="Player Aid (P)" ${on(() => toggleAid())}>${medal('archive')}</button><button class="medal-btn" title="Log (L)" ${on(() => { ui.chron = !ui.chron; ui.table = false; render(); })}>${medal('log')}</button>${room ? `<button class="medal-btn ${ui.unread ? 'news' : ''}" title="Players and chat (T)" ${on(toggleTable)}>${medal('cult')}${ui.unread ? `<b class="badge">${ui.unread}</b>` : ''}</button>` : ''}</div>`;
}
function toggleTable() { ui.table = !ui.table; ui.unread = 0; ui.chron = false; render(); if (ui.table) document.getElementById('sayIn')?.focus(); }
function drawer() {
  if (room && ui.table && s) return tablePanel(on, C, onlineCtx(), waitingOn(activePrompt(s)), toggleTable);
  if (!ui.chron || !s) return '';
  return `<aside class="chron"><header><b>Log</b>${B('×', () => { ui.chron = false; render(); }, 'x')}</header>${s.lastRoll ? B(`${medal('battle')}<span>Replay the last Battle's dice</span>`, () => showRoll(s!.lastRoll!), 'mi') : ''}<div class="lines">${s.log.slice(-80).reverse().map((l) => `<div>${esc(l)}</div>`).join('')}</div></aside>`;
}

// ---------------------------------------------------------------- pause menu (Esc)

function pauseMenu() {
  if (!ui.menu || !s) { ui.prefs = false; return ''; }
  const a = audioSettings(), x = menuCtx(), shut = () => { ui.menu = false; render(); };
  const item = (label: string, fn: () => void) => B(label, () => { ui.menu = false; fn(); }, 'wax');
  const slider = (k: 'volume' | 'music' | 'sfx', label: string, v: number) => `<label class="oRow"><span>${label}</span><input type="range" min="0" max="1" step="0.05" value="${v}" style="--v:${v * 100}%" data-set="${k}"></label>`;
  const tick = (k: string, label: string, note: string, v: boolean) => `<label class="oRow"><span>${label}${note ? `<small>${note}</small>` : ''}</span><input type="checkbox" data-set="${k}" ${v ? 'checked' : ''}></label>`;
  const veil = `<div class="pauseVeil" ${on(shut)}></div>`, back = () => { ui.prefs = false; render(); };
  if (ui.prefs) return `${veil}<div class="pause prefs" role="dialog" aria-label="Settings"><header><h2>Settings</h2></header><div class="settings"><section><h3>Sound</h3>${slider('volume', 'Master', a.volume)}${slider('sfx', 'Effects', a.sfx)}${slider('music', 'Music', a.music)}${tick('muted', 'Mute everything', '', a.muted)}
      <h3>Turns</h3>${tick('autoEnd', 'End my turn when nothing is left', 'After a moment to take it back', ui.autoEnd)}${room ? '' : tick('handoff', 'Wait for a click between players', 'For friends sharing one screen', ui.handoff === 'click')}</section>
      <section><h3>Table light</h3><div class="moods">${(Object.keys(MOODS) as Mood[]).map((m) => `<button class="mood ${ui.mood === m ? 'on' : ''}" aria-pressed="${ui.mood === m}" style="--m:${MOODS[m].flame};--k:${MOODS[m].key[0]}" ${on(() => { setMood(m); render(); })}><i></i>${MOODS[m].name}</button>`).join('')}</div>
      <h3>Table</h3><div class="oRow"><span>Faction boards</span>${seg(x, ui.side ? 'side' : 'top', [['side', 'Right side'], ['top', 'Top']], (v) => setSide(v === 'side'), 'Faction boards')}</div><div class="oRow"><span>Models face</span>${seg(x, scene.facing, [['action', 'The enemy'], ['camera', 'You']], (v) => setFacing(v), 'Models face')}</div><div class="oRow"><span>Animations</span>${seg(x, reduced.matches ? 'reduced' : 'full', [['full', 'Full'], ['reduced', 'Reduced']], (v) => setReduced(v === 'reduced'), 'Animations')}</div><div class="oRow"><span>Camera<small>Or press H</small></span>${B('Reset', () => { scene.home_(); shut(); }, 'plaque')}</div></section></div><footer>${B('Back', back, 'wax')}</footer></div>`;
  return `${veil}<div class="pause" role="dialog" aria-label="Paused"><header><h2>Paused</h2><p>Turn ${s.turn} · ${PHASE[s.phase]}</p></header>
    <nav>${B('Resume', shut, 'wax')}
      ${room ? item('Players and Chat', () => { ui.table = false; toggleTable(); }) : ''}${item('Rulebook', () => openCodex())}${item('Player Aid', () => toggleAid(true))}${item('Log', () => { ui.chron = true; render(); })}${B('Settings', () => { ui.prefs = true; render(); }, 'wax')}${room ? '' : item(tutor ? 'Leave the tutorial' : 'Save and go to the main menu', () => toMenu())}
      ${tutor ? '' : `<button class="abandon" ${hold(() => { if (room) return leaveRoom(); toMenu(true); }, 1200)}>${room ? 'Hold to leave the table<small>Your seat is kept</small>' : 'Hold to abandon this game<small>It cannot be resumed</small>'}</button>`}</nav></div>`;
}
document.addEventListener('input', (e) => {
  const el = e.target as HTMLInputElement, k = el.dataset.set; if (!k) return; if (el.type === 'range') el.style.setProperty('--v', `${Number(el.value) * 100}%`);
  if (k === 'side') setSide(el.checked); else if (k === 'motion') setReduced(el.checked); else if (k === 'facing') setFacing(el.checked ? 'camera' : 'action');
  else if (k === 'muted') setAudio({ muted: el.checked });
  else if (k === 'autoEnd') { ui.autoEnd = el.checked; try { localStorage.setItem('cw-auto-end', el.checked ? 'on' : 'off'); } catch { /* ignore */ } }
  else if (k === 'handoff') { ui.handoff = el.checked ? 'click' : 'auto'; try { localStorage.setItem('cw-handoff', ui.handoff); } catch { /* ignore */ } }
  else setAudio({ [k]: Number(el.value) });
});

// ---------------------------------------------------------------- Codex and sheets

// ---------------------------------------------------------------- player aid (BJ Player Aid v2.1, verbatim)
const aidEl = document.createElement('div'); aidEl.id = 'aid'; document.body.append(aidEl);
function toggleAid(show = !aidEl.classList.contains('show')) {
  if (!show) { aidEl.classList.remove('show'); play('click'); return; }
  const now = s?.phase === 'over' ? '' : s?.phase ?? '';
  const sec = (x: (typeof AID)[number]) => `<section class="${x.phase === now ? 'now' : ''}"><h3><span class="n">${x.n}</span>${x.title}${x.note ? ` <i>${x.note}</i>` : ''}${x.phase === now ? '<span class="here">You are here</span>' : ''}</h3>${x.body}</section>`;
  aidEl.innerHTML = `<div class="aidVeil"></div><div class="aidPage"><header><h2>Player Aid</h2><span class="src">Cthulhu Wars · BJ Player Aid v2.1</span><button class="aidX" title="Close (Esc)">Close</button></header>
    <div class="cols"><div class="col">${AID.slice(0, 3).map(sec).join('')}</div><div class="col">${sec(AID[3])}</div></div></div>`;
  aidEl.querySelector('.aidVeil')!.addEventListener('click', () => toggleAid(false));
  aidEl.querySelector('.aidX')!.addEventListener('click', () => toggleAid(false));
  aidEl.classList.add('show'); play('book', 0.6);
}

function openCodex(tab = 'rules', q = '') {
  document.querySelector('dialog.codex')?.remove();
  const dialog = document.createElement('dialog');
  dialog.className = 'folio codex';
  dialog.setAttribute('aria-label', 'Rulebook');
  const draw = (focus = false, turn = false) => {
    dialog.innerHTML = `<header><b>Rulebook</b><button class="cxclose">Close</button></header><div class="spread">` + codex(s, tab, q) + `</div>`;
    markTerms(dialog.querySelector<HTMLElement>('.cxbody')!); if (turn) dialog.querySelector('.cxbody')?.classList.add('turn');
    dialog.querySelector<HTMLButtonElement>('.cxclose')!.onclick = () => dialog.close();
    dialog.querySelectorAll<HTMLElement>('[data-cx]').forEach((b) => { b.onclick = () => { tab = b.dataset.cx!; q = ''; play('book', 0.6); draw(false, true); }; });
    const inp = dialog.querySelector<HTMLInputElement>('#cxq')!;
    inp.oninput = () => { q = inp.value; draw(true); };
    if (focus) { const i = dialog.querySelector<HTMLInputElement>('#cxq')!; i.focus(); i.setSelectionRange(q.length, q.length); }
  };
  draw();
  document.body.append(dialog);
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
}
document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('[data-path]') as HTMLElement | null;
  if (a) { e.preventDefault(); openCodex(a.dataset.path!); }
});
function sheet(title: string, html: string, color: string, units: UnitWord[] = []) {
  const dialog = document.createElement('dialog');
  dialog.className = 'folio';
  dialog.style.setProperty('--c', color);
  dialog.innerHTML = `<header><b>${title}</b><button autofocus>Close</button></header>${html}`;
  dialog.setAttribute('aria-label', title);
  document.body.append(dialog);
  dialog.querySelector('button')!.onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  markTerms(dialog, units); dialog.showModal();
}
function privateSigns(f: FactionId) {
  if (room ? f !== me : isBot(f)) return; const passed = !room && humans().length > 1;
  const d = document.createElement('dialog'); d.className = 'signs'; d.setAttribute('aria-label', 'Elder Signs'); d.style.setProperty('--c', C(f)); document.body.append(d); d.onclose = () => d.remove();
  const top = `<div class="sgHead">${seal(f)}<h2>Your Elder Signs</h2></div>`, close = '<button class="wax ghost" data-close>Keep them hidden</button>';
  const show = () => { const v = s!.f[f].elderSigns, n = v.reduce((a, b) => a + b, 0), had = s!.f[f].doom, six = s!.f[f].spellbooks.length === 6;
    d.innerHTML = `${top}<div class="mySigns">${v.map((x, i) => `<span style="--i:${i}">${glyph('sign')}<b>${x}</b></span>`).join('')}</div>
      <div class="sgSum"><span><small>Doom now</small><b>${had}</b></span><i>+${n}</i><span class="to"><small>If revealed</small><b>${had + n}</b></span></div>
      <p>Only you know these. Hidden, they still count when the game ends.${had + n >= 30 ? ` <strong>Revealing takes you to ${had + n}: the game ends ${s!.phase === 'action' ? 'when the current turn is over' : 'after this Doom Phase'}${six ? '' : ', and without all six Spellbooks you cannot win it'}.</strong>` : ''}</p>
      <div class="dchoices"><button class="wax" data-show>Reveal them to everyone</button>${close}</div>`; play('coin', .8);
    d.querySelector('[data-show]')!.addEventListener('click', () => { d.close(); send(f, { type: 'revealElderSigns' }); }); };
  if (passed) d.innerHTML = `${top}<p>Only ${FACTIONS[f].name} should look. Close this before you pass the screen on.</p><div class="dchoices"><button class="wax" data-look>Show me</button>${close}</div>`; else show();
  d.addEventListener('click', (e) => { const el = e.target as HTMLElement; if (el === d && e.detail) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } if (el.closest('[data-close]')) d.close(); if (el.closest('[data-look]')) show(); });
  window.addEventListener('blur', () => d.close(), { once: true }); d.showModal();
}
/** Whose Elder Signs this screen may show right now: yours online, the only human's, or whoever's turn it is when a screen is passed round. */
const signOwner = (): FactionId | null => { if (!s || s.phase === 'over') return null; if (room) return me ?? null; const h = humans(); if (h.length === 1) return h[0]; const p = activePrompt(s), f = p && 'faction' in p ? p.faction as FactionId : null; return f && !isBot(f) ? f : ui.handed ?? null; };
const signsHtml = (f: FactionId) => { const v = s!.f[f].elderSigns, sum = v.reduce((a, b) => a + b, 0), d = s!.f[f].doom;
  return v.length ? `<div class="mySigns">${v.map((n, i) => `<span style="--i:${i}">${glyph('sign')}<b>${n}</b></span>`).join('')}</div><p><b>${sum}</b> hidden Doom. With your ${d}, you really have <b>${d + sum}</b>.</p>` : '<p>You hold no Elder Signs yet.</p>'; };
/** The quick look: hold E anywhere, or press and hold your own star. */
const signPeek = document.createElement('div'); signPeek.id = 'signPeek'; signPeek.popover = 'manual'; document.body.append(signPeek);
function peekSigns(on: boolean) {
  const f = on ? signOwner() : null; if (!f) { if (signPeek.matches(':popover-open')) signPeek.hidePopover(); return; } if (signPeek.matches(':popover-open')) return;
  tip.style.display = 'none'; rite.classList.remove('show'); signPeek.style.setProperty('--c', C(f)); signPeek.innerHTML = `<h4>${FACTIONS[f].name}: your Elder Signs</h4>${signsHtml(f)}`; signPeek.showPopover(); play('select', .4);
}
addEventListener('keydown', (e) => { if (e.key.toLowerCase() === 'e' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement) && s && !ui.menu) peekSigns(true); });
addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'e') peekSigns(false); });
addEventListener('pointerdown', (e) => { const f = (e.target as HTMLElement).closest?.<HTMLElement>('[data-signs]')?.dataset.signs; if (f && f === signOwner()) { e.preventDefault(); peekSigns(true); } });
for (const x of ['pointerup', 'pointercancel', 'blur']) addEventListener(x, () => peekSigns(false));
let fpTab = 'Overview';
/** How the rules name this faction's Units, so that the faction sheet can underline them. */
const NAMED: Partial<Record<UnitType, string>> = { Acolyte: 'Acolyte Cultists?|Acolytes?', Cthulhu: 'Great Cthulhu(?!.s)|(?<!Great )Cthulhu', Fungi: 'Fungi(?: from Yuggoth)?', KingInYellow: '(?:The )?King [Ii]n Yellow', SpawnOfYog: 'Spawns? of Yog-Sothoth', SerpentMan: 'Serpent M[ae]n', GnophKeh: 'Gnoph[- ]Keh', RhanTegoth: 'Rhan[- ]Tegoth' };
const unitWords = (f: FactionId): UnitWord[] => unitTypes(s!, f).map((t) => ({ words: NAMED[t] ?? `${UNIT_DEFS[t].name}s?`, term: `unit:${f}:${t}` })).sort((a, b) => b.words.length - a.words.length);
/** What one Unit can do, in short: how it fights, its powers, and the Spellbooks that change it. */
function unitCard(term: string) {
  const [, x, y] = term.split(':'), f = x as FactionId, t = y as UnitType, d = UNIT_DEFS[t], { combat, books, innate } = traits(f, t), own = s!.f[f].spellbooks;
  const row = (icon: string, line: string, note = '', off = false) => { const r = rule(line); return `<div class="ucRow ${off ? 'off' : ''}">${icon}<p><b>${r.name || FACTIONS[f].name}</b>${[r.when, note].filter(Boolean).map((w) => ` <i>${w}</i>`).join(' ·')}${r.text.length < 4 ? ' ' : '<br>'}${r.text}</p></div>`; };
  const powers = innate.filter((l) => l !== UNIT_COST_TEXT[t]), sorted = [...books].sort((a, b) => Number(own.includes(b)) - Number(own.includes(a)));
  return `<h4>${esc(d.name)}</h4><div class="rc">${d.kind === 'goo' ? 'Great Old One' : d.kind === 'monster' ? 'Monster' : 'Cultist'} · costs ${summonCost(s!, f, t)} Power</div>${row(medal('battle'), combat)}${powers.map((l) => row('', l)).join('')}
    ${sorted.length ? `<h5>Spellbooks</h5>${sorted.map((b) => row(medal(b), BOOK_TEXT[b], own.includes(b) ? 'active' : 'not taken yet', !own.includes(b))).join('')}` : ''}${powers.length || books.length ? '' : '<p>No special powers.</p>'}`;
}
function inspect(f: FactionId) {
  const S = s!;
  const canReveal = (room ? me === f : !isBot(f)) && !tutor && S.phase !== 'over' && S.f[f].elderSigns.length > 0;
  const page = () => ledger(s ?? S, f, BOOK, fpTab, (t) => traits(f, t).combat, (id) => reqProgress(f, id), (t) => summonCost(s ?? S, f, t)).replace('</aside>', `${canReveal ? '<button class="plaque" data-reveal>Reveal Elder Signs</button>' : ''}</aside>`);
  const words = unitWords(f); sheet('Faction', page(), C(f), words);
  const d = document.querySelector<HTMLDialogElement>('dialog[open]')!;
  d.classList.add('sheet'); d.style.setProperty('--p', P(f));
  d.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-tab], [data-seat], [data-reveal]'); if (!b) return;
    if (b.dataset.seat) { if (b.dataset.seat !== f) { d.close(); inspect(b.dataset.seat as FactionId); } return; }
    if (b.dataset.tab) { fpTab = b.dataset.tab; play('book', .4); const box = document.createElement('div'); box.innerHTML = page(); d.querySelector('.fp')!.replaceWith(box.querySelector('.fp')!); markTerms(d, words); d.querySelector<HTMLElement>(`[data-tab="${fpTab}"]`)?.focus(); return; }
    d.close(); chooseAction(f, { type: 'revealElderSigns' }, 'Reveal Elder Signs', 0);
  });
}

// ---------------------------------------------------------------- Spellbook requirements of the active faction (left edge, R hides it)

function toggleReqs() { ui.reqs = !ui.reqs; try { localStorage.setItem('cw-reqs', ui.reqs ? 'on' : 'off'); } catch { /* ignore */ } play('click', 0.5); render(); }
/** How far along a requirement is, for those that can be counted. */
function reqProgress(f: FactionId, id: string): string {
  const S = s!, mine = S.gates.filter((g) => g.controller && S.units[g.controller].faction === f), areas = new Set(mapUnits(f).map((u) => u.loc));
  const ocean = (g: { area: AreaId }) => AREAS[g.area].ocean;
  if (id === 'GC_OceanGates') return `Yours ${mine.filter(ocean).length}/3 · on the map ${S.gates.filter(ocean).length}/4`;
  if (id === 'CC_Gates4Power15') return `Gates ${gateCount(S, f)}/4 · Power ${S.f[f].power}/15`;
  if (id === 'CC_Gates3Power12') return `Gates ${gateCount(S, f)}/3 · Power ${S.f[f].power}/12`;
  const world = S.gates.length + Object.values(S.units).filter((u) => u.type === 'YogSothoth' && isArea(u.loc)).length;
  if (id === 'OW_Gates8') return `Gates on the map ${world}/8`;
  if (id === 'OW_Gates12') return `Gates on the map ${world}/${S.seats.length <= 3 ? 10 : 12}`;
  if (id === 'OW_EnemyGates') return `Areas ${S.gates.filter((g) => g.controller && S.units[g.controller].faction !== f && areas.has(g.area)).length}/2`;
  if (id === 'WW_OtherPole' && S.f[f].start) return AREAS[S.f[f].start === 'Antarctica' ? 'ArcticOcean' : 'Antarctica'].name;
  if (id === 'WW_AnyTime') return `Worth ${pl(Math.min(3, S.seats.filter((x) => x !== f && S.f[x].spellbooks.length === 6).length), 'Elder Sign')} now`;
  if (id.startsWith('BG_Areas')) return `Areas ${areas.size}/${id.slice(-1)}`;
  if (id === 'BG_ShareAll') { const foes = S.seats.filter((x) => x !== f); return `Enemies ${foes.filter((e) => mapUnits(e).some((u) => areas.has(u.loc))).length}/${foes.length}`; }
  return '';
}
function reqPanel(p: Prompt | undefined) {
  if (!p || p.kind === 'gameOver' || s!.battle) return '';
  const S = s!, f = (room && me ? me : !room && humans().length === 1 ? humans()[0] : S.phase === 'action' && S.current ? S.current : p.faction) as FactionId, st = S.f[f]; // your own list stays put while rivals act
  const tab = `<button class="reqTab" ${on(toggleReqs)} title="${ui.reqs ? 'Hide' : 'Show'} Spellbook requirements (R)" aria-expanded="${ui.reqs}"><img src="./hud/ui/book.webp" alt=""><b>${st.reqsMet.length}/6</b><i>${ui.reqs ? '‹' : '›'}</i></button>`;
  const gods = tutor ? '' : wakings(S, f).map((w) => { const done = w.steps.filter((x) => x.ok).length, card = FACTION_TEXT[f].goos.find((g) => g.name.replace(/^The /, '').toLowerCase() === UNIT_DEFS[w.unit].name.replace(/^The /, '').toLowerCase());
    const go = () => { const p2 = activePrompt(S); if (w.ready && w.area && p2?.kind === 'action' && p2.faction === f && !waitingOn(p2)) { ui.moving = false; ui.picked.clear(); clickArea(w.area); if (!ui.side) scene.flyTo(w.area, .85); } else inspect(f); };
    return `<button class="wake ${w.ready ? 'ready' : ''}" style="--k:${done / w.steps.length}" aria-label="Awaken ${UNIT_DEFS[w.unit].name}: ${done} of ${w.steps.length} conditions met" ${on(go)} ${tipOf(`<h4>${w.ready ? 'Ready to Awaken' : 'To Awaken'} ${UNIT_DEFS[w.unit].name}</h4><ul class="wakeList">${w.steps.map((x) => `<li class="${x.ok ? 'ok' : ''}"><span>${x.text}</span><em>${x.now}</em></li>`).join('')}</ul>${card ? `<p class="mini">${fmt(card.awaken)}</p>` : ''}`)}><i><em class="f-${w.unit}"><img src="./units/${face(f, w.unit)}.webp" alt=""></em></i><b>${w.ready ? 'Awaken' : `${done}/${w.steps.length}`}</b></button>`; }).join('');
  const side = `<div class="reqSide">${tab}${gods}</div>`;
  if (!ui.reqs) return `<div class="reqs shut" style="--c:${C(f)}">${side}</div>`;
  return `<div class="reqs" style="--c:${C(f)};--p:${P(f)}"><div class="reqBody"><h3>${seal(f)}<span>${FACTIONS[f].name}<small>Earn a Spellbook for each</small></span></h3><ul class="noTerms">${[...FACTIONS[f].reqs].sort((a, b) => Number(st.reqsMet.includes(a.id)) - Number(st.reqsMet.includes(b.id))).map((r) => {
    const met = st.reqsMet.includes(r.id), prog = met ? '' : reqProgress(f, r.id);
    const open = ui.openReqs.has(r.id);
    return `<li class="${met ? 'met' : ''} ${open ? 'open' : ''}" role="button" tabindex="0" aria-expanded="${open}" ${on(() => { open ? ui.openReqs.delete(r.id) : ui.openReqs.add(r.id); play('click', .5); render(); })} ${open ? '' : tipOf(`<h4>${SHORT[r.id] ?? 'Requirement'}</h4><p>${r.text}.</p>${prog ? `<p><b>${prog}</b></p>` : ''}<p class="mini">Click to keep the full rule open.</p>`)}><span>${SHORT[r.id] ?? r.text}</span>${open ? `<small class="full">${r.text}.</small>` : ''}${prog ? `<em>${prog}</em>` : ''}</li>`;
  }).join('')}</ul>${st.spellbooks.length ? `<div class="myBooks">${st.spellbooks.map((b) => `<button aria-label="${bookName(b)}" ${on(() => inspect(f))} ${tipOf(bookTip(f, b))}>${medal(b)}</button>`).join('')}</div>` : ''}</div>${side}</div>`;
}

// ---------------------------------------------------------------- the Command Folio (bottom-left)

function setMood(m: Mood) { ui.mood = m; scene.setMood(m); try { localStorage.setItem('cw-mood', m); } catch { /* ignore */ } }
setMood(MOODS[ui.mood] ? ui.mood : 'candle');
if (localStorage.getItem('cw-facing') === 'camera') scene.facing = 'camera';
function folioHead(f: FactionId, status: string, pending = 0) {
  const st = s!.f[f];
  const near = ui.picked.size ? [...ui.picked].map((id) => s!.units[id]).filter((u) => u.faction === f) : ui.sel ? unitsAt(ui.sel, f) : [], lead = [...near].sort((a, b) => Number(UNIT_DEFS[b.type].kind === 'goo') - Number(UNIT_DEFS[a.type].kind === 'goo') || UNIT_DEFS[b.type].cost - UNIT_DEFS[a.type].cost)[0]; // the portrait is whoever you have selected
  return `<div class="bust ${lead ? 'near' : ''}" style="--c:${C(f)};--p:${P(f)}"><img src="${lead ? art(lead) : `./units/${patron[f]}.webp`}" alt="">${lead ? `<span>${UNIT_DEFS[lead.type].name}</span>` : ''}</div><div class="fh" style="--c:${C(f)};--p:${P(f)}"><span class="fseal">${seal(f)}</span><span class="fn">${FACTIONS[f].name}</span>
    <span class="fs">${status}</span><div class="powerReadout" data-f="${f}" data-power="${st.power}" data-cost="${pending}">${powerReadout(st.power, pending, f)}</div></div>`;
}
// Each entry links a unit to the cards that specifically change or use it.
const related: Partial<Record<UnitType, SpellbookId[]>> = {
  DeepOne: ['Devolve'], Shoggoth: ['Absorb'], Starspawn: ['Regenerate'],
  Cthulhu: ['Submerge', 'YhaNthlei'],
  Nightgaunt: ['Abduct'], FlyingPolyp: ['Invisibility'], HuntingHorror: ['SeekAndDestroy'],
  Nyarlathotep: ['Emissary', 'ThousandForms'],
  Ghoul: ['Necrophagy', 'ThousandYoung'], Fungi: ['Ghroth', 'ThousandYoung'],
  DarkYoung: ['RedSign', 'ThousandYoung'], ShubNiggurath: ['RedSign', 'BloodSacrifice', 'ThousandYoung'],
  Undead: ['Zingaya', 'ScreamingDead'], Byakhee: ['Shriek'],
  Mutant: ['MillionFavoredOnes', 'TheyBreakThrough'], Abomination: ['DreadCurse', 'MillionFavoredOnes', 'TheyBreakThrough'], SpawnOfYog: ['DreadCurse', 'MillionFavoredOnes', 'TheyBreakThrough'],
  Wizard: ['EnergyNexus'], SerpentMan: ['AncientSorcery'], Tsathoggua: ['DemandSacrifice', 'CaptureMonster', 'AncientSorcery'],
  Wendigo: ['Howl', 'Cannibalism'], GnophKeh: ['Berserkergang'], Ithaqua: ['ArcticWind'],
  KingInYellow: ['ScreamingDead', 'ThirdEye'], Hastur: ['HeWhoMustNotBeNamed', 'ThirdEye'],
};
const cultBooks: Record<FactionId, SpellbookId[]> = {
  GC: ['Devolve', 'Dreams'], CC: [], BG: ['Frenzy', 'BloodSacrifice'], YS: ['Passion'],
  OW: ['MillionFavoredOnes'], SL: ['CursedSlumber'], WW: ['Cannibalism'],
};
function traits(f: FactionId, t: UnitType) {
  const d = UNIT_DEFS[t], ft = FACTION_TEXT[f];
  const goo = (d.kind === 'goo' ? ft.goos.find(g => g.name.replace(/^The /, '') === d.name.replace(/^The |^Great /, '')) : undefined);
  const books = t === 'Acolyte' ? cultBooks[f] : t === 'HighPriest' ? cultBooks[f].filter((b) => !['Devolve', 'Dreams', 'MillionFavoredOnes', 'Cannibalism'].includes(b)) : related[t] ?? [];
  const innate = [...(goo?.abilities ?? []), ...(t === 'HighPriest' ? [OATH_TEXT] : [])];
  if (f === 'CC' || (f === 'BG' && d.kind === 'monster') || t === 'Cthulhu' || (f === 'OW' && d.cost >= 3)) innate.push(ft.ability);
  if (f === 'WW' && d.kind === 'cultist') innate.push(ft.goos[1].abilities[0]);
  if (f === 'SL' && d.kind === 'monster') innate.push(ft.ability);
  if (UNIT_COST_TEXT[t]) innate.unshift(UNIT_COST_TEXT[t]!);
  const combat = goo?.combat ?? (d.kind === 'cultist' && f !== 'BG' ? 'Combat: 0' : UNIT_COMBAT_TEXT[t] ?? `Combat: ${d.combat}`);
  return { goo, books, innate, combat };
}
function scout(u: Unit, a: AreaId) {
  const S = s!, f = u.faction, t = u.type;
  const { books, innate } = traits(f, t);
  const active = books.filter(b => S.f[f].spellbooks.includes(b))
    .filter(b => !['ThousandYoung', 'BloodSacrifice'].includes(b) || gooInPlay(f, 'ShubNiggurath'))
    .filter(b => b !== 'ThirdEye' || gooInPlay(f, 'Hastur'));
  const abilities = innate.filter((x) => x !== UNIT_COST_TEXT[t]), later = books.filter((b) => !active.includes(b)), keeps = S.gates.some((g) => g.controller === u.id);
  const prompt = activePrompt(S);
  const opponent = prompt && 'faction' in prompt && prompt.faction !== f ? prompt.faction : null;
  const group = t === 'Undead' || t === 'Byakhee';
  const omit = unitsAt(a, f).filter(x => group ? x.type !== t : x.id !== u.id).map(x => x.id);
  const combat = t === 'Nyarlathotep' && !opponent ? S.f[f].spellbooks.length + ' + enemy books'
    : combatOf(S, f, a, opponent ?? f, omit, S.battle?.absorb);
  const line = (icon: string, x: string) => { const r = rule(x); return `<div class="tpRow">${icon}<p><b>${r.name || FACTIONS[f].name}</b>${r.when ? ` <i>${r.when}</i>` : ''}<br>${r.text}</p></div>`; };
  return `<header style="--c:${C(f)}">${seal(f)}<div><b>${esc(name(u))}</b><small>${FACTIONS[f].name} · ${UNIT_DEFS[t].kind === 'goo' ? 'Great Old One' : UNIT_DEFS[t].kind === 'monster' ? 'Monster' : 'Cultist'}</small></div></header>
    <div class="tpStats"><span>${medal('battle')}<b>${combat}</b> ${group ? 'Combat together' : 'Combat'}</span><span>${medal('move')}<b>${hasAbility(S, f, 'CC') ? 2 : 1}</b> ${hasAbility(S, f, 'CC') ? 'Areas' : 'Area'} a move</span>${keeps ? `<span>${medal('gate')}Holds the Gate</span>` : ''}</div>
    ${active.length ? `<h5>Active Spellbooks</h5>${active.map((b) => line(medal(b), BOOK_TEXT[b])).join('')}` : ''}${abilities.length ? `<h5>Powers</h5>${abilities.map((x) => line('', x)).join('')}` : ''}
    ${later.length ? `<p class="later">Gets stronger with ${later.map(bookName).join(', ')}</p>` : ''}`;
}
function unitTip(u: Pick<Unit, 'faction' | 'type'> & { id?: string }, cost?: Order['cost']) {
  const f = u.faction, d = UNIT_DEFS[u.type];
  const { goo, combat, books, innate } = traits(f, u.type);
  const learned = s!.f[f].spellbooks;
  const kind = goo ? 'Great Old One' : d.kind === 'monster' ? 'Monster' : 'Cultist';
  const cards = books.map(b => `<p><span class="bookState">${learned.includes(b) ? 'Learned' : 'Unlock with a Spellbook'}</span>${fmt(BOOK_TEXT[b])}</p>`).join('');
  return `<h4>${esc(d.name)}</h4><div class="rc">${FACTIONS[f].name} · ${kind} · ${cost ?? (UNIT_COST_TEXT[u.type] ? summonCost(s!, f, u.type) : d.cost)} Power${u.id && s!.gates.some(g => g.controller === u.id) ? ' · controls a Gate' : ''}</div>
    <p>${fmt(combat)}</p>${[...(goo ? [goo.awaken] : []), ...innate].map(x => `<p>${fmt(x)}</p>`).join('')}${cards}`;
}
/** The lesson stops a wrong Unit when it is picked, not after the march is planned. */
function pickable(id: string) {
  const ok = tutor?.picks(view(), id) ?? true;
  if (ok === true) return true;
  tutor!.hint = ok; play('error'); return false;
}
function roster(a: AreaId, f: FactionId, mine: boolean) {
  const S = s!, sides = S.seats.filter((x) => unitsAt(a, x).length), many = sides.length > 1;
  // the largest boxes that let everyone here fit inside the folio
  const W = 420, H = 124, fits = (h: number) => { let x = 0, rows = 1; const put = (w: number) => { if (x && x + w > W) { rows++; x = 0; } x += w + 6; }; for (const q of sides) { if (many) put(36); for (let i = 0; i < unitsAt(a, q).length; i++) put(h * .7); } return rows * (h + 6) - 6 <= H; };
  let tall = 112; while (tall > 20 && !fits(tall)) tall -= 2;
  return sides.map((x) => `<div class="rg" style="--c:${C(x)};--p:${P(x)};--tall:${tall}px">${many ? `<span class="rgn" title="${FACTIONS[x].name}">${seal(x)}</span>` : ''}<div class="ports">${unitsAt(a, x).map((u) => {
    const planned = ui.moves.find((m) => m.unit === u.id);
    const click = mine && x === f && ui.moving ? on(() => { if (planned) ui.moves = ui.moves.filter((m) => m.unit !== u.id); else ui.picked.has(u.id) ? ui.picked.delete(u.id) : pickable(u.id) && ui.picked.add(u.id); ui.err = ''; render(); })
      : mine && x === f ? on(() => { if (pickable(u.id)) { ui.moving = true; ui.picked.add(u.id); } ui.err = ''; render(); }) : '';
    return `<button data-unit="${u.id}" class="port ${ui.picked.has(u.id) ? 'picked' : ''} ${planned ? 'planned' : ''} ${S.gates.some((g) => g.controller === u.id) ? 'gk' : ''}" ${click} ${tipOf(unitTip(u))}><img src="${art(u)}" alt="" decoding="sync">${planned ? `<span class="to">→ ${AREAS[planned.to].name}</span>` : ''}</button>`;
  }).join('')}</div></div>`).join('');
}
function armies(f: FactionId) {
  const S = s!, sorts = (x: AreaId) => new Set(unitsAt(x, f).map((u) => u.type)).size;
  const occ = M(S).areas.filter((x) => unitsAt(x, f).length).sort((x, y) => sorts(y) - sorts(x) || unitsAt(y, f).length - unitsAt(x, f).length);
  return `<div class="armies n${Math.min(occ.length, 5)}">${occ.map((x) => {
    const here = unitsAt(x, f), kinds = [...new Set(here.map((u) => u.type))].sort((p, q) => UNIT_DEFS[q].cost - UNIT_DEFS[p].cost), foes = S.seats.filter((e) => e !== f && unitsAt(x, e).length), might = combatOf(S, f, x, foes[0] ?? S.seats.find((e) => e !== f)!);
    return `<button data-army="${x}" class="army ${ui.sel === x ? 'on' : ''}" ${on(() => { clickArea(x); if (!ui.side) scene.flyTo(x, 0.85, ui.reqs ? 2.4 : 0); })}><span class="an">${S.gates.some((q) => q.area === x && q.controller && S.units[q.controller].faction === f) ? glyph('gate') : ''}${AREAS[x].name}<small>${foes.map((e) => `<i style="--c:${C(e)}" title="${FACTIONS[e].name} is here too"></i>`).join('')}${might ? `Combat ${might}` : ''}</small></span>
      <span class="th k${Math.min(kinds.length, 4)}">${kinds.map((t) => { const n = here.filter((u) => u.type === t).length; return `<span title="${n} ${UNIT_DEFS[t].name}"><img src="./units/${face(f, t)}.webp" alt="">${n > 1 ? `<b>${n}</b>` : ''}</span>`; }).join('')}</span></button>`;
  }).join('') || '<p class="muted">No Units on the map. Recruit a Cultist anywhere.</p>'}</div>`;
}
/** The dice each side would roll here, once an enemy is in reach. */
function areaDice(a: AreaId, f: FactionId) {
  const S = s!, foes = S.seats.filter((e) => e !== f && unitsAt(a, e).length); if (!foes.length || !unitsAt(a, f).length) return '';
  return `<span class="rDice" ${tipOf('<h4>If you fight here</h4><p>The number of dice each side would roll now.</p>')}>${[[f, combatOf(S, f, a, foes[0])] as const, ...foes.map((e) => [e, combatOf(S, e, a, f)] as const)].map(([x, n]) => `<i style="--c:${C(x)}">${seal(x)}<b>${n}</b></i>`).join('')}</span>`;
}
function folio(p: Prompt | undefined) {
  if (!p || p.kind === 'gameOver' || s!.battle) return '';
  const S = s!, f = ('faction' in p ? p.faction : null) as FactionId | null;
  if (!f) return '';
  const pending = ui.moving ? new Set([...ui.moves.map((m) => m.unit), ...ui.picked]).size : 0;
  if (!acting(p)) return folioHead(f, 'Decision') + `<p class="ctx">${decisionText(p)}</p>`;
  const st = S.f[f];
  const status = p.kind === 'nexus' ? 'Energy Nexus: one Action from here, before the Battle' : S.turnState.mainDone ? (unlimitedBattle(S, f) ? 'Action taken · you may still Battle' : 'Action taken: end your turn') : S.turnState.chained ? 'Bonus Action' : st.spellbooks.length === 6 ? 'Take one Action · Battle is Unlimited' : 'Take one Action';
  const a = ui.sel;
  if (!a) return folioHead(f, status, pending) + `<h3 class="ft">Your armies <small>Tab cycles</small></h3>` + armies(f);
  const g = S.gates.find((q) => q.area === a), owner = g?.controller ? S.units[g.controller].faction : null;
  return folioHead(f, status, pending) + `<div class="rh"><button class="back" ${on(() => { ui.sel = null; ui.err = ''; render(); })} title="Back to your armies (Esc)">‹</button><span class="rn">${AREAS[a].name}</span><span class="rk">${AREAS[a].ocean ? 'Ocean' : 'Land'}${g ? ` · Gate: ${owner ? `<b style="color:${C(owner)}">${FACTIONS[owner].name}</b>` : 'abandoned'}` : ''}${S.desecrated.includes(a) ? ' · Desecrated' : ''}</span>${areaDice(a, f)}</div>` + `<div class="here"><div class="roster">${roster(a, f, true) || '<p class="muted">Nobody here.</p>'}</div></div>`;
}
function decisionText(p: Prompt): string {
  const S = s!;
  switch (p.kind) {
    case 'chooseCaptive': return `Choose which of your Units in ${AREAS[p.area].name} ${({ capture: 'is captured', dreams: 'is replaced through Dreams', zingaya: 'becomes Undead through Zingaya', avatar: 'swaps places with Shub-Niggurath through Avatar', captureMonster: 'is captured by Tsathoggua' } as Record<string, string>)[p.reason]}.`;
    case 'ghrothPlace': return `"${BOOK_TEXT.Ghroth.split('. ').slice(-1)[0]}" Click any Area, then choose whose Acolyte appears there.`;
    case 'bloodSacrifice': return fmt(BOOK_TEXT.BloodSacrifice);
    case 'setup': return p.faction === 'WW' ? 'Choose your starting Area: one of the two poles.' : 'Choose your starting Area: any Area without another faction.';
    case 'deathBelow': return `${fmt(FACTION_TEXT.SL.ability)} Click an Area for your ${UNIT_DEFS[p.unit].name}.`;
    case 'serpentReturn': return 'Ancient Sorcery ends: the Serpent Man returns to any Area you click.';
    case 'curseRetreat': return `Dread Curse: choose where the Pained Units in ${AREAS[S.curse!.area].name} flee.`;
    case 'loseAcolytes': return `Ghroth: eliminate ${pl(p.count, 'Cultist')}. Pick them below or on the board.`;
    default: return S.battle ? `Battle of ${AREAS[S.battle.area].name}` : '';
  }
}

// ---------------------------------------------------------------- the Order Bar (bottom-centre)

type Order = { title: string; icon: string; cost: number | string | null; cmd: Command; cls?: string; preview?: string; reason?: string; key?: string; text?: string; aim?: { say: string; areas: AreaId[]; make: (a: AreaId) => Command }; look?: boolean; where?: string };
function medallion(o: Order, n: number, f: FactionId) {
  const text = o.text ?? CORE[o.cmd.type] ?? fullFor(o.title);
  const off = !!o.reason;
  const detail = o.cmd.type === 'summon'
    ? unitTip({ type: o.cmd.unit, faction: f }, o.cost) + (off ? `<p class="why">${esc(o.reason!)}</p>` : '')
    : riteHtml(o.title, o.cost, text, o.preview ?? '', o.reason ?? '');
  const spend = !off && typeof o.cost === 'number' ? `data-spend="${o.cost}"` : '';
  return `<button data-cmd="${o.cmd.type}${'unit' in o.cmd ? `:${o.cmd.unit}` : ''}" ${spend} class="med ${o.cls ?? ''} ${off ? 'off' : ''}" ${off ? 'disabled' : on(() => o.aim ? takeAim(f, o) : chooseAction(f, o.cmd, o.title, o.cost))} ${tipOf(detail)} ${off ? '' : `data-hk="${n}"`} ${o.key ? `data-key="${o.key}"` : ''}>
    <span class="sock">${o.icon}</span>${o.cost !== null && o.cost !== '' ? `<span class="cb">${typeof o.cost === 'number' ? o.cost : '·'}</span>` : ''}${off ? '' : `<span class="hk">${n}</span>`}<span class="lb">${esc(o.title)}${o.where ? `<small>${esc(o.where)}</small>` : ''}</span></button>`;
}
const iconFor = (t: string, f: FactionId, piece?: UnitType) => piece ? `<img class="pc" src="./units/${face(f, piece)}.webp" alt="">` : actionMark(t) === 'gate' ? medal('build') : glyph(actionMark(t));
/** Start choosing an Area for an order. */
function takeAim(f: FactionId, o: Order) {
  const aim = o.aim!;
  const go = (a: AreaId) => {
    const cmd = aim.make(a), foes = 'enemy' in cmd && cmd.type !== 'battle' ? s!.seats.filter((enemy) => enemy !== f && apply(s!, f, { ...cmd, enemy } as Command).ok) : [];
    if (foes.length === 1) return chooseAction(f, { ...cmd, enemy: foes[0] } as Command, o.title, o.cost); // only one victim there: the click is the order
    if (o.look) { ui.sel = a; ui.err = ''; ui.whom = foes.length > 1 ? cmd.type : ''; return render(); } // Battle opens the Area first, so the odds are seen
    chooseAction(f, cmd, o.title, o.cost);
  };
  if (aim.areas.length === 1) return go(aim.areas[0]);
  ui.aim = { title: o.title, say: aim.say, areas: aim.areas, go }; ui.err = ''; ui.moving = false; ui.picked.clear(); play('select', 0.6); render();
}
const aimBar = () => `<p class="ctx"><b>${esc(ui.aim!.title)}</b> · ${ui.aim!.say}</p>${ui.err ? `<p class="err">${esc(ui.err)}</p>` : ''}<div class="meds"><button class="med" ${on(() => { ui.aim = null; ui.err = ''; render(); })}><span class="sock">${glyph('undo')}</span><span class="hk">Esc</span><span class="lb">Cancel</span></button></div>`;
function battleOdds(f: FactionId, a: AreaId, e: FactionId) {
  const m = combatOf(s!, f, a, e), t = combatOf(s!, e, a, f);
  const ev = (n: number) => `<b>${(n / 6).toFixed(1)}</b> Kill · <b>${(n / 3).toFixed(1)}</b> Pain`;
  return `<div class="odds"><div><span class="big">${m}</span> dice<br>you expect ${ev(m)}</div><div><span class="big">${t}</span> dice<br>they expect ${ev(t)}</div></div>`;
}
/** Desecrate also places a Unit costing 2 or less: the ones still in the Pool. */
const gains = (S: GameState) => (['Undead', 'Byakhee', 'Acolyte'] as UnitType[]).filter((t) => Object.values(S.units).some((u) => u.faction === 'YS' && u.type === t && u.loc === 'pool'));
function buildOrders(f: FactionId) {
  const S = s!, a = ui.sel, enemies = S.seats.filter((x) => x !== f);
  const here: Order[] = [], anywhere: Order[] = [], off: Order[] = [];
  const explain = new Set(['recruit', 'buildGate', 'summon', 'awaken', 'battle', 'capture', 'dreams']);
  const add = (list: Order[], o: Order) => {
    const r = apply(S, f, o.cmd);
    if (r.ok) list.push(o);
    else if (explain.has(o.cmd.type) && !/not your|bad area|cannot Awaken that|no enemy Cultist there|no enemy Acolyte there/.test(r.error)
      && (!['battle', 'capture', 'dreams'].includes(o.cmd.type) || (a && unitsAt(a, (o.cmd as { enemy: FactionId }).enemy).length > 0))
      && (o.cmd.type !== 'dreams' || S.f[f].spellbooks.includes('Dreams'))) off.push({ ...o, reason: r.error.charAt(0).toUpperCase() + r.error.slice(1) });
  };
  /** An order that asks for an Area next: offered when at least one Area would do. */
  const aimed = (list: Order[], o: Omit<Order, 'cmd'>, say: string, make: (x: AreaId) => Command) => {
    const areas = M(S).areas.filter((x) => apply(S, f, make(x)).ok);
    if (areas.length) list.push({ ...o, cmd: make(areas[0]), aim: { say, areas, make } });
  };
  const frost = S.iceAge && f !== 'WW' ? `<p>1 more Power if it ends in ${AREAS[S.iceAge].name} (Ice Age).</p>` : '';
  const ice = a ? iceTax(S, f, [a]) : 0; // Ice Age: 1 more for an Action that ends here
  if (a) {
    if (unitsAt(a, f).length && S.f[f].power > 0 && !S.turnState.mainDone) here.push({ title: 'Move', icon: glyph('move'), cost: '1 per Unit', cmd: { type: 'move', moves: [] }, key: 'move' });
    add(here, { title: 'Recruit Cultist', icon: iconFor('Recruit', f, 'Acolyte'), cost: 1 + ice, cmd: { type: 'recruit', area: a } });
    if (S.opts?.highPriests) add(here, { title: 'Recruit High Priest', icon: iconFor('Recruit', f, 'HighPriest'), cost: 3 + ice, cmd: { type: 'recruit', area: a, unit: 'HighPriest' } });
    add(here, { title: 'Build Gate', icon: medal('build'), cost: 3 + ice, cmd: { type: 'buildGate', area: a } });
    for (const t of FACTIONS[f].units) {
      const d = UNIT_DEFS[t];
      if (d.kind === 'monster') add(here, { title: `Summon ${d.name}`, icon: iconFor('Summon', f, t), cost: summonCost(S, f, t) + ice, cmd: { type: 'summon', unit: t, area: a } });
      if (d.kind === 'goo') {
        const sac = mapUnits(f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist').sort((x, y) => Number(S.gates.some((q) => q.controller === x.id)) - Number(S.gates.some((q) => q.controller === y.id))).slice(0, 2).map((u) => u.id);
        add(here, { title: `Awaken ${d.name}`, icon: iconFor('Awaken', f, t), cost: (S.f[f].awakened[t] && (t === 'Cthulhu' || (t === 'Tsathoggua' && hasAbility(S, f, 'GC'))) ? 4 : d.cost) + ice, cmd: { type: 'awaken', unit: t, area: a, sacrifice: t === 'ShubNiggurath' ? sac : undefined }, cls: 'gold' });
      }
    }
    for (const e of enemies) {
      add(here, { title: `Battle ${FACTIONS[e].name}`, icon: glyph('battle'), cost: 1 + ice, cmd: { type: 'battle', area: a, enemy: e }, cls: 'red', preview: battleOdds(f, a, e), key: 'battle' });
      add(here, { title: `Capture ${FACTIONS[e].name} Cultist`, icon: glyph('capture'), cost: 1 + ice, cmd: { type: 'capture', area: a, enemy: e } });
      add(here, { title: `Dreams on ${FACTIONS[e].name}`, icon: medal('Dreams'), cost: 2 + ice, cmd: { type: 'dreams', area: a, enemy: e } });
      add(here, { title: `Zingaya on ${FACTIONS[e].name}`, icon: medal('Zingaya'), cost: 1 + ice, cmd: { type: 'zingaya', area: a, enemy: e } });
    }
    for (const e of enemies) add(here, { title: `Capture Monster: ${FACTIONS[e].name}`, icon: medal('CaptureMonster'), cost: 1 + ice, cmd: { type: 'captureMonster', area: a, enemy: e } });
    const mover = unitsAt(a, f).filter((u) => UNIT_DEFS[u.type].cost >= 3).sort((x, y) => UNIT_DEFS[x.type].cost - UNIT_DEFS[y.type].cost);
    if (hasAbility(S, f, 'OW')) for (const u of new Map(mover.map((x) => [x.type, x])).values())
      aimed(here, { title: `The Beyond One: ${UNIT_DEFS[u.type].name}`, icon: medal('BeyondOne'), cost: 1, preview: frost, cls: 'gold' }, `click where the ${UNIT_DEFS[u.type].name} carries this Gate`, (x) => ({ type: 'beyondOne', unit: u.id, to: x }));
    const serpent = unitsAt(a, f).find((u) => u.type === 'SerpentMan');
    if (serpent) for (const e of enemies) add(here, { title: `Ancient Sorcery: ${FACTIONS[e].name}`, icon: medal('AncientSorcery'), cost: 1, cmd: { type: 'ancientSorcery', unit: serpent.id, faction: e }, preview: `<p>You would borrow: ${fmt(FACTION_TEXT[e].ability)}</p>` });
    add(here, { title: 'Cursed Slumber', icon: medal('CursedSlumber'), cost: 1, cmd: { type: 'cursedSlumber', area: a } });
    for (const x of S.seats) add(here, { title: `Avatar: ${FACTIONS[x].name}`, icon: medal('heart'), cost: 1, cmd: { type: 'avatar', area: a, faction: x } });
    const holders = unitsAt(a, f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist' || (u.type === 'DarkYoung' && S.f[f].spellbooks.includes('RedSign')));
    const kinds = [...new Map(holders.map((u) => [u.type, u])).values()];
    for (const u of kinds) add(here, { title: kinds.length > 1 ? `Control Gate with ${UNIT_DEFS[u.type].name}` : 'Control Gate', icon: medal('gate'), cost: null, cmd: { type: 'controlGate', area: a, unit: u.id } });
    const leaving = S.gates.find((q) => q.area === a);
    add(here, { title: 'Abandon Gate', icon: medal('gate'), cost: null, cmd: { type: 'abandonGate', area: a }, preview: leaving ? `<p class="why">The Gate in ${AREAS[a].name} will be uncontrolled.</p>` : '' });
    add(here, { title: 'Shriek of the Byakhee', icon: medal('Shriek'), cost: 1 + ice, cmd: { type: 'shriek', byakhee: mapUnits(f).filter((u) => u.type === 'Byakhee' && u.loc !== a).map((u) => u.id), to: a } });
    const king = mapUnits(f).find((u) => u.type === 'KingInYellow');
    if (king) add(here, { title: 'The Screaming Dead', icon: medal('ScreamingDead'), cost: 1 + ice, cmd: { type: 'screamingDead', to: a, undead: unitsAt(king.loc, f).filter((u) => u.type === 'Undead').map((u) => u.id) } });
    add(here, { title: 'He Who Must Not Be Named', icon: medal('HeWhoMustNotBeNamed'), cost: 1 + ice, cmd: { type: 'heWhoMustNotBeNamed', to: a } });
    add(here, { title: 'Cthulhu rises', icon: medal('wave'), cost: 0 + ice, cmd: { type: 'unsubmerge', area: a }, cls: 'gold' });
    if (f === 'GC' && S.f.GC.spellbooks.includes('Devolve')) {
      const ac = unitsAt(a, 'GC').filter((u) => u.type === 'Acolyte').sort((x, y) => Number(S.gates.some((q) => q.controller === x.id)) - Number(S.gates.some((q) => q.controller === y.id)))[0];
      if (ac) add(here, { title: 'Devolve', icon: medal('Devolve'), cost: null, cmd: { type: 'devolve', units: [ac.id] } });
    }
  }
  if (a) for (const m of travels(f)) if (!apply(S, f, m.make(a)).ok) aimed(anywhere, m.o, m.say, m.make); // standing on Hastur, the King or a Byakhee: the power is here too
  const cth = mapUnits(f).find((u) => u.type === 'Cthulhu');
  if (cth) add(anywhere, { title: 'Submerge', icon: medal('Submerge'), cost: 1, cmd: { type: 'submerge', units: unitsAt(cth.loc, f).filter((u) => u.id !== cth.id).map((u) => u.id) } });
  const third = S.f[f].spellbooks.includes('ThirdEye') && gooInPlay(f, 'Hastur') ? 1 : 2;
  const kingAt = f === 'YS' ? mapUnits(f).find((u) => u.type === 'KingInYellow')?.loc as AreaId | undefined : undefined;
  if (kingAt) {
    const n = Math.min(6, unitsAt(kingAt, f).length), odds = `<p><b>Roll ${n} or lower on one die: ${Math.round(n / 6 * 100)}%.</b> One pip for each of your Units with the King.</p>`, o = { icon: glyph('ritual'), cost: third, preview: odds };
    add(anywhere, { ...o, title: `Desecrate ${AREAS[kingAt].name}`, where: `${Math.round(n / 6 * 100)}% chance`, cmd: { type: 'desecrate', gain: gains(S)[0] }, text: fullFor('Desecrate') });
  }
  if (f === 'OW' && S.f.OW.spellbooks.includes('DreadCurse')) {
    const n = mapUnits('OW').filter((u) => u.type === 'Abomination' || u.type === 'SpawnOfYog').length, dice = S.opts?.duel ? Math.ceil(n / 2) : n;
    aimed(anywhere, { title: 'Dread Curse of Azathoth', icon: medal('DreadCurse'), cost: 2, cls: 'red', preview: `<p>You would roll ${pl(dice, 'die').replace('dies', 'dice')}.</p>${frost}` }, `click an Area with enemy Units · ${dice} Combat ${dice === 1 ? 'die' : 'dice'}`, (x) => ({ type: 'dreadCurse', area: x }));
  }
  if (S.slumber && f === 'SL') aimed(anywhere, { title: 'Cursed Slumber: wake the Gate', icon: medal('CursedSlumber'), cost: 1, preview: frost }, 'click an Area without a Gate', (x) => ({ type: 'wakeSlumber', area: x }));
  if (f === 'WW') aimed(anywhere, { title: 'Ice Age', icon: medal('IceAge'), cost: 1 }, 'click the Area to freeze', (x) => ({ type: 'iceAge', area: x }));
  add(anywhere, { title: 'Lethargy', icon: medal('Lethargy'), cost: iceTax(S, f, mapUnits(f).filter((u) => u.type === 'Tsathoggua').map((u) => u.loc)), cmd: { type: 'lethargy' } });
  const reqText = (id: string) => `Spellbook requirement: ${FACTIONS.SL.reqs.find((x) => x.id === id)!.text}`;
  add(anywhere, { title: 'Give 1 Power to everyone', icon: glyph('book'), cost: 3, cmd: { type: 'bargain', which: 'give1' }, text: reqText('SL_Give1') });
  add(anywhere, { title: 'Take 1 Power from everyone', icon: glyph('book'), cost: 3, cmd: { type: 'bargain', which: 'drain1' }, text: reqText('SL_Drain1') });
  add(anywhere, { title: 'Give a rival 3 Power', icon: glyph('book'), cost: 3, cmd: { type: 'bargain', which: 'give3', faction: enemies[0] }, text: reqText('SL_Give3') });
  add(anywhere, { title: 'Hibernate', icon: medal('Hibernate'), cost: 0, cmd: { type: 'hibernate' } });
  add(anywhere, { title: 'Sacrifice Ithaqua', icon: glyph('kill'), cost: 0, cmd: { type: 'sacrificeIthaqua' }, text: 'Two-player games (Action): Sacrifice Ithaqua to earn the Spellbook for "Another Faction has six Faction Spellbooks".' });
  add(anywhere, { title: 'The Thousand Forms', icon: medal('ThousandForms'), cost: 0, cmd: { type: 'thousandForms' } });
  add(anywhere, { title: 'Ghroth', icon: medal('Ghroth'), cost: 2, cmd: { type: 'ghroth' } });
  add(anywhere, { title: 'Pay 4 Power', icon: glyph('book'), cost: 4, cmd: { type: 'payForSpellbook', amount: 4 } });
  add(anywhere, { title: 'Pay 6 Power', icon: glyph('book'), cost: 6, cmd: { type: 'payForSpellbook', amount: 6 } });
  add(anywhere, { title: 'Pay 10 Power (both)', icon: glyph('book'), cost: 10, cmd: { type: 'payForSpellbook', amount: 10 } });
  add(anywhere, { title: 'Eliminate two Cultists', icon: glyph('kill'), cost: 0, cmd: { type: 'sacrificeTwo', units: mapUnits(f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist').slice(0, 2).map((u) => u.id) } });
  add(anywhere, { title: 'Give a rival 3 Doom', icon: glyph('doom'), cost: 0, cmd: { type: 'grantDoom', faction: enemies[0] } });
  return { here, anywhere, off };
}
/** Spellbook Actions that send someone somewhere: you choose the power first, then the Area. */
function travels(f: FactionId): { o: Omit<Order, 'cmd'>; say: string; make: (x: AreaId) => Command }[] {
  const S = s!, has = (b: SpellbookId) => S.f[f].spellbooks.includes(b), king = mapUnits(f).find((u) => u.type === 'KingInYellow'), dead = king ? unitsAt(king.loc as AreaId, f).filter((u) => u.type === 'Undead').map((u) => u.id) : [];
  return [
    ...(has('HeWhoMustNotBeNamed') ? [{ o: { title: 'He Who Must Not Be Named', icon: medal('HeWhoMustNotBeNamed'), cost: 1 }, say: 'click an Area with a Cultist, and Hastur appears there. You then take a second Action', make: (to: AreaId): Command => ({ type: 'heWhoMustNotBeNamed', to }) }] : []),
    ...(has('ScreamingDead') ? [{ o: { title: 'The Screaming Dead', icon: medal('ScreamingDead'), cost: 1 }, say: 'click an adjacent Area for the King. You then take a second Action', make: (to: AreaId): Command => ({ type: 'screamingDead', to, undead: dead }) }] : []),
    ...(has('Shriek') ? [{ o: { title: 'Shriek of the Byakhee', icon: medal('Shriek'), cost: 1 }, say: 'click where the Byakhee fly', make: (to: AreaId): Command => ({ type: 'shriek', byakhee: mapUnits(f).filter((u) => u.type === 'Byakhee' && u.loc !== to).map((u) => u.id), to }) }] : []),
  ];
}
/** Nothing selected: every kind of Action you can take somewhere, with the number of places. Clicking one lights those places. */
const WHY: Record<string, string> = { recruit: 'None left in your Pool', buildGate: 'You need a Cultist in an Area that has no Gate', summon: 'You need a Gate you control, and one of these left in your Pool', battle: 'No enemy shares an Area with a Unit of yours that has Combat', capture: 'No unprotected enemy Cultist shares an Area with a Monster or Great Old One of yours',
  dreams: 'You need an Acolyte in your Pool, and an enemy Acolyte on the map', zingaya: 'No Undead of yours shares an Area with an enemy Acolyte, or your Pool has no Undead', captureMonster: 'No unprotected enemy Monster shares an Area with Tsathoggua', cursedSlumber: 'You need a Gate you control', ancientSorcery: 'You need a Serpent Man on the map, with power left to borrow', avatar: 'No Monster or Cultist to swap places with', beyondOne: 'You need a Unit costing 3 or more at a Gate, and an Area without one', shriek: 'You need a Byakhee on the map' };
function boardOrders(f: FactionId, off: Order[] = []): Order[] {
  const S = s!, list: Order[] = [], enemies = S.seats.filter((x) => x !== f), areas = M(S).areas;
  const done = S.turnState.mainDone; if (!S.f[f].power) return list;
  const spots = (o: Omit<Order, 'cmd'>, make: (x: AreaId) => Command, ok = (x: AreaId) => apply(S, f, make(x)).ok, say = 'click a glowing Area') => {
    const at = areas.filter(ok);
    if (!at.length && !done && o.cls !== 'gold') { const near = areas.find((x) => unitsAt(x, f).length && S.gates.some((g) => g.area === x)) ?? areas[0], r = apply(S, f, make(near)), short = typeof o.cost === 'number' && S.f[f].power < o.cost;
      off.push({ ...o, cmd: make(near), where: short ? `needs ${o.cost} Power` : 'not now', reason: short ? `You have ${S.f[f].power} of the ${o.cost} Power it costs` : WHY[make(near).type] ?? (r.ok ? '' : r.error.charAt(0).toUpperCase() + r.error.slice(1)) }); }
    if (at.length) list.push({ ...o, cmd: make(at[0]), where: at.length === 1 ? AREAS[at[0]].name : `${at.length} Areas`, aim: { say, areas: at, make } });
    return at.length > 0;
  };
  if (mapUnits(f).length && !done) list.push({ title: 'Move', icon: glyph('move'), cost: '1 per Unit', cmd: { type: 'move', moves: [] }, key: 'move' });
  spots({ title: 'Recruit Cultist', icon: iconFor('Recruit', f, 'Acolyte'), cost: 1 }, (area) => ({ type: 'recruit', area }));
  if (S.opts?.highPriests) spots({ title: 'Recruit High Priest', icon: iconFor('Recruit', f, 'HighPriest'), cost: 3 }, (area) => ({ type: 'recruit', area, unit: 'HighPriest' }));
  spots({ title: 'Build Gate', icon: medal('build'), cost: 3 }, (area) => ({ type: 'buildGate', area }));
  for (const t of FACTIONS[f].units) if (UNIT_DEFS[t].kind === 'monster') spots({ title: `Summon ${UNIT_DEFS[t].name}`, icon: iconFor('Summon', f, t), cost: summonCost(S, f, t) }, (area) => ({ type: 'summon', unit: t, area }));
  const vs = (type: 'battle' | 'capture') => (area: AreaId): Command => ({ type, area, enemy: enemies.find((enemy) => apply(S, f, { type, area, enemy }).ok) ?? enemies[0] });
  spots({ title: unlimitedBattle(S, f) ? 'Unlimited Battle' : 'Battle', icon: glyph('battle'), cost: 1, cls: 'red', key: 'battle', look: true }, vs('battle'));
  spots({ title: 'Capture', icon: glyph('capture'), cost: 1, look: true }, vs('capture'));
  // every learned Spellbook that is an Action, wherever it can be used: greyed with the reason when it cannot
  const knows = (b: SpellbookId) => S.f[f].spellbooks.includes(b), on2 = (type: 'dreams' | 'zingaya' | 'captureMonster') => (area: AreaId): Command => ({ type, area, enemy: enemies.find((enemy) => apply(S, f, { type, area, enemy }).ok) ?? enemies[0] });
  for (const m of travels(f)) spots(m.o, m.make, undefined, m.say);
  if (knows('Dreams')) spots({ title: 'Dreams', icon: medal('Dreams'), cost: 2, look: true }, on2('dreams'));
  if (knows('Zingaya')) spots({ title: 'Zingaya', icon: medal('Zingaya'), cost: 1, look: true }, on2('zingaya'));
  if (knows('CaptureMonster')) spots({ title: 'Capture Monster', icon: medal('CaptureMonster'), cost: 1, look: true }, on2('captureMonster'));
  if (knows('CursedSlumber') && !S.slumber) spots({ title: 'Cursed Slumber', icon: medal('CursedSlumber'), cost: 1 }, (area) => ({ type: 'cursedSlumber', area }));
  if (knows('AncientSorcery')) spots({ title: 'Ancient Sorcery', icon: medal('AncientSorcery'), cost: 1, look: true }, (area) => ({ type: 'ancientSorcery', unit: unitsAt(area, f).find((u) => u.type === 'SerpentMan')?.id ?? '', faction: enemies[0] }), (area) => { const u = unitsAt(area, f).find((x) => x.type === 'SerpentMan'); return !!u && enemies.some((faction) => apply(S, f, { type: 'ancientSorcery', unit: u.id, faction }).ok); });
  if (gooInPlay(f, 'ShubNiggurath')) spots({ title: 'Avatar', icon: medal('heart'), cost: 1, look: true }, (area) => ({ type: 'avatar', area, faction: S.seats.find((faction) => apply(S, f, { type: 'avatar', area, faction }).ok) ?? f }));
  if (hasAbility(S, f, 'OW')) spots({ title: 'The Beyond One', icon: medal('BeyondOne'), cost: 1, look: true }, (area) => ({ type: 'beyondOne', unit: unitsAt(area, f)[0]?.id ?? '', to: area }), (area) => unitsAt(area, f).some((u) => UNIT_DEFS[u.type].cost >= 3 && areas.some((to) => apply(S, f, { type: 'beyondOne', unit: u.id, to }).ok)));
  if (Object.values(S.units).some((u) => u.faction === f && u.type === 'Cthulhu' && u.loc === 'submerged')) spots({ title: 'Cthulhu rises', icon: medal('Submerge'), cost: 0 }, (area) => ({ type: 'unsubmerge', area }), undefined, 'click where Cthulhu comes up');
  for (const t of FACTIONS[f].units) { // a Great Old One is always listed: awake, ready, or with what is missing
    if (UNIT_DEFS[t].kind !== 'goo' || Object.values(S.units).some((u) => u.faction === f && u.type === t && u.loc !== 'pool')) continue;
    const cost = S.f[f].awakened[t] && (t === 'Cthulhu' || (t === 'Tsathoggua' && hasAbility(S, f, 'GC'))) ? 4 : UNIT_DEFS[t].cost;
    const sac = t === 'ShubNiggurath' ? mapUnits(f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist').sort((x, y) => Number(S.gates.some((q) => q.controller === x.id)) - Number(S.gates.some((q) => q.controller === y.id))).slice(0, 2).map((u) => u.id) : undefined;
    const make = (area: AreaId): Command => ({ type: 'awaken', unit: t, area, sacrifice: sac }), o = { title: `Awaken ${UNIT_DEFS[t].name}`, icon: iconFor('Awaken', f, t), cost, cls: 'gold' };
    if (spots(o, make) || done) continue;
    const mine = S.gates.find((g) => g.controller && S.units[g.controller].faction === f)?.area ?? mapUnits(f)[0]?.loc as AreaId | undefined, r = mine && apply(S, f, make(mine));
    if (r && !r.ok) list.push({ ...o, cmd: make(mine), where: S.f[f].power < cost ? `needs ${cost} Power` : 'not yet', reason: S.f[f].power < cost ? `You have ${S.f[f].power} of the ${cost} Power it costs` : r.error.charAt(0).toUpperCase() + r.error.slice(1) });
  }
  return list;
}
function orders(p: Prompt | undefined): string {
  if (!p || p.kind === 'gameOver') return '';
  const S = s!, f = ('faction' in p ? p.faction : null) as FactionId | null;
  if (!f) return '';
  const err = ui.err ? `<p class="err">${esc(ui.err)}</p>` : '';
  if (ui.aim) return aimBar();
  if (!acting(p)) return decisionOrders(p, f, err);
  if (ui.moving) return marchBar(f, err);
  const { here, anywhere, off } = buildOrders(f), whom = ui.sel && ui.whom ? here.filter((o) => o.cmd.type === ui.whom) : [];
  if (whom.length > 1) return `<p class="ctx"><b>${esc(whom[0].title.split(/ on | [A-Z][a-z]+ [A-Z]|: /)[0])}</b> in ${AREAS[ui.sel!].name}: choose whose</p>${err}<div class="meds">${whom.map((o, i) => medallion(o, i + 1, f)).join('')}${choice('Cancel', () => { ui.whom = ''; ui.sel = null; render(); }, glyph('undo'))}</div>`;
  ui.whom = '';
  if (!ui.sel && (!tutor || tutor.open) && p.kind === 'action') here.push(...boardOrders(f, off));
  let n = 1;
  const ctx = p.kind === 'nexus' ? `Energy Nexus: take one Action from ${AREAS[p.area].name}, or let the Battle begin` : S.turnState.mainDone ? tutor && !tutor.open ? 'Action taken. Press <b>End Turn</b> when you are ready.' : 'Action taken. <b>Undo</b> it if you changed your mind, or press <b>End Turn</b>.' : ui.sel ? `${AREAS[ui.sel].name}: choose an Action` : tutor && !tutor.open ? 'Click a Unit to move it, or an Area to see its Actions' : '<b>Choose an Action</b>, or click an Area or a Unit on the map';
  const blocked = ui.sel && unitsAt(ui.sel, f).length && off.some(o => o.cmd.type === 'battle' && o.reason?.includes('1 Combat die'));
  const guarded = off.find((o) => o.cmd.type === 'capture' && o.reason?.includes('protects'));
  const hint = guarded && !blocked ? `Capture blocked: ${guarded.reason!.charAt(0).toLowerCase() + guarded.reason!.slice(1)}. Only a Great Old One can capture past a Monster.` : blocked ? 'Battle needs 1 Combat die here.' + (here.some(o => o.cmd.type === 'capture') ? ' You can Capture instead.' : '') : ctx;
  const row = [...here.map((o) => medallion(o, o.reason ? 0 : n++, f)), here.length && anywhere.length ? '<i class="rule"></i>' : '', ...anywhere.map((o) => medallion(o, n++, f))].join('');
  if (tutor && !tutor.open) off.length = 0; // a lesson shows only what can be done
  const offRow = ui.showOff && off.length ? `<i class="rule"></i>${off.map((o) => medallion(o, 0, f)).join('')}` : '';
  return `<p class="ctx">${hint}</p>${err}<div class="meds ${here.length + anywhere.length > 7 ? 'many' : ''}">${row}${offRow}${off.length ? `<button class="offT ${ui.showOff ? 'on' : ''}" ${on(() => { ui.showOff = !ui.showOff; try { localStorage.setItem('cw-off', ui.showOff ? 'show' : 'hide'); } catch { /* ignore */ } render(); })} aria-pressed="${ui.showOff}" aria-label="${ui.showOff ? 'Hide' : 'Show'} the ${off.length} Actions you cannot take now" title="${ui.showOff ? 'Hide' : 'Show'} the Actions you cannot take now"><svg viewBox="0 0 32 32" aria-hidden="true"><path d="M3 16Q9.5 7 16 7t13 9q-6.5 9-13 9T3 16z"/><circle cx="16" cy="16" r="4.6"/>${ui.showOff ? '' : '<path d="M6 27 26 5"/>'}</svg></button>` : ''}</div>`;
}
/** Power for the planned march: Units beside Ithaqua ride the Arctic Wind for free, an Ice Age costs 1 more. */
function marchCost(f: FactionId) {
  const S = s!, wind = S.f[f].spellbooks.includes('ArcticWind') ? ui.moves.find((m) => S.units[m.unit].type === 'Ithaqua') : undefined;
  const paid = ui.moves.filter((m) => m === wind || !wind || m.to !== wind.to || S.units[m.unit].loc !== S.units[wind.unit].loc).length;
  return paid + (ui.moves.length ? iceTax(S, f, ui.moves.map((m) => m.to)) : 0);
}
/** "2 Cultists, 1 Starspawn": who is selected right now. */
const chosen = (ids: Iterable<string>) => { const n = new Map<string, number>(); for (const id of ids) { const k = UNIT_DEFS[s!.units[id].type].name; n.set(k, (n.get(k) ?? 0) + 1); } return [...n].map(([k, v]) => `${v} ${v > 1 && k !== 'Fungi from Yuggoth' ? `${k}s` : k}`).join(', '); };
const picksChip = () => (ui.picked.size ? `<span class="chip">Selected: ${esc(chosen(ui.picked))}</span> ` : '');
function marchBar(f: FactionId, err: string) {
  const S = s!, power = S.f[f].power, flight = hasAbility(S, f, 'CC'), pending = marchCost(f) + [...ui.picked].filter((id) => !ui.moves.some((m) => m.unit === id)).length;
  const from = ui.sel ? AREAS[ui.sel].name : 'your armies';
  const abandoned = S.gates.filter((g) => ui.moves.some((m) => m.unit === g.controller)).map((g) => `<p class="err">The Gate in ${AREAS[g.area].name} will be uncontrolled.</p>`).join('');
  const harmless = [...new Set(ui.moves.map((m) => m.to))].filter((to) => S.seats.some((e) => e !== f && unitsAt(to, e).length)
    && !unitsAt(to, f).length && ui.moves.filter((m) => m.to === to).every((m) => UNIT_DEFS[S.units[m.unit].type].kind === 'cultist')).map((to) => `<p class="warn">Only Cultists arrive in ${AREAS[to].name}: Combat 0, so they cannot start a Battle.</p>`).join('');
  const ok = !ui.picked.size && ui.moves.length && legal(f, { type: 'move', moves: ui.moves });
  if (!ui.moves.length && ui.sel) { // nothing planned yet: the Area's other Actions (Battle, Capture...) stay within reach
    let n = 1;
    const others = buildOrders(f).here.filter((o) => o.cmd.type !== 'move');
    return `<p class="ctx">${picksChip()}${from} · click a glowing Area to march there (${flight ? 'Flight: up to 2 Areas' : 'adjacent'}, 1 Power per unit)${others.length ? ', or take another Action here' : ''}</p>${err}${pending > power ? '<p class="err">Not enough Power. Deselect a Unit to reduce the cost.</p>' : ''}
      <div class="meds"><span class="march"><span class="sel">${[...ui.picked].map((id) => `<img src="${art(S.units[id])}" alt="">`).join('')}</span></span>${others.length ? '<i class="rule"></i>' : ''}${others.map((o) => medallion(o, n++, f)).join('')}
      <button class="med" ${on(() => { ui.err = ''; ui.moving = false; ui.picked.clear(); render(); })}><span class="sock">${glyph('undo')}</span><span class="hk">Esc</span><span class="lb">Cancel</span></button></div>`;
  }
  return `<p class="ctx">${picksChip()}${ui.sel ? from : 'March'} · ${flight ? "Flight up to 2 Areas" : "1 adjacent Area"} · 1 Power per unit · ${ui.picked.size ? 'click a glowing Area to send them' : ui.moves.length ? 'pick more Units, or confirm' : 'click your Units (in the folio or on the board)'}</p>${err}${pending > power ? '<p class="err">Not enough Power. Deselect a Unit to reduce the cost.</p>' : ''}${abandoned}${harmless}
    <div class="march"><span class="sel">${[...ui.picked].map((id) => `<img src="${art(S.units[id])}" alt="">`).join('') || (ui.moves.length ? `${ui.moves.map((m) => `<img src="${art(S.units[m.unit])}" alt="">`).join('')}<span class="muted">${pl(ui.moves.length, 'Unit')} marching</span>` : '<span class="muted">No Units picked</span>')}</span>
    ${ok ? `<button class="med gold" data-hk="1" ${on(() => send(f, { type: 'move', moves: ui.moves }))}><span class="sock">${glyph('move')}</span><span class="hk">↵</span><span class="lb">Confirm march (${marchCost(f)} Power)</span></button>` : ''}
    <button class="med" ${on(() => { ui.err = ''; ui.moving = false; ui.moves = []; ui.picked.clear(); render(); })}><span class="sock">${glyph('undo')}</span><span class="hk">Esc</span><span class="lb">Cancel</span></button></div>`;
}
function pickRow(us: Unit[]) {
  return `<div class="ports pickRow">${us.map((u) => `<button class="port ${ui.picked.has(u.id) ? 'picked' : ''}" style="--c:${C(u.faction)}" ${on(() => { ui.err = ''; ui.picked.has(u.id) ? ui.picked.delete(u.id) : ui.picked.add(u.id); render(); })} ${tipOf(unitTip(u))}><img src="${art(u)}" alt="" decoding="sync"><span class="to">${isArea(u.loc) ? AREAS[u.loc].name : u.loc === 'slumber' ? 'Slumbering' : ''}</span></button>`).join('')}</div>`;
}
function choice(label: string, fn: () => void, icon = '', cls = '', tip = '') {
  return `<button class="med ${cls}" ${on(fn)} ${tipOf(tip)}><span class="sock">${icon || glyph('book')}</span><span class="lb">${label}</span></button>`;
}
/** Units nobody can tell apart are one choice: same kind, and not holding the Gate. */
const alike = (us: Unit[]) => { const m = new Map<string, Unit[]>(); for (const u of us) { const k = s!.gates.some((g) => g.controller === u.id) ? u.id : u.type; m.set(k, [...m.get(k) ?? [], u]); } return [...m.values()]; };
const captives = (p: Prompt & { kind: 'chooseCaptive' }) => unitsAt(p.area, p.faction).filter((u) => (p.reason === 'avatar' ? UNIT_DEFS[u.type].kind !== 'goo' : p.reason === 'captureMonster' ? UNIT_DEFS[u.type].kind === 'monster' : p.reason === 'capture' ? UNIT_DEFS[u.type].kind === 'cultist' : u.type === 'Acolyte'));
function decisionOrders(p: Prompt, f: FactionId, err: string) {
  const S = s!;
  switch (p.kind) {
    case 'chooseCaptive': {
      const us = alike(captives(p)).map((q) => q[0]), many = (u: Unit) => alike(captives(p)).find((q) => q[0] === u)!.length;
      if (us.length === 1) { const only = us[0].id; queueMicrotask(() => send(f, { type: 'chooseCaptive', unit: only })); }
      return `<p class="ctx">${decisionText(p)}</p>${err}<div class="ports pickRow apart">${us.map((u) => `<button class="port" ${on(() => send(f, { type: 'chooseCaptive', unit: u.id }))} ${tipOf(unitTip(u))}><img src="${art(u)}" alt="" decoding="sync"><span class="to">${esc(name(u))}${many(u) > 1 ? ` ×${many(u)}` : ''}</span></button>`).join('')}</div>`;
    }
    case 'ghrothPlace': {
      const owners = S.seats.filter((x) => Object.values(S.units).some((u) => u.faction === x && u.type === 'Acolyte' && u.loc === 'pool'));
      return `<p class="ctx">${decisionText(p)}</p>${err}<div class="meds">${ui.sel ? owners.map((x) => choice(`${FACTIONS[x].name} Acolyte into ${AREAS[ui.sel!].name}`, () => send(f, { type: 'ghrothPlace', owner: x, area: ui.sel! }), `<img class="pc" src="./units/${x}-Acolyte.webp" alt="">`)).join('') : ''}</div>`;
    }
    case 'bloodSacrifice': return `<p class="ctx">${decisionText(p)}</p>${err}<div class="ports pickRow">${mapUnits(f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist').map((u) => `<button class="port" ${on(() => send(f, { type: 'bloodSacrifice', unit: u.id }))} ${tipOf(unitTip(u))}><img src="${art(u)}" alt="" decoding="sync"><span class="to">${AREAS[u.loc as AreaId].name}</span></button>`).join('')}</div><div class="meds">${choice('Decline', () => send(f, { type: 'bloodSacrifice', unit: null }), glyph('undo'))}</div>`;
    case 'loseAcolytes': return `<p class="ctx">${decisionText(p)} (${ui.picked.size}/${p.count})</p>${err}` + pickRow(Object.values(S.units).filter((u) => u.faction === f && UNIT_DEFS[u.type].kind === 'cultist' && (isArea(u.loc) || u.loc === 'slumber')));
    case 'setup': return `<p class="ctx">${ui.sel && p.areas.includes(ui.sel) ? `Start in ${AREAS[ui.sel].name}?` : decisionText(p)}</p>${err}<div class="meds">${ui.sel && p.areas.includes(ui.sel) ? choice(`Begin in ${AREAS[ui.sel].name}`, () => send(f, { type: 'setup', area: ui.sel! }), medal('gate'), 'gold') : ''}</div>`;
    case 'deathBelow': case 'serpentReturn': { const open = promptAreas(p), a = ui.sel && open.includes(ui.sel) ? ui.sel : null, t: UnitType = p.kind === 'deathBelow' ? p.unit : 'SerpentMan';
      return `<p class="ctx">${p.kind === 'deathBelow' ? 'Death From Below: click an Area holding one of your Units' : decisionText(p)}</p>${err}<div class="meds">${a ? choice(`Place ${UNIT_DEFS[t].name} in ${AREAS[a].name}`, () => send(f, { type: 'placeFree', area: a }), `<img class="pc" src="./units/${t}.webp" alt="">`, 'gold') : ''}${p.kind === 'deathBelow' ? choice('Decline', () => send(f, { type: 'skip' }), glyph('undo')) : ''}</div>`; }
    case 'curseRetreat': return `<p class="ctx">${decisionText(p)} ${runner(p) ? 'Click a glowing Area.' : p.units.every((id) => ui.retreat[id]) ? 'Everyone has somewhere to go.' : 'Click a Unit, then a glowing Area.'}</p>${err}<div class="ports pickRow">${p.units.map((id) => { const u = S.units[id]; return `<button class="port runs ${runner(p) === id ? 'picked now' : ui.retreat[id] ? 'sent' : 'open'}" style="--c:${C(u.faction)}" ${on(() => pickRunner(id))}><img src="${art(u)}" alt="" decoding="sync"><span class="to">${ui.retreat[id] ? AREAS[ui.retreat[id]].name : '?'}</span></button>`; }).join('')}</div>`;
    default: return '';
  }
}

// ---------------------------------------------------------------- the Seal (End Turn), Pass, Undo (bottom-right)

/** A choice with a single answer plays itself, so Undo must go back past it. */
const forced = (p: Prompt | undefined) => p?.kind === 'chooseCaptive' && alike(captives(p)).length === 1;
function undo() { if (room) { if (canUndo) void syncRoom('undo'); return; } if (canBack()) { do s = history.pop()!; while (history.length && (isBot(activePrompt(s)?.faction) || forced(activePrompt(s)))); botAt = 0; ui.sel = null; resetUi(); save(); scene.rites = false; clearStage(); render(); scene.rites = true; } }
/** What Undo does right now, or nothing when there is nothing to take back. */
const canBack = () => (tutor && !tutor.open ? false : room ? canUndo > 0 : history.length > 0 && !(s?.battle && history.at(-1)!.lastRoll?.sequence !== s.lastRoll?.sequence)); // inside a Battle the dice stay on the table
const backBtn = (cls = '') => (canBack() ? `<button class="undoPl ${cls}" ${on(undo)} title="${room ? 'Take back your last decision. Dice and drawn Elder Signs stay.' : 'Undo (Ctrl+Z)'}">${medal('undo')}<span>Undo</span></button>` : '');
function sealButton(label: string, sub: string, fn: (() => void) | null, color: string) {
  return `<button class="sealBtn ${fn ? 'lit' : ''}" style="--c:${color}" ${fn ? on(fn) : 'disabled'} id="sealBtn"><span class="in">${label}<small>${sub}</small></span></button>`;
}
function powerReadout(power: number, cost: number, f: string) {
  const left = power - cost;
  const marks = Array.from({ length: Math.min(power, 16) }, (_, i) =>
    `<i class="${i < left ? '' : 'spent'}"></i>`).join('');
  const preview = left < 0 ? `<em>Short ${-left}</em>` : cost ? `<em>→ ${left}</em>` : '';
  return `<b data-num="${power}" data-key="fpw-${f}">${power}</b>${preview}<span>Power</span>
    ${power > 0 && power <= 16 ? `<div aria-hidden="true">${marks}</div>` : ''}`;
}

// Preview a printed cost without rebuilding controls or changing game state.
function previewSpend(target: EventTarget | null) {
  const meter = document.querySelector<HTMLElement>('.powerReadout');
  if (!meter || ui.moving) return;
  const cost = target instanceof Element ? target.closest<HTMLElement>('[data-spend]')?.dataset.spend : null;
  if (meter.dataset.cost === (cost || '0')) return;
  meter.dataset.cost = cost || '0';
  meter.innerHTML = powerReadout(Number(meter.dataset.power), Number(cost || 0), meter.dataset.f!);
}
for (const event of ['pointerover', 'focusin']) hud.addEventListener(event, e => previewSpend(e.target));
for (const event of ['pointerout', 'focusout']) hud.addEventListener(event, e => previewSpend((e as FocusEvent).relatedTarget));

/** Who acts once this turn is over. */
function nextName(f: FactionId) {
  const S = s!, ord = playOrder(), i = ord.indexOf(f), next = ord.slice(1).map((_, k) => ord[(i + k + 1) % ord.length]).find((x) => S.f[x].power > 0 && !S.f[x].hibernating);
  return next ? `then ${FACTIONS[next].name}` : S.f[f].power > 0 ? 'then you again' : 'ends the Phase';
}
/** Gates standing empty that this player could take right now, for nothing. */
function openGates(f: FactionId): { area: AreaId; cmd: Command }[] {
  const p = activePrompt(s!); if (p?.kind !== 'action' || p.faction !== f) return [];
  return s!.gates.filter((g) => !g.controller).flatMap((g) => { const u = unitsAt(g.area, f).find((x) => legal(f, { type: 'controlGate', area: g.area, unit: x.id })); return u ? [{ area: g.area, cmd: { type: 'controlGate', area: g.area, unit: u.id } as Command }] : []; });
}
function takeGate(f: FactionId, area: AreaId) { const g = openGates(f).find((x) => x.area === area); ui.gateAsk = null; if (g) { play('select'); send(f, g.cmd); } else render(); }
/** Players forget a free Gate, so ending a turn beside one asks first. */
function finishTurn(f: FactionId, cmd: Command) { if (!tutor && openGates(f).length) { ui.gateAsk = cmd; play('error', .5); return render(); } send(f, cmd); }
function sealZone(p: Prompt | undefined): string {
  if (!p || p.kind === 'gameOver') return '';
  const S = s!, f = ('faction' in p ? p.faction : null) as FactionId | null;
  if (!f) return '';
  const st = S.f[f];
  const back = canBack(), undoBtn = tutor && !tutor.open ? '' : `<button class="undoPl" title="${room ? 'Take back your last decision. Dice and drawn Elder Signs stay.' : 'Undo (Ctrl+Z)'}" ${back ? on(undo) : 'disabled'}>${medal('undo')}<span>Undo</span></button>`;
  let main = '', side = '';
  if (p.kind === 'nexus') main = sealButton('<b>Fight</b>', 'Space', () => send(f, { type: 'skip' }), C(f));
  else if (p.kind === 'curseRetreat') main = sealButton('<b>Confirm</b>', 'Space', p.units.every((id) => ui.retreat[id]) ? () => send(f, { type: 'retreat', dest: { ...ui.retreat } }) : null, C(f));
  else if (p.kind === 'action') {
    main = !ui.moving && legal(f, { type: 'endTurn' })
      ? ending_(f) ? sealButton('<b>Turn<br>ends</b>', 'Undo to stay', () => finishTurn(f, { type: 'endTurn' }), C(f)).replace('sealBtn lit', 'sealBtn lit soon') : sealButton('<b>End<br>Turn</b>', nextName(f), () => finishTurn(f, { type: 'endTurn' }), C(f))
      : sealButton('<b>End<br>Turn</b>', 'take an Action first', null, C(f));
    side = (f === 'GC' && S.f.GC.spellbooks.includes('Devolve') && mapUnits('GC').some((u) => u.type === 'Acolyte') && Object.values(S.units).some((u) => u.faction === 'GC' && u.type === 'DeepOne' && u.loc === 'pool') ? B(medal('Devolve') + 'Devolve now', () => chooseAction('GC', { type: 'devolve', units: [] }, 'Devolve', 0), 'plaque sm') : '')
      + (st.elderSigns.length ? `<button class="plaque sm" ${on(() => privateSigns(f))} ${tipOf(!room && humans().length > 1 ? '<h4>Elder Signs</h4><p>Hold <b>E</b> for a quick look at yours. Click to reveal them to everyone.</p>' : `<h4>Your Elder Signs</h4>${signsHtml(f)}<p class="mini">Hold <b>E</b> to look from anywhere. Click to reveal them to everyone.</p>`)}>${glyph('sign')}Elder Signs (${st.elderSigns.length})</button>` : '')
      + anytime(room ? [f] : humans(), f)
      + oaths(room ? [f] : humans())
      + ((S.opts?.duel && !stranded(S, f)) || S.turnState.mainDone || st.hibernating ? '' : `<button class="plaque pass" ${hold(() => finishTurn(f, { type: 'pass' }), 800)} title="Hold to pass: your remaining Power drops to zero">Hold to pass<small>lose ${st.power} Power</small></button>`);
  } else if (p.kind === 'loseAcolytes') {
    const n = ui.picked.size;
    main = sealButton('<b>Confirm</b>', `${n}/${p.count}`, n === p.count ? () => send(f, { type: 'loseAcolytes', units: [...ui.picked] }) : null, C(f));
  }
  const free = tutor || !f ? [] : openGates(f);
  return `${free.length ? `<button class="claim" ${on(() => takeGate(f, free[0].area))} title="One of your Cultists stands beside an empty Gate. Taking it is free and does not use your Action.">${medal('gate')}<span><b>Take the Gate</b>${AREAS[free[0].area].name}${free.length > 1 ? ` and ${free.length - 1} more` : ''} · free</span></button>` : ''}<div class="side">${tutor ? (tutor.course === 'priests' ? oaths(humans()) : '') : side}${undoBtn}</div>${main}`;
}

// ---------------------------------------------------------------- overlay: decree cards, battle plates, results

function decree(f: FactionId | null, title: string, body: string, inner: string, wide = false) {
  return `<div class="decreeVeil"></div><div class="decree ${wide ? 'wide' : ''}" style="--c:${f ? C(f) : '#f0d590'};--p:${f ? P(f) : '#b89a5e'}">${f ? `<img class="who" src="./units/${patron[f]}.webp" alt=""><div class="dhd">${seal(f)}<span>${FACTIONS[f].name}</span></div>` : ''}<h2>${title}</h2>${body ? `<p class="db">${body}</p>` : ''}${inner}${backBtn('low')}${ui.err ? `<p class="err">${esc(ui.err)}</p>` : ''}</div>`;
}
/** The Spellbooks still on offer. aside: others are playing on, so the card can be tucked away. */
function bookChoice(f: FactionId, req: string, aside: boolean, hand: boolean) {
  const S = s!;
  if (aside && ui.bookAside) return `<button class="plaque bookBack" ${on(() => { ui.bookAside = false; play('book', .5); render(); })}>${medal('archive')}<span><b>Choose your Spellbook</b>before your next turn</span></button>`;
  return decree(null, 'A Spellbook is earned', `${esc(FACTIONS[f].reqs.find((r) => r.id === req)!.text)}${aside ? '<br><b>The others play on.</b> Choose any time before your next turn.' : ''}`,
    `<div class="books">${FACTIONS[f].spellbooks.filter((b) => !S.f[f].spellbooks.includes(b)).map((b) => `<button class="bookCard" ${on(() => pickBook(f, b))}><img src="./hud/${b}.png" alt=""><span><h3>${BOOK_TEXT[b].slice(0, BOOK_TEXT[b].indexOf(' ('))}</h3><p>${fmt(BOOK_TEXT[b])}</p></span></button>`).join('')}</div>${aside ? B('Look at the map', () => { ui.bookAside = true; play('click', .5); render(); }, 'plaque') : ''}${hand ? B('End my turn and choose while the others play', () => send(f, { type: 'endTurn' }), 'plaque') : ''}`, true);
}
function overlay(p: Prompt | undefined): string {
  if (!p) return '';
  const S = s!, mine = room && me ? S.picks?.find((x) => x.faction === me) : undefined;
  if (mine && !S.battle) return bookChoice(me!, mine.req, true, false);
  if (room && waitingOn(p) && !S.battle) return '';
  if (ui.gateAsk && p.kind === 'action' && !waitingOn(p)) {
    const f = p.faction, free = openGates(f), cmd = ui.gateAsk;
    if (free.length) return decree(f, free.length > 1 ? 'Empty Gates are waiting' : 'An empty Gate is waiting', `Your Cultist stands beside it. Taking a Gate is <b>free</b>, does not use your Action, and gives you 2 Power and 1 Doom every turn.`,
      `<div class="choices">${free.map((g) => B(`Take the Gate in ${AREAS[g.area].name}`, () => takeGate(f, g.area), 'wax')).join('')}${B(cmd.type === 'pass' ? 'Leave it and pass' : 'Leave it and end the turn', () => { ui.gateAsk = null; send(f, cmd); }, 'plaque')}</div>`);
  }
  if (p.kind === 'gameOver') return ending ? '' : results();
  if (S.battle) return warOverlay(p);
  const f = p.faction as FactionId;
  switch (p.kind) {
    case 'chooseSpellbook': return bookChoice(f, p.req, false, !!room && legal(f, { type: 'endTurn' }));
    case 'direction': return decree(f, 'You are First Player', 'Choose the direction of play for this turn.', `<div class="dchoices ways">${([1, -1] as const).map((dir) => `<button class="wax" ${on(() => send(f, { type: 'direction', dir }))}><b>${dir === 1 ? '↻ Clockwise' : '↺ Counter-clockwise'}</b><span>${playOrder(dir).map((x) => `<i style="--c:${C(x)}">${seal(x)}</i>${x === f ? 'You' : FACTIONS[x].name}`).join('<em>›</em>')}</span></button>`).join('')}</div>`);
    case 'firstPlayerTie': return decree(f, 'Tie for First Player', 'You held the token: choose who goes first.', `<div class="dchoices">${p.tied.map((x) => B(FACTIONS[x].name, () => send(f, { type: 'chooseFirst', faction: x }), 'wax')).join('')}</div>`);
    case 'ritual': {
      const cost = ritualCostFor(S, f), printed = S.ritual.instantDeath ? 10 : S.ritual.track[S.ritual.pos];
      const gates = gateCount(S, f), dragon = unspent(S, f, 'DragonDescending');
      const goos = Object.values(S.units).filter((u) => u.faction === f && UNIT_DEFS[u.type].kind === 'goo' && (isArea(u.loc) || u.loc === 'submerged')).length;
      const death = printed === 10 && !S.ritual.instantDeath;
      return decree(f, 'Ritual of Annihilation', `Pay ${cost} of your ${S.f[f].power} Power: gain ${gates} Doom (1 per controlled Gate) and ${pl(goos, 'Elder Sign')} (1 for each of your own Great Old Ones in play${goos ? '' : ', and you have none'}). ${S.ritual.instantDeath ? `<br><br><b>The marker is on the skull: the game ends after this Doom Phase.</b> ${S.seats.length > 2 ? 'Everyone who has not had their turn yet' : 'You'} may still perform one last Ritual, for ${cost} Power.` : `The next Ritual will cost ${S.ritual.track[S.ritual.pos + 1] ?? 'Instant Death'}.`}${death ? '<br><br><b>This Ritual moves the marker onto the skull: the game ends after this Doom Phase.</b> Players after you may still perform one last Ritual for 10.' : ''}`,
        `<div class="dchoices">${S.f[f].power >= cost ? `<button class="wax red" ${hold(() => send(f, { type: 'ritual', perform: true }), 700)}>Hold to perform the Ritual</button>${dragon ? `<button class="wax red" ${hold(() => send(f, { type: 'ritual', perform: true, descend: true }), 700)} ${tipOf(riteHtml('Dragon Descending', null, BOOK_TEXT.DragonDescending))}>Hold: with Dragon Descending (${gates * 2} Doom)</button>` : ''}` : '<span class="err">Not enough Power</span>'}${oaths([f])}${B('Not this turn', () => send(f, { type: 'ritual', perform: false }), 'wax ghost')}</div>`);
    }
    case 'oath': return decree(f, 'Unspeakable Oath', `${fmt(OATH_TEXT)}<br><br>${p.when === 'gather' ? 'Gather Power: swear now, before the Minimum Power Rule is checked?' : 'The Action phase is about to end. Swear now to keep acting?'}`,
      `<div class="dchoices">${B('Sacrifice for 2 Power', () => send(f, { type: 'oath' }), 'wax red')}${B('Keep the High Priest', () => send(f, { type: 'oath', use: false }), 'wax ghost')}</div>`);
    case 'ascend': return decree(f, 'Dragon Ascending', `${fmt(BOOK_TEXT.DragonAscending)}<br><br>You have ${S.f[f].power} Power. This is the last moment before the First Player is decided.`,
      `<div class="dchoices">${dragonTargets().filter((e) => S.f[e].power > S.f[f].power).map((e) => B(`Match ${FACTIONS[e].name} · ${S.f[e].power} Power`, () => send(f, { type: 'dragonAscending', faction: e }), 'wax')).join('')}${B('Not now', () => send(f, { type: 'skip' }), 'wax ghost')}</div>`);
    case 'curseSplit': {
      const c = S.curse!, area = AREAS[c.area].name;
      return decree(f, 'Dread Curse of Azathoth', `${curseDice(c.dice)}Share out <b>${pl(c.kills, 'Kill')}</b> and <b>${pl(c.pains, 'Pain')}</b> among your enemies in ${area}.`,
        p.victims.map((x) => `<div class="drow"><span style="color:${P(x)}">${seal(x)}${FACTIONS[x].name} · ${pl(unitsAt(c.area, x).length, 'Unit')}</span><label>${medal('kill')}<input id="k-${x}" type="number" min="0" max="${c.kills}" value="0"></label><label>${medal('pain')}<input id="p-${x}" type="number" min="0" max="${c.pains}" value="0"></label></div>`).join('') +
        `<div class="dchoices">${B('Share out', () => { const split: Partial<Record<FactionId, { kills: number; pains: number }>> = {}; for (const x of p.victims) split[x] = { kills: Number(val('k-' + x)) || 0, pains: Number(val('p-' + x)) || 0 }; send(f, { type: 'curseSplit', split }); }, 'wax')}</div>`);
    }
    case 'curseSuffer': {
      const c = S.curse!, us = unitsAt(c.area, f), cnt = (k: string) => us.filter((u) => ui.assign[u.id] === k).length;
      const tally = () => ({ kNeed: p.kills, pNeed: p.pains, k: cnt('kill'), p: cnt('pain'), cap: () => 1 as 1 | 2, n: (u: Unit, k: string) => Number(ui.assign[u.id] === k) }); placeSure(us, tally); const l = tally(), kind = lossKind(l);
      const ok = cnt('kill') === p.kills && cnt('pain') === p.pains;
      return decree(f, 'Dread Curse of Azathoth', `${curseDice(c.dice)}Your Units in ${AREAS[c.area].name} suffer <b>${pl(p.kills, 'Kill')}</b> and <b>${pl(p.pains, 'Pain')}</b>. Opener of the Way chooses where the Pained flee.<br><b>${ok ? 'Is this right? Click a marked Unit to change it.' : kind === 'kill' ? `Click ${pl(l.kNeed - l.k, 'Unit')} to die.` : `Click ${pl(l.pNeed - l.p, 'Unit')} that must run.`}</b>`,
        `<div class="wus mid curse">${us.map((u) => { const k = ui.assign[u.id] ?? ''; return `<div class="wu pickLoss aim-${kind} ${k === 'kill' ? 'killed' : k === 'pain' ? 'pained' : ok ? 'spared' : 'can'}"><button class="wart" ${on(() => markLoss(u, l))} ${tipOf(unitTip(u))}><img src="${art(u)}" alt="" decoding="sync"></button><span class="wn">${UNIT_DEFS[u.type].name.replace(' Cultist', '')}</span><span class="fate ${k === 'kill' ? 'die' : k === 'pain' ? 'run' : ''}">${k === 'kill' ? 'Dies' : k === 'pain' ? 'Must run' : ok ? 'Stays' : '&nbsp;'}</span></div>`; }).join('')}</div>
        <div class="dchoices"><button class="wax" ${ok ? on(() => send(f, { type: 'suffer', kills: us.filter((u) => ui.assign[u.id] === 'kill').map((u) => u.id), pains: us.filter((u) => ui.assign[u.id] === 'pain').map((u) => u.id) })) : 'disabled'}>Confirm · ${cnt('kill')}/${p.kills} Kills, ${cnt('pain')}/${p.pains} Pains</button></div>`, true);
    }
    case 'pledge': return decree(f, 'The Thousand Forms', `${fmt(BOOK_TEXT.ThousandForms)}<br><br>Crawling Chaos rolled <b>${p.roll}</b>. ${Object.keys(S.pledges?.offers ?? {}).length ? `Offered so far: ${Object.entries(S.pledges!.offers).map(([x, n]) => `${FACTIONS[x as FactionId].name} ${n}`).join(', ')}. Still needed: <b>${p.roll - Object.values(S.pledges!.offers).reduce((a: number, b) => a + (b ?? 0), 0)}</b>.` : ''} How much Power do you give? If you cannot agree within the minute, Crawling Chaos gains ${p.roll} Power.<br><b class="clock" data-clock>1:00</b>`,
      `<div class="dchoices"><input id="amt" type="number" min="0" max="${Math.min(S.f[f].power, p.roll)}" value="0">${B('Pledge', () => send(f, { type: 'pledge', amount: Number(val('amt')) }), 'wax')}</div>`);
    case 'ghrothPledge': return decree(f, 'Ghroth', `${fmt(BOOK_TEXT.Ghroth)}<br><br>The enemies of the Black Goat must eliminate ${pl(p.need, 'Cultist')} between them. How many will you give?`,
      `<div class="dchoices"><input id="amt" type="number" min="0" value="0">${B('Offer', () => send(f, { type: 'ghrothPledge', amount: Number(val('amt')) }), 'wax')}</div>`);
    case 'ghrothAssign': return decree(f, 'Ghroth', `Not enough was offered. Choose who loses the remaining ${p.need}.`,
      S.seats.filter((x) => x !== f).map((x) => `<div class="drow"><span style="color:${P(x)}">${FACTIONS[x].name}</span><input id="g-${x}" type="number" min="0" value="0"></div>`).join('') +
      `<div class="dchoices">${B('Assign', () => { const counts: Partial<Record<FactionId, number>> = {}; for (const x of S.seats) if (x !== f) counts[x] = Number(val('g-' + x)) || 0; send(f, { type: 'ghrothAssign', counts }); }, 'wax')}</div>`);
    default: return '';
  }
}
const curseDice = (dice: number[]) => `<span class="pool settled curseDice">${dice.map((d, i) => die(d, i)).join('')}</span>`;
function pickBook(f: FactionId, b: SpellbookId) {
  // the chosen card flies into the faction's Spellbook pips, then the choice is sent
  const card = (document.activeElement as HTMLElement | null)?.closest('.bookCard') as HTMLElement | null;
  const pip = document.querySelector<HTMLElement>(`.cart[data-f="${f}"] .pips`);
  if (card && pip && !reduced.matches) {
    const a = card.getBoundingClientRect(), t = pip.getBoundingClientRect(), c = card.cloneNode(true) as HTMLElement;
    c.className = 'bookCard flying'; Object.assign(c.style, { left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px` });
    document.body.append(c);
    requestAnimationFrame(() => Object.assign(c.style, { transform: `translate(${t.left - a.left + t.width / 2 - a.width / 2}px, ${t.top - a.top - a.height / 2}px) scale(.08)`, opacity: '0.2' }));
    setTimeout(() => c.remove(), 520);
  }
  send(f, { type: 'chooseSpellbook', spellbook: b });
}
function results() {
  const S = s!, w = S.winners ?? [], win = w[0];
  const rows = S.seats.slice().sort((a, b) => S.f[b].doom - S.f[a].doom).map((f) => {
    const st = S.f[f], goos = FACTIONS[f].units.filter((t) => UNIT_DEFS[t].kind === 'goo' && st.awakened[t]).map((t) => UNIT_DEFS[t].name).join(', ') || '—';
    return `<tr style="--c:${C(f)}"><td>${seal(f)}<b>${FACTIONS[f].name}</b>${room ? `<small class="who">${whoIs(f)}</small>` : ''}</td><td class="n">${st.doom}</td><td class="n">${st.revealed}</td><td>${Array.from({ length: 6 }, (_, i) => `<i class="pip ${i < st.spellbooks.length ? 'got' : ''}"></i>`).join('')}</td><td class="n">${gateCount(S, f)}</td><td>${goos}</td></tr>`;
  }).join('');
  return `<div class="resultsVeil"></div><div class="results" style="--c:${win ? C(win) : '#e8dcc0'}">
    ${win ? `<img class="victor" src="./units/${patron[win]}.webp" alt="">` : ''}
    <div class="rbody"><h1>${w.length ? `${w.map((x) => FACTIONS[x].name).join(' & ')} rules the Earth` : 'Humanity survives'}</h1><p class="sub">${w.length ? 'The stars are right.' : 'No faction gathered all six Spellbooks. Everyone loses.'}</p>
    <table><tr><th>Faction</th><th>Doom</th><th>From Elder Signs</th><th>Spellbooks</th><th>Gates</th><th>Great Old Ones awakened</th></tr>${rows}</table>
    ${room ? `<div class="after"><button class="plaque" ${on(leaveRoom)}>Leave the table</button><button class="sealBtn lit" style="--c:#f0d590" ${on(() => void syncRoom('again'))}><span class="in"><b>Again</b><small>same table</small></span></button></div>`
      : tutor ? '' : `<button class="sealBtn lit" style="--c:#f0d590" ${on(() => toMenu(true))}><span class="in"><b>Return</b><small>to the title</small></span></button>`}</div></div>`;
}

// ---------------------------------------------------------------- battle staging

function retreatDests(side: 'A' | 'D'): AreaId[] {
  const b = s!.battle!; const enemy = side === 'A' ? b.defender : b.attacker;
  return (M(s!).adj[b.area] ?? []).filter((a) => !unitsAt(a, enemy).length);
}
const inBattle = (f: FactionId) => { const b = s!.battle!; return unitsAt(b.area, f).filter((u) => !b.exempt.includes(u.id)); };
const painedNow = (side: 'A' | 'D') => (s!.battle!.pained[side] ?? []).filter((id) => s!.units[id].loc === s!.battle!.area);
function autoAssign(owner: FactionId, kills: number, pains: number): Record<string, string> {
  const regen = s!.f[owner].spellbooks.includes('Regenerate');
  const lossRank = (u: Unit) => (UNIT_DEFS[u.type].kind === 'goo' ? 99 : UNIT_DEFS[u.type].cost) + (s!.gates.some((g) => g.controller === u.id) ? 0.5 : 0);
  const us = inBattle(owner).sort((x, y) => lossRank(x) - lossRank(y));
  const out: Record<string, string[]> = {};
  const cap = (u: Unit) => (u.type === 'Starspawn' && regen ? 2 : 1);
  const kc = (u: Unit) => (out[u.id] ?? []).filter((x) => x === 'kill').length;
  for (let pass = 1; pass <= 2; pass++) for (const u of us) if (kills > 0 && cap(u) >= pass && kc(u) === pass - 1) { (out[u.id] ??= []).push('kill'); kills--; }
  for (const u of us) {
    const r = out[u.id] ?? [];
    if (kc(u) >= cap(u)) continue;
    while (pains > 0 && r.length < cap(u)) { r.push('pain'); pains--; }
    if (r.length) out[u.id] = r;
  }
  return Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.join(',')]));
}
// The war table: both armies face each other, the dice sit under each side, and one bar at the bottom always says who decides what.
type War = { S: GameState; area: AreaId; A: FactionId; D: FactionId; exempt: string[] };
type Roll = NonNullable<GameState['lastRoll']>;
const WAR_STEPS = ['Pre-Battle', 'Roll', 'Losses', 'Retreat'];
const warStep = (p: Prompt | null) => !p ? 1 : ['preBattle', 'chooseVictims', 'demand', 'howl'].includes(p.kind) ? 0 : p.kind === 'channel' ? 1 : ['retreat', 'retreatOrder', 'surrounded'].includes(p.kind) ? 3 : 2;
const toggle = (id: string, max = 99) => { ui.err = ''; if (ui.picked.has(id)) ui.picked.delete(id); else { if (ui.picked.size >= max) ui.picked.delete([...ui.picked][0]); ui.picked.add(id); } play('click', 0.6); render(); };
const isGoo = (u: Unit) => UNIT_DEFS[u.type].kind === 'goo';

/** What this side still has to suffer: results needed and results placed so far. */
function lossCount(side: 'A' | 'D') {
  const b = s!.battle!, owner = side === 'A' ? b.attacker : b.defender, foe = side === 'A' ? b.defender : b.attacker, r = b.results[side]!;
  const us = inBattle(owner), regen = s!.f[owner].spellbooks.includes('Regenerate');
  const cap = (u: Unit) => (u.type === 'Starspawn' && regen ? 2 : 1);
  const n = (u: Unit, k: string) => (ui.assign[u.id] ?? '').split(',').filter((x) => x === k).length;
  const spared = (u: Unit) => u.type === 'Nyarlathotep' && s!.f[owner].spellbooks.includes('Emissary') && !inBattle(foe).some(isGoo);
  const kNeed = Math.min(r.kills, us.reduce((a, u) => a + cap(u), 0));
  const left = us.filter((u) => spared(u) || n(u, 'kill') < cap(u)).reduce((a, u) => a + cap(u) - n(u, 'kill'), 0);
  const sum = (k: string) => us.reduce((a, u) => a + n(u, k), 0);
  return { kNeed, pNeed: Math.min(r.pains, left), k: sum('kill'), p: sum('pain'), cap, n };
}
/** Put a Kill or a Pain on a unit; press again to take it off. */
/** Give a Unit the result that is still missing, or clear it if it has its share. */
function markLoss(u: Unit, l: { kNeed: number; pNeed: number; k: number; p: number; cap: (u: Unit) => number; n: (u: Unit, k: string) => number }) {
  const have = l.n(u, 'kill') + l.n(u, 'pain'), kind = lossKind(l);
  if (have >= l.cap(u) || (have && l.n(u, kind) === 0)) { ui.assign[u.id] = ''; for (const id of ui.sure) ui.assign[id] = ''; ui.sure.clear(); ui.loss = ''; ui.err = ''; play('click', 0.5); return render(); }
  if ((kind === 'kill' ? l.k : l.p) >= (kind === 'kill' ? l.kNeed : l.pNeed)) { ui.err = `Every ${kind === 'kill' ? 'Kill' : 'Pain'} is placed. Click a marked Unit to clear it first.`; play('error', .6); return render(); }
  ui.assign[u.id] = [...(ui.assign[u.id] ?? '').split(',').filter(Boolean), kind].sort().join(','); ui.err = ''; ui.loss = ''; play(kind === 'kill' ? 'stab' : 'click', kind === 'kill' ? .35 : .6); render();
}
const lossKind = (l: { kNeed: number; k: number; pNeed: number }): 'kill' | 'pain' => ui.loss || (l.k < l.kNeed || !l.pNeed ? 'kill' : 'pain');
/** Results with only one place left to go are placed by themselves: everybody dies, or everybody left has to run. */
function placeSure(us: Unit[], count: () => ReturnType<typeof lossCount>) {
  let l = count(); const free = (u: Unit) => l.cap(u) - l.n(u, 'kill') - l.n(u, 'pain'), add = (u: Unit, kind: string) => { ui.assign[u.id] = [...(ui.assign[u.id] ?? '').split(',').filter(Boolean), kind].sort().join(','); ui.sure.add(u.id); };
  if (!l.k && !l.p && l.kNeed && l.kNeed >= us.reduce((a, u) => a + l.cap(u), 0)) for (const u of us) while (free(u) > 0) { add(u, 'kill'); l = count(); }
  if (l.k < l.kNeed || l.p) return; const open = us.filter((u) => free(u) > 0), room_ = open.reduce((a, u) => a + free(u), 0);
  if (room_ && l.pNeed >= room_) for (const u of open) while (free(u) > 0) { add(u, 'pain'); l = count(); }
}
/** "2 Acolytes and a Ghoul" */
function nameAll(us: Unit[]) {
  const n = new Map<string, number>(); for (const u of us) { const x = UNIT_DEFS[u.type].name.replace(' Cultist', ''); n.set(x, (n.get(x) ?? 0) + 1); }
  const parts = [...n].map(([x, k]) => (k > 1 ? pl(k, x) : x)); return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0] ?? '';
}
function warSide(p: Prompt | null, w: War, k: 'A' | 'D', roll: Roll | null, live: boolean) {
  const S = w.S, f = k === 'A' ? w.A : w.D, foe = k === 'A' ? w.D : w.A, b = S.battle;
  const units = unitsIn(S, w.area, f).filter((u) => !w.exempt.includes(u.id));
  const act = p && 'faction' in p ? p.faction as FactionId : null;
  const assigning = live && p?.kind === 'assign' && p.side === k ? lossCount(k) : null;
  const fleeing = p?.kind === 'retreat' && p.side === k ? painedNow(k) : [];
  const cards = units.map((u) => {
    let click = '', cls = '', tag = '', foot = '';
    if (assigning) {
      const nk = assigning.n(u, 'kill'), np = assigning.n(u, 'pain'), cap = assigning.cap(u);
      const doomed = nk >= cap, full = assigning.k === assigning.kNeed && assigning.p === assigning.pNeed;
      cls = `pickLoss ${doomed ? 'killed' : nk || np ? 'pained' : full ? 'spared' : 'can'} aim-${lossKind(assigning)}`; click = on(() => markLoss(u, assigning));
      foot = `<span class="fate ${doomed ? 'die' : nk || np ? 'run' : ''}">${doomed ? 'Dies' : nk || np ? cap > 1 && nk + np < cap ? 'Hurt' : 'Must run' : full ? 'Stays' : '&nbsp;'}</span>`;
    } else if (live && p) {
      const mine = f === act;
      let can = false, max = 99;
      if (p.kind === 'preBattle' && ui.arm) {
        if (ui.arm === 'abduct') can = mine && u.type === 'Nightgaunt';
        if (ui.arm === 'absorb') can = mine && !isGoo(u) && u.id !== units.find((x) => x.type === 'Shoggoth')?.id;
        if (ui.arm === 'invisibility') { can = !isGoo(u); max = inBattle(act!).filter((x) => x.type === 'FlyingPolyp').length; }
      } else if (p.kind === 'chooseVictims') { can = mine && !isGoo(u); max = p.count; }
      else if (p.kind === 'howl') { can = mine; max = 1; }
      else if (p.kind === 'berserk') { can = mine && !isGoo(u); max = p.count; }
      else if (p.kind === 'extraPain') { can = p.side === k && !(b!.pained[k] ?? []).includes(u.id) && !b!.necroGhouls.includes(u.id); max = p.count; }
      else if (p.kind === 'surrounded') { can = p.side === k && (b!.pained[k] ?? []).includes(u.id); max = 1; }
      else if (fleeing.includes(u.id)) can = true;
      const choosing = ui.arm || ['chooseVictims', 'extraPain', 'surrounded', 'retreat', 'howl', 'berserk'].includes(p.kind);
      if (can) { click = on(() => toggle(u.id, max)); cls = ui.picked.has(u.id) ? 'picked' : 'can'; } else if (choosing) cls = 'dim';
    }
    if (live && fleeing.includes(u.id)) { const now = runner({ units: fleeing }) === u.id, to = ui.retreat[u.id]; click = on(() => pickRunner(u.id)); tag = `<span class="fate ${now ? 'pick' : to ? 'gone' : 'run'}">${now ? 'Where to?' : to ? AREAS[to].name : 'Must run'}</span>`; cls = `runs ${now ? 'now' : to ? 'sent' : 'open'}`; }
    return `<div class="wu ${cls}"><button class="wart" ${click} ${cur ? tipOf(unitTip(u)) : ''}><img src="${art(u)}" alt="" decoding="sync">${S.gates.some((g) => g.controller === u.id) ? '<i class="onGate" title="Controls the Gate here"></i>' : ''}</button><span class="wn">${UNIT_DEFS[u.type].name.replace(' Cultist', '')}</span>${foot}${tag}</div>`;
  }).join('');
  const dice = roll ? (k === 'A' ? roll.attack : roll.defense) : null;
  const base = 0, rows = units.length <= 7 ? 1 : units.length <= 14 ? 2 : 3, per = Math.ceil(units.length / rows), wide = Math.min(134, Math.floor((612 - (per - 1) * 6) / Math.max(1, per))), size = `--w:${wide}px;--h:${Math.min(rows === 1 ? 150 : rows === 2 ? 92 : 62, Math.round(wide * 1.12))}px;--per:${per}`; // cards grow to fill their half
  const count = dice ? dice.length : combatOf(S, f, w.area, foe, w.exempt, b?.absorb);
  const hits = (r: string) => dice!.filter((d) => result(d) === r).length;
  const score = dice
    ? `<div class="pool ${p ? 'settled' : ''}">${dice.map((d, i) => die(d, i, base)).join('') || '<span class="muted">No Combat dice</span>'}</div><p class="score ${p ? '' : 'late'}" style="--d:${base + Math.min(11, dice.length) * 38 + 850}ms">deals ${medal('kill')}<b>${hits('kill')}</b> ${hits('kill') === 1 ? 'Kill' : 'Kills'} ${medal('pain')}<b>${hits('pain')}</b> ${hits('pain') === 1 ? 'Pain' : 'Pains'}</p>`
    : `<p class="score">rolls <b>${count}</b> ${count === 1 ? 'die' : 'dice'}, about ${(count / 6).toFixed(1)} Kills and ${(count / 3).toFixed(1)} Pains</p>`;
  return `<section class="ws ${k === 'A' ? 'att' : 'def'} ${act === f ? 'mine' : ''}" style="--c:${C(f)};--p:${P(f)}">
    <header>${seal(f)}<div><small>${k === 'A' ? 'Attacker' : 'Defender'}</small><b>${FACTIONS[f].name}</b></div></header>${score}
    <div class="wus" style="${size}">${cards || '<span class="muted">No Units left</span>'}</div></section>`;
}

/** The bar at the foot of the war table: who decides, what, and the buttons to do it. */
function warBar(p: Prompt, w: War): string {
  const S = s!, b = S.battle!, f = p.faction as FactionId, enemy = f === b.attacker ? b.defender : b.attacker;
  const go = (label: string, cmd: Command | null) => { const ok = cmd && legal(f, cmd); return `<button id="sealBtn" class="wax ${ok ? 'lit' : ''}" ${ok ? on(() => send(f, cmd!)) : 'disabled'}>${label}</button>`; };
  const bar = (title: string, text: string, buttons: string, extra = '') => `<footer style="--c:${C(f)};--p:${P(f)}">${seal(f)}<div class="say"><b>${title}</b><p>${text}</p>${extra}</div><div class="acts">${ui.err ? `<p class="err">${esc(ui.err)}</p>` : ''}${backBtn('inBar')}${buttons}</div></footer>`;
  const ids = [...ui.picked], fName = FACTIONS[f].name;
  switch (p.kind) {
    case 'preBattle': {
      const o = preOptions(S, f), text = { devour: FACTION_TEXT.GC.goos[0].abilities[0], absorb: BOOK_TEXT.Absorb, abduct: BOOK_TEXT.Abduct, invisibility: BOOK_TEXT.Invisibility, seekAndDestroy: BOOK_TEXT.SeekAndDestroy, howl: BOOK_TEXT.Howl } as Record<string, string>;
      const icon = { devour: 'claw', absorb: 'Absorb', abduct: 'Abduct', invisibility: 'Invisibility', seekAndDestroy: 'SeekAndDestroy', howl: 'Howl' } as Record<string, string>;
      const nameOf = (k: string) => text[k].slice(0, text[k].indexOf(' ('));
      if (ui.arm) {
        const k = ui.arm, back = B('Back', () => { ui.arm = ''; ui.picked.clear(); ui.err = ''; render(); }, 'wax ghost');
        const cmd: Command = k === 'abduct' ? { type: 'abduct', nightgaunts: ids } : k === 'invisibility' ? { type: 'invisibility', targets: ids } : k === 'seekAndDestroy' ? { type: 'seekAndDestroy', horrors: ids }
          : { type: 'absorb', shoggoth: inBattle(f).find((u) => u.type === 'Shoggoth')?.id ?? '', eat: ids };
        const horrors = k === 'seekAndDestroy' ? `<div class="wus tiny">${mapUnits(f).filter((u) => u.type === 'HuntingHorror' && u.loc !== b.area).map((u) => `<div class="wu ${ui.picked.has(u.id) ? 'picked' : 'can'}"><button class="wart" ${on(() => toggle(u.id))}><img src="${art(u)}" alt="" decoding="sync"></button><span class="wn">${AREAS[u.loc as AreaId].name}</span></div>`).join('')}</div>` : '';
        return bar(`${nameOf(k)}: pick the glowing Units`, fmt(text[k]), back + go(ids.length ? `${nameOf(k)} (${ids.length})` : 'Pick a Unit', ids.length ? cmd : null), horrors);
      }
      const arm = (k: string) => {
        if (k === 'devour' || k === 'howl') return send(f, { type: k });
        ui.arm = k as typeof ui.arm; ui.picked.clear();
        if (k === 'seekAndDestroy') for (const u of mapUnits(f)) if (u.type === 'HuntingHorror' && u.loc !== b.area) ui.picked.add(u.id);
        const gaunts = inBattle(f).filter((u) => u.type === 'Nightgaunt');
        if (k === 'abduct' && gaunts.length === 1) ui.picked.add(gaunts[0].id);
        play('select', 0.6); render();
      };
      const more = f === b.attacker && preOptions(S, enemy).length > 0;
      return bar(`${fName}: use an ability, or ${more ? 'finish' : 'roll'}`, 'Pre-Battle abilities happen before any dice are rolled.',
        o.map((k) => `<button class="ability" ${on(() => arm(k))} ${tipOf(riteHtml(nameOf(k), null, text[k]))}>${medal(icon[k])}<b>${nameOf(k)}</b></button>`).join('') + go(more ? `Done, ${FACTIONS[enemy].name} next` : 'On to the dice', { type: 'preDone' }));
    }
    case 'chooseVictims': {
      const need = Math.min(p.count, inBattle(f).filter((u) => !isGoo(u)).length);
      return bar(`${fName}: choose who is ${p.reason === 'devour' ? 'Devoured' : 'Abducted'}`, `Pick ${need} of your own Monsters or Cultists to eliminate.`, go(`Eliminate ${ids.length}/${need}`, { type: 'chooseVictims', units: ids }));
    }
    case 'assign': {
      const owner = p.side === 'A' ? b.attacker : b.defender, l = lossCount(p.side);
      const results: Record<string, ('kill' | 'pain')[]> = {};
      for (const [k, v] of Object.entries(ui.assign)) if (v) results[k] = v.split(',') as ('kill' | 'pain')[];
      const us = inBattle(owner), done = l.k === l.kNeed && l.p === l.pNeed, now = lossKind(l), of = (k: string) => us.filter((u) => (k === 'kill' ? l.n(u, 'kill') >= l.cap(u) : l.n(u, 'kill') < l.cap(u) && l.n(u, 'kill') + l.n(u, 'pain') > 0));
      const step = (kind: 'kill' | 'pain', n: number, need: number) => need ? `<button class="lossStep ${kind} ${done || now !== kind ? '' : 'now'} ${n === need ? 'ok' : ''}" ${on(() => { ui.loss = kind; ui.err = ''; play('click', .5); render(); })}>${medal(kind)}<span><b>${n} of ${need}</b>${kind === 'kill' ? 'must die' : 'must run'}</span></button>` : '';
      const dead = of('kill'), hurt = of('pain'), gate = [...dead, ...hurt].some((u) => S.gates.some((g) => g.controller === u.id)), left = now === 'kill' ? l.kNeed - l.k : l.pNeed - l.p, whose = owner === f ? '' : ` of ${FACTIONS[owner].name} (Vengeance)`;
      return bar(done ? `Is this right?` : now === 'kill' ? `Click ${left === 1 ? 'the Unit that dies' : `${left} Units to die`}${whose}` : `Click ${left === 1 ? 'the Unit that must run' : `${left} Units that must run`}${whose}`,
        done ? [dead.length ? `<b class="fDie">Dies:</b> ${nameAll(dead)}.` : '', hurt.length ? `<b class="fRun">Must run:</b> ${nameAll(hurt)}.` : '', dead.length || hurt.length ? '' : 'Nobody is hurt.', gate ? `<b class="fDie">Your Gate loses its keeper.</b>` : ''].filter(Boolean).join(' ') + (dead.length || hurt.length ? ' <span class="muted">Click a marked Unit to change it.</span>' : '')
          : now === 'kill' ? 'A Kill removes a Unit from the map. Click it again to change your mind.' : 'A Pain leaves it alive, but it has to leave this Area. Click it again to change your mind.',
        step('kill', l.k, l.kNeed) + step('pain', l.p, l.pNeed) + (done ? '' : B('Choose for me', () => { const r = b.results[p.side]!; ui.sure.clear(); ui.loss = ''; ui.assign = autoAssign(owner, r.kills, r.pains); play('click', .6); render(); }, 'wax ghost')) + go('Confirm losses', done ? { type: 'assign', results } : null));
    }
    case 'necrophagy': {
      const ghouls = mapUnits(f).filter((u) => u.type === 'Ghoul' && (u.loc !== b.area || ![b.attacker, b.defender].includes(f) || b.exempt.includes(u.id)));
      return bar(`${fName}: send Ghouls?`, fmt(BOOK_TEXT.Necrophagy), go(ids.length ? `Send ${pl(ids.length, 'Ghoul')}` : 'No Ghouls', { type: 'necrophagy', ghouls: ids }),
        `<div class="wus tiny">${ghouls.map((u) => `<div class="wu ${ui.picked.has(u.id) ? 'picked' : 'can'}"><button class="wart" ${on(() => toggle(u.id))}><img src="${art(u)}" alt="" decoding="sync"></button><span class="wn">${AREAS[u.loc as AreaId].name}</span></div>`).join('')}</div>`);
    }
    case 'extraPain': return bar(`${fName}: Necrophagy, more must flee`, `Pick ${pl(p.count, 'more Unit')} to retreat.`, go(`Confirm ${ids.length}/${p.count}`, { type: 'extraPain', units: ids }));
    case 'harbinger': return bar(`${fName}: the Harbinger`, fmt(FACTION_TEXT.CC.goos[0].abilities[0]), B(`${glyph('power')} Take ${p.power} Power`, () => send(f, { type: 'harbinger', choice: 'power' }), 'wax') + B(`${glyph('sign')} Take 2 Elder Signs`, () => send(f, { type: 'harbinger', choice: 'elder' }), 'wax'));
    case 'retreatOrder': return bar(`${fName}: who retreats first?`, fmt(BOOK_TEXT.Madness), B(FACTIONS[b.attacker].name, () => send(f, { type: 'retreatOrder', first: 'A' }), 'wax') + B(FACTIONS[b.defender].name, () => send(f, { type: 'retreatOrder', first: 'D' }), 'wax'));
    case 'retreat': {
      const owner = p.side === 'A' ? b.attacker : b.defender, foe = p.side === 'A' ? b.defender : b.attacker, all = painedNow(p.side), free = retreatDests(p.side), run = { units: all, to: free }, now = runner(run), placed = all.filter((id) => ui.retreat[id]).length;
      const who = now ? UNIT_DEFS[S.units[now].type].name.replace(' Cultist', '') : '', done = placed === all.length && !now, by = [...new Set(all.map((id) => ui.retreat[id]))].filter(Boolean);
      const step = done ? by.map((d) => `<b class="fRun">${AREAS[d].name}:</b> ${nameAll(all.filter((id) => ui.retreat[id] === d).map((id) => S.units[id]))}.`).join(' ') + ' <span class="muted">Click a Unit to send it somewhere else.</span>'
        : now ? 'Click a glowing Area on the map, or one below.' : `${placed ? `${placed} of ${all.length} have somewhere to go. ` : ''}You send them off one by one.`;
      const spot = (d: AreaId) => {
        const ok = free.includes(d), here = all.filter((id) => ui.retreat[id] === d), g = S.gates.find((x) => x.area === d), mates = unitsAt(d, owner).length;
        const note = ok ? [now && ui.retreat[now] !== d ? 'send it here' : '', mates ? `${mates} of ${owner === f ? 'yours' : 'theirs'} here` : '', g ? (g.controller ? `${S.units[g.controller].faction === owner ? 'own' : FACTIONS[S.units[g.controller].faction].name} Gate` : 'empty Gate') : ''].filter(Boolean).join(' · ') || (here.length ? `${here.length} running here` : 'nobody here') : `${FACTIONS[foe].name} is here`;
        return `<button class="${ok ? now ? 'ask' : '' : 'no'} ${here.length ? 'on' : ''}" data-over="${ok ? d : ''}" ${ok ? on(() => fleeTo(run, d)) : 'disabled'}><b>${AREAS[d].name}</b><small>${note}</small><span>${here.map((id) => `<img src="${art(S.units[id])}" alt="">`).join('')}</span></button>`;
      };
      return bar(done ? 'Is this right?' : (now ? `Where does the ${who} run?` : 'Click a Unit that must run') + (owner === f ? '' : ` (${FACTIONS[owner].name}, by your Madness)`), step,
        `<span class="need ${placed === all.length ? 'ok' : 'bad'}">${medal('pain')}<b>${placed}/${all.length}</b> placed</span>${go('Confirm retreat', done ? { type: 'retreat', dest: { ...ui.retreat } } : null)}`,
        `<div class="dests runTo">${[...M(S).adj[b.area]].sort((x, y) => Number(free.includes(y)) - Number(free.includes(x))).map(spot).join('')}</div>`);
    }
    case 'demand': return bar(`${fName}: Tsathoggua demands a sacrifice`, fmt(BOOK_TEXT.DemandSacrifice), B(`${glyph('sign')} Sleeper gains an Elder Sign`, () => send(f, { type: 'demand', choice: 'elder' }), 'wax') + B(`${medal('pain')} Our Kills count as Pains`, () => send(f, { type: 'demand', choice: 'mercy' }), 'wax'));
    case 'howl': return bar(`${fName}: the Wendigos howl`, ids.length ? 'Now choose where this Unit flees, here or on the map.' : 'Pick one of your Units to flee before the Battle, then an adjacent Area.', go('Flee', ids.length && ui.retreat.howl ? { type: 'howl', unit: ids[0], to: ui.retreat.howl } : null),
      `<div class="dests">${M(S).adj[b.area].map((d) => `<button class="${ui.retreat.howl === d ? 'on' : ''}" ${on(() => { ui.retreat.howl = d; play('click', 0.6); render(); })}>${AREAS[d].name}</button>`).join('')}</div>`);
    case 'channel': return bar(`${fName}: channel Power?`, `${fmt(BOOK_TEXT.ChannelPower)} You have ${S.f[f].power} Power.`, B(`${medal('ChannelPower')} Pay 1 Power, reroll ${pl(p.misses, 'miss').replace(/misss$/, 'misses')}`, () => send(f, { type: 'channel', use: true }), 'wax') + go('Keep the dice', { type: 'channel', use: false }));
    case 'eternal': return bar(`${fName}: Rhan Tegoth is ${p.result === 'kill' ? 'Killed' : 'Pained'}`, `${fmt(FACTION_TEXT.WW.goos[0].abilities[0])} You have ${S.f[f].power} Power.`, B(`${glyph('power')} Pay 1 Power, ignore it`, () => send(f, { type: 'eternal', pay: true }), 'wax') + B('Accept it', () => send(f, { type: 'eternal', pay: false }), 'wax ghost'));
    case 'berserk': return bar(`${fName}: Berserkergang`, `Gnoph-Keh fell in rage: eliminate ${pl(p.count, 'Monster')} or Cultist${p.count > 1 ? 's' : ''} of yours, from anywhere on the map.`, go(`Eliminate ${ids.length}/${p.count}`, { type: 'berserk', units: ids }),
      `<div class="wus tiny">${mapUnits(f).filter((u) => !isGoo(u) && u.loc !== b.area).map((u) => `<div class="wu ${ui.picked.has(u.id) ? 'picked' : 'can'}"><button class="wart" ${on(() => toggle(u.id, p.count))}><img src="${art(u)}" alt="" decoding="sync"></button><span class="wn">${AREAS[u.loc as AreaId].name}</span></div>`).join('')}</div>`);
    case 'promote': {
      const into: Partial<Record<UnitType, string>> = { Acolyte: 'Mutant', Mutant: 'Abomination', Abomination: 'Spawn of Yog-Sothoth', SpawnOfYog: pl(Object.values(S.units).filter((u) => u.type === 'Mutant' && u.loc === 'pool').length, 'Mutant') };
      const muts = Object.values(S.units).filter((u) => u.type === 'Mutant' && u.loc === 'pool').length, list = promotable(S), clash = list.some((u) => u.type === 'SpawnOfYog') && list.some((u) => u.type === 'Acolyte');
      return bar(`${fName}: promote your survivors`, `<b>${pl(muts, 'Mutant')} left in your Pool.</b>${clash ? ' A Spawn of Yog-Sothoth turns into all of them at once. An Acolyte uses up one, so promote the Spawn first if you want them all.' : ' Click a Unit to promote it, or press Done.'}`, go('Done', { type: 'promote', unit: null }),
        `<div class="wus tiny promo">${promotable(S).map((u) => `<div class="wu can"><button class="wart" ${on(() => send(f, { type: 'promote', unit: u.id }))} ${tipOf(unitTip(u))}><img src="${art(u)}" alt="" decoding="sync"></button><span class="wn">to ${into[u.type]}</span></div>`).join('')}</div>`);
    }
    case 'cannibalism': return bar(`${fName}: Cannibalism`, fmt(BOOK_TEXT.Cannibalism), (['Wendigo', 'Acolyte'] as const).filter((t) => legal(f, { type: 'cannibalism', unit: t })).map((t) => B(`<img class="pcw" src="./units/${face(f, t)}.webp" alt="">${UNIT_DEFS[t].name}`, () => send(f, { type: 'cannibalism', unit: t }), 'wax')).join('') + B('Neither', () => send(f, { type: 'cannibalism', unit: null }), 'wax ghost'));
    case 'surrounded': return bar(`${fName}: surrounded`, 'There is nowhere to retreat. Pick one Pained Unit to lose; the rest hold their ground.', go('Lose this Unit', ids.length ? { type: 'surrendered', unit: ids[0] } : null));
    default: return '';
  }
}

function warTable(p: Prompt | null, w: War, roll: Roll | null, waiting: FactionId | null = null) {
  const step = warStep(p), live = !!p && !waiting;
  const bar = !p ? `<footer class="quiet"><p>1 to 3 Miss · 4 or 5 Pain · 6 Kill</p></footer>`
    : waiting ? `<footer style="--c:${C(waiting)};--p:${P(waiting)}">${seal(waiting)}<div class="say"><b>Waiting for ${FACTIONS[waiting].name}</b><p>${WAR_STEPS[step]}</p></div>${backBtn('inBar')}</footer>` : warBar(p, w);
  return `<div class="war"><div class="warTop"><h2>Battle for ${AREAS[w.area].name}</h2><ol>${WAR_STEPS.map((x, i) => `<li class="${i === step ? 'now' : i < step ? 'done' : ''}">${x}</li>`).join('')}</ol></div>
    <div class="warRow">${warSide(p, w, 'A', roll, live)}<div class="vs">${medal('battle')}</div>${warSide(p, w, 'D', roll, live)}</div>${bar}</div>`;
}
function warOverlay(p: Prompt) {
  const S = s!, b = S.battle!, waiting = waitingOn(p);
  if (!waiting && p.kind === 'assign') placeSure(inBattle(p.side === 'A' ? b.attacker : b.defender), () => lossCount(p.side));
  const roll = b.rolls.A || b.rolls.D ? S.lastRoll ?? null : null;
  return warTable(p, { S, area: b.area, A: b.attacker, D: b.defender, exempt: b.exempt }, roll, waiting);
}

// ---------------------------------------------------------------- hand-off ceremony and other transitions

const cer = document.createElement('div'); cer.id = 'ceremony'; document.body.append(cer);
let cerTimer = 0, cerAt = 0, cerQueue = 0;
/** Wait for any title card to clear first, so two announcements never overlap. */
function queueCeremony(f: FactionId) {
  clearTimeout(cerQueue);
  const wait = cineLeft();
  if (!wait) return ceremony(f);
  cerQueue = window.setTimeout(() => { if (cineLeft() > 0) return queueCeremony(f); if (s && !s.battle && s.current === f && ui.handed === f) ceremony(f); }, Math.min(wait, 250));
}
/** Turn change: a strip of the god's portrait cuts across the table with the order of play. The board stays visible and playable. */
function ceremony(f: FactionId) {
  const S = s!, st = S.f[f], wait = ui.handoff === 'click';
  cer.style.setProperty('--c', C(f)); cer.style.setProperty('--p', P(f));
  cer.innerHTML = `<div class="veil"></div><div class="cut"><div class="strip"></div><div class="glow"></div>
      <div class="idol"><img src="./units/${patron[f]}.webp" alt=""${f === 'CC' ? ' style="top:-190px"' : ''}></div>
      <div class="words"><h1>${FACTIONS[f].name}</h1><p>Turn ${S.turn}<span>${glyph('power')}<b>${st.power}</b> Power</span></p></div>
      <div class="wheel">${playOrder().map((x) => `<span class="${x === f ? 'on' : ''} ${S.f[x].power > 0 ? '' : 'spent'}" style="--c:${C(x)}">${seal(x)}</span>`).join('')}</div>
      <i class="edge top"></i><i class="edge low"></i></div>
    ${wait ? '<p class="hint">Click to take command</p>' : ''}`;
  cer.className = 'show' + (wait ? ' wait' : ''); document.body.classList.toggle('handoff', wait); cerAt = performance.now();
  play('turn', 0.5); sting(f); duck(-6, 2200);
  clearTimeout(cerTimer);
  if (!wait) cerTimer = window.setTimeout(endCeremony, 1450);
}
function endCeremony() {
  if (!cer.classList.contains('show')) return;
  cer.classList.add('out'); document.body.classList.remove('handoff');
  setTimeout(() => { cer.className = ''; cer.innerHTML = ''; }, 380);
}
cer.addEventListener('click', () => { if (performance.now() - cerAt > 350) endCeremony(); });
function afterChange(prev: GameState | null, cur: GameState) {
  if (!prev && cur.phase === 'over' && cur.winners?.length) { endWorld(cur, true); render(); } // back at a finished table: it is still in ruins
  const p = activePrompt(cur);
  // battle camera in and out, with an outro plate
  if (cur.battle && ui.staged !== cur.battle.area) { ui.staged = cur.battle.area; scene.stage(cur.battle.area); }
  if (!cur.battle && ui.staged) {
    const area = ui.staged; ui.staged = null; scene.unstage();
    const b = prev?.battle;
    if (b) {
      const r = (k: 'A' | 'D') => b.results[k] ? `suffered ${pl(b.results[k]!.kills, 'Kill')}, ${pl(b.results[k]!.pains, 'Pain')}` : 'unharmed';
      titleCard(AREAS[area].name, (['A', 'D'] as const).map((k) => { const x = k === 'A' ? b.attacker : b.defender; return `<b style="color:${C(x)}">${FACTIONS[x].name}</b> ${r(k)}`; }).join('<br>'), '#e0614f', '', { over: 'The Battle is over', icon: 'battle' });
    }
  }
  // hand-off: when the faction taking Actions changes
  // with a single human at the table, only when a new turn starts
  if (!room && p?.kind === 'action' && !isBot(p.faction)) {
    const fresh = humans().length === 1 ? ui.turnShown !== cur.turn : p.faction !== ui.handed;
    ui.handed = p.faction; ui.turnShown = cur.turn;
    if (fresh && !cur.battle) queueCeremony(p.faction);
  }
  if (p?.kind !== 'action' && cur.phase !== 'action' && !isBot(p?.faction)) ui.handed = null;
  if (prev && prev.phase !== 'action' && cur.phase === 'action' && p?.kind === 'action' && waitingOn(p)) titleCard('Action Phase', PHASES[3][2], '#f0d590', '', { over: `Turn ${cur.turn}`, icon: 'battle' });
  // Spellbook pip ignites
  if (prev) for (const f of cur.seats) if (cur.f[f].spellbooks.length > prev.f[f].spellbooks.length) {
    setTimeout(() => { const el = document.querySelector<HTMLElement>(`.cart[data-f="${f}"] .pips i:nth-child(${cur.f[f].spellbooks.length})`); el?.classList.add('ignite'); burst(el); }, 500);
  }
}

// ---------------------------------------------------------------- keyboard

document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog.reveal')) return;
  if (e.key === 'F1' || (e.key === '?' && !(e.target instanceof HTMLInputElement))) { e.preventDefault(); openCodex(); return; }
  if (document.querySelector('dialog[open]') || e.target instanceof HTMLInputElement) return;
  if (cer.classList.contains('show') && (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); endCeremony(); return; }
  if (!s) { if (e.key === 'Escape' && menu.page === 'room') return leaveRoom(); if (menuKey(e, render)) e.preventDefault(); return; }
  if (room && (e.key === 't' || e.key === 'T') && !e.ctrlKey && !e.metaKey) { e.preventDefault(); toggleTable(); return; }
  const p = activePrompt(s);
  if (e.key === 'Escape' && aidEl.classList.contains('show')) { toggleAid(false); return; }
  if (e.key === 'Escape') {
    if (ui.prefs) ui.prefs = false; else if (ui.menu) ui.menu = false;
    else if (ui.aim) ui.aim = null;
    else if (ui.moving) { if (ui.picked.size) { ui.picked.clear(); ui.moving = !!ui.moves.length; } else if (ui.moves.length) ui.moves.pop(); else ui.moving = false; }
    else if (ui.chron) ui.chron = false;
    else if (ui.sel) ui.sel = null;
    else ui.menu = true;
    ui.err = ''; render(); return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
  if (ui.menu) return;
  const clickSel = (sel: string) => { const el = document.querySelector<HTMLElement>(sel); if (el && !(el as HTMLButtonElement).disabled) { el.click(); return true; } return false; };
  if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (ui.moving && e.key === 'Enter') { clickSel('#z-orders .march .med.gold'); return; } clickSel('#sealBtn.lit'); return; }
  if (/^[1-9]$/.test(e.key)) { clickSel(`#z-orders .med[data-hk="${e.key}"]`); return; }
  const k = e.key.toLowerCase();
  if (k === 'm') clickSel('#z-orders .med[data-key="move"]');
  else if (k === 'b') clickSel('#z-orders .med[data-key="battle"]');
  else if (k === 'l') { ui.chron = !ui.chron; render(); }
  else if (k === 'p') toggleAid();
  else if (k === 'h') scene.home_();
  else if (k === 'r') toggleReqs();
  else if (k === 'c') { const all = Object.keys(MOODS) as Mood[]; setMood(all[(all.indexOf(ui.mood) + 1) % all.length]); }
  else if (e.key === 'Tab' && p?.kind === 'action' && !ui.moving) {
    e.preventDefault();
    const occ = M(s).areas.filter((x) => unitsAt(x, p.faction).length);
    if (!occ.length) return;
    const i = ui.sel ? occ.indexOf(ui.sel) : -1, next = occ[((i + (e.shiftKey ? -1 : 1)) % occ.length + occ.length) % occ.length];
    clickArea(next); if (!ui.side) scene.flyTo(next, 0.85, ui.reqs ? 2.4 : 0);
  }
});

// ---------------------------------------------------------------- actions that need a confirmation sheet

function chooseAction(f: FactionId, cmd: Command, title: string, cost: number | string | null) {
  const S = s!;
  if (cmd.type === 'grantDoom' || (cmd.type === 'bargain' && cmd.which === 'give3')) {
    const doom = cmd.type === 'grantDoom', rivals = S.seats.filter((e) => e !== f && apply(S, f, { ...cmd, faction: e } as Command).ok);
    sheet(FACTIONS[f].name, `<section><h2>${title}</h2><p>${doom ? 'Choose who gains 3 Doom.' : 'Choose who gains 3 Power, paid by you.'} In return you earn a Spellbook. This is your Action for the Round.</p><div class="rivals">${rivals.map((e) => `<button class="wax" data-rival="${e}" style="--c:${C(e)}">${seal(e)}<span>${FACTIONS[e].name}<small>${doom ? `${S.f[e].doom} Doom → ${S.f[e].doom + 3}` : `${S.f[e].power} Power → ${S.f[e].power + 3}`}</small></span></button>`).join('')}</div></section>`, C(f));
    const d = document.querySelector<HTMLDialogElement>('dialog[open]')!;
    d.querySelectorAll<HTMLElement>('[data-rival]').forEach((b) => { b.onclick = () => { d.close(); send(f, { ...cmd, faction: b.dataset.rival as FactionId } as Command); }; });
    return;
  }
  if (cmd.type === 'desecrate' && gains(S).length > 1) {
    sheet(FACTIONS[f].name, `<section><h2>${title}</h2><p>Whatever the die says, one Unit joins the King there for free. Which one?</p><div class="rivals">${gains(S).map((t) => `<button class="wax" data-gain="${t}"><img src="./units/${face(f, t)}.webp" alt=""><span>${UNIT_DEFS[t].name}<small>${Object.values(S.units).filter((u) => u.faction === f && u.type === t && u.loc === 'pool').length} in your Pool</small></span></button>`).join('')}</div></section>`, C(f));
    const d = document.querySelector<HTMLDialogElement>('dialog[open]')!;
    d.querySelectorAll<HTMLElement>('[data-gain]').forEach((b) => { b.onclick = () => { d.close(); send(f, { type: 'desecrate', gain: b.dataset.gain as UnitType }); }; });
    return;
  }
  if (cmd.type === 'move') { ui.moving = true; ui.err = ''; return render(); }
  const cults = mapUnits(f).filter((u) => cmd.type === 'devolve' ? u.type === 'Acolyte' : UNIT_DEFS[u.type].kind === 'cultist').map((u) => u.id);
  let ids: string[] = [], instruction = '', make: (a: string[]) => Command;
  switch (cmd.type) {
    case 'awaken':
      if (cmd.unit !== 'ShubNiggurath') return send(f, cmd);
      ids = cults; instruction = 'Choose exactly two Cultists to eliminate.'; make = (a) => ({ ...cmd, sacrifice: a }); break;
    case 'sacrificeTwo':
      ids = cults; instruction = 'Choose exactly two Cultists to eliminate.'; make = (a) => ({ ...cmd, units: a }); break;
    case 'submerge':
      ids = cmd.units; instruction = 'Cthulhu dives. Choose any companions, or leave them all behind.'; make = (a) => ({ ...cmd, units: a }); break;
    case 'shriek':
      ids = cmd.byakhee; instruction = 'Choose one or more Byakhee to fly to ' + AREAS[cmd.to].name + '.'; make = (a) => ({ ...cmd, byakhee: a }); break;
    case 'screamingDead':
      ids = cmd.undead; instruction = 'The King marches to ' + AREAS[cmd.to].name + '. Choose any Undead to follow.'; make = (a) => ({ ...cmd, undead: a }); break;
    case 'devolve':
      ids = cults; instruction = 'Choose Cultists to replace with Deep Ones. Check your Pool before confirming.'; make = (a) => ({ ...cmd, units: a }); break;
    case 'hibernate': {
      const n = Math.min(S.f[f].power, Object.values(S.units).filter((u) => u.faction !== f && UNIT_DEFS[u.type].kind === 'goo' && (isArea(u.loc) || u.loc === 'submerged')).length);
      instruction = `You gain ${n} Power now, take no more Actions this Phase, and carry ${S.f[f].power + n} Power into the next Gather Power.`; make = () => cmd; break;
    }
    case 'takeSpellbook':
      instruction = `Take it now for ${pl(Math.min(3, S.seats.filter((x) => x !== f && S.f[x].spellbooks.length === 6).length), 'Elder Sign')}. It is worth more once enemy factions have all six Spellbooks.`; make = () => cmd; break;
    case 'cursedSlumber':
      instruction = `The Gate in ${AREAS[cmd.area].name} and its Cultist move to your Faction Card. They keep earning Power and Doom, and nobody can touch them.`; make = () => cmd; break;
    case 'oath':
      instruction = `Your High Priest leaves ${isArea(priestOf(S, f)!.loc) ? AREAS[priestOf(S, f)!.loc as AreaId].name : priestOf(S, f)!.loc === 'submerged' ? 'Cthulhu\'s side' : 'the slumbering Gate'} and returns to your Pool.`; make = () => cmd; break;
    case 'abandonGate':
      instruction = 'Leave the Gate in ' + AREAS[cmd.area].name + ' uncontrolled. Every faction can earn Power from an abandoned Gate.'; make = () => cmd; break;
    case 'revealElderSigns':
      instruction = 'Reveal all your Elder Signs publicly and add their values to Doom. If that takes you to 30 during the Action phase, the game ends when the current turn is over.'; make = () => cmd; break;
    default: return send(f, cmd);
  }
  const text = CORE[cmd.type] ?? fullFor(title);
  sheet(FACTIONS[f].name, `<section><h2>${title}</h2>${text ? `<p class="cardtext">${fmt(text)}</p>` : ''}<p>${instruction}</p><div class="choices">${ids.map((id) => {
    const u = S.units[id];
    return `<label><input type="checkbox" value="${id}">${portrait(f, u.type)}${name(u)} · ${AREAS[u.loc as AreaId].name}</label>`;
  }).join('')}</div><p role="status"></p><button class="wax">Confirm${cost ? ' · ' + cost + ' Power' : ''}</button></section>`, C(f));
  const d = document.querySelector<HTMLDialogElement>('dialog[open]')!;
  const selected = () => Array.from(d.querySelectorAll<HTMLInputElement>('input:checked'), (x) => x.value);
  const confirm = d.querySelector<HTMLButtonElement>('section button.wax')!;
  const sync = () => {
    const list = selected(), check = apply(S, f, make(list));
    const leaving = S.gates.filter((g) => g.controller && list.includes(g.controller)).map((g) => AREAS[g.area].name);
    d.querySelector('[role=status]')!.textContent = [ids.length ? list.length + ' selected' : '', check.ok ? '' : check.error, leaving.length ? 'Gate control lost in ' + leaving.join(', ') : ''].filter(Boolean).join(' · ');
    confirm.disabled = !check.ok;
  };
  d.addEventListener('change', sync); sync();
  confirm.onclick = () => { const action = make(selected()); d.close(); send(f, action); };
}

// dev hooks for screenshots and debugging
if (import.meta.env.DEV && !room) Object.assign(window, { __scene: scene, __cw: { accept: acceptState, apply, get: () => s, set: (st: GameState) => { const old = s && String(s.seats) === String(st.seats) ? s : null; if (old) history.push(old); s = st; resetUi(); render(); afterChange(old, s); } } });
const older = localStorage.getItem('cw-last-table'); if (older) { localStorage.removeItem('cw-last-table'); if (/^[a-f0-9]{32}$/.test(older)) keepTable({ room: older, seats: [], who: ['An earlier table'], stage: 'play', at: 1 }); }
if (room) {
  menu.page = 'room'; render(); void syncRoom('poll');
} else {
  render(); // always open on the main menu; Continue resumes the autosave
}
if (/^https?:$/.test(location.protocol)) setInterval(() => {
  if (!room) return;
  listen(); beat++; if (live && beat % 14 === 0) line?.send('ping');
  if (!live || wanted > revision || beat % 6 === 0) void syncRoom('poll');
}, 1800);
