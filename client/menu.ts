import { reduced, setReduced } from './motion';
// Main menu and its pages. Pure markup builders: main.ts owns state and passes in its helpers.
import { FACTIONS, UNIT_DEFS, type FactionId } from '../src/engine/data';
import type { BotLevel } from '../src/engine/bot';
import { BOOK_TEXT, FACTION_TEXT, OATH_TEXT, UNIT_COMBAT_TEXT, UNIT_COST_TEXT, face } from './cards';
import { audioSettings, play, sting } from './audio';
import { fmt } from './codex';
import { GUIDE } from './factions';
import { glyph, medal } from './insignia';
import { patron } from './ledger';
import { seal } from './seals';
import type { Quality } from './quality';
import { ONLINE, VIDEO } from './links';

export type Page = 'main' | 'solo' | 'online' | 'factions' | 'options';
export type Seat = 'you' | 'bot' | 'human' | 'out';
export type BotSpeed = 'slow' | 'normal' | 'fast';
export const ALL: FactionId[] = ['GC', 'CC', 'BG', 'YS', 'OW', 'SL', 'WW'];
const MAX = 4;
const flag = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };

export const menu = {
  page: 'main' as Page, face: 'GC' as FactionId, tab: 'units' as 'units' | 'books' | 'reqs',
  seats: { GC: 'you', CC: 'bot', BG: 'bot', YS: 'bot', OW: 'out', SL: 'out', WW: 'out' } as Record<FactionId, Seat>,
  level: (flag('cw-bot-level') ?? 'normal') as BotLevel, joinError: '',
};

export interface MenuCtx {
  on: (fn: () => void) => string; render: () => void;
  C: (f: FactionId) => string; P: (f: FactionId) => string;
  tips: boolean; setTips: (on: boolean) => void; quality: () => Quality; setQuality: (q: Quality) => void; hasSave: boolean; web: boolean; lastTable: string | null; roster: Set<FactionId>;
  side: boolean; setSide: (on: boolean) => void; facing: 'action' | 'camera'; setFacing: (v: 'action' | 'camera') => void; models: (f?: FactionId) => void;
  handoff: 'auto' | 'click'; botSpeed: BotSpeed; priests: boolean;
  resume: () => void; tutorial: () => void; priestLesson: () => void; lesson: { at: number; go: () => void } | null; rulebook: () => void;
  begin: () => void; host: () => void; join: (text: string) => void;
}

export function go(page: Page, render: () => void, sound = true) { menu.page = page; menu.joinError = ''; if (sound) play(page === 'factions' ? 'book' : 'select'); render(); }

/** The painted backdrop. Its markup never changes, so it survives page changes without restarting. */
export function backdrop(x: MenuCtx) {
  return `<div class="mb"><div class="mbArt"><div class="mbLight"><i class="corona"></i><canvas class="mbEmbers"></canvas></div>${ALL.map((f) => `<i class="glow g${f}" style="--c:${x.C(f)}"></i>`).join('')}</div><div class="mbShade"></div><div class="mbHot">
    ${ALL.map((f) => `<button class="shrine s${f}" style="--c:${x.C(f)}" tabindex="-1" aria-label="View ${FACTIONS[f].name}" ${x.on(() => { menu.face = f; menu.tab = 'units'; sting(f); go('factions', x.render, false); })}><span>${FACTIONS[f].name}</span></button>`).join('')}
    </div></div>`;
}

export function menuPage(x: MenuCtx): string {
  switch (menu.page) {
    case 'solo': return solo(x);
    case 'online': return online(x);
    case 'factions': return factions(x);
    case 'options': return options(x);
    default: return main(x);
  }
}

function main(x: MenuCtx) {
  const taught = !!flag('cw-tutorial-done');
  const item = (label: string, desc: string, fn: () => void, cls = '') => `<button class="mi2 ${cls}" data-desc="${desc}" ${x.on(fn)}><span>${label}</span></button>`;
  const lesson = item('Tutorial', taught ? 'Play the guided first game again. About 12 minutes.' : 'New here? Learn by playing a short guided game. About 12 minutes.', x.tutorial, taught ? '' : 'fresh');
  const rows = 6.8 + (x.hasSave ? 1 : 0) + (x.lesson ? 1 : 0); // the list shrinks a little rather than spill out of the ring
  return `<div class="mm">
    <nav class="mmNav" style="--k:${Math.min(1, 6.7 / rows).toFixed(3)}" aria-label="Main menu">
      ${x.hasSave ? item('Continue', 'Return to your saved game.', x.resume) : ''}
      ${x.lesson ? item('Continue Tutorial', `Go on from step ${x.lesson.at} of the guided game.`, x.lesson.go, 'fresh') : ''}
      ${taught ? '' : lesson}
      ${item('Versus Bots', 'Play against one to three computer factions, or share this screen with friends.', () => go('solo', x.render))}
      ${item('Online Play', 'Host a private table and send your friends the link.', () => go('online', x.render))}
      ${item('Factions', 'Meet the seven factions, and look at every model up close.', () => go('factions', x.render))}
      ${taught ? lesson : ''}
      ${item('High Priest Lesson', 'Know the game already? Learn the optional High Priest in about 2 minutes.', x.priestLesson, 'sub')}
      ${item('Rulebook', 'Every rule, Spellbook and common question, searchable.', x.rulebook)}
      ${item('Options', 'Sound, bot speed and display.', () => go('options', x.render))}
    </nav><div class="mmTitle"><h1>Cthulhu Wars</h1><p class="mmDesc" aria-live="polite"></p></div>
    <footer class="mmFoot"><a href="${VIDEO}" target="_blank" rel="noopener">Watch the video guide</a><span>Unofficial fan project · Music: “Incantation” by <a href="https://www.scottbuckley.com.au" target="_blank" rel="noopener">Scott Buckley</a>, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></span></footer></div>`;
}

const head = (x: MenuCtx, title: string, sub: string) => `<header class="pgHead"><button class="plaque pgBack" ${x.on(() => go('main', x.render))}>Back</button><div><h2>${title}</h2><p>${sub}</p></div></header>`;
const seg = <T extends string>(x: MenuCtx, now: T, opts: [T, string][], set: (v: T) => void, name: string) =>
  `<span class="seg" role="group" aria-label="${name}">${opts.map(([v, l]) => `<button class="${v === now ? 'on' : ''}" aria-pressed="${v === now}" ${x.on(() => { set(v); play('click'); x.render(); })}>${l}</button>`).join('')}</span>`;
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* no storage */ } };

// ---------------------------------------------------------------- versus bots

/** Sit down as a faction. The seat you leave goes to a bot, and the table never holds more than four. */
function claim(f: FactionId) {
  for (const g of ALL) if (menu.seats[g] === 'you') menu.seats[g] = 'bot';
  menu.seats[f] = 'you';
  const extra = ALL.filter((g) => menu.seats[g] !== 'out' && g !== f);
  while (extra.length >= MAX) menu.seats[extra.pop()!] = 'out';
}
const priests = (x: MenuCtx) => `<span class="priests" title="${OATH_TEXT.replace(/"/g, '&quot;')}"><span class="lbl">High Priests</span>${seg(x, x.priests ? 'on' : 'off', [['off', 'Off'], ['on', 'On']], (v) => { x.priests = v === 'on'; }, 'High Priests, an optional rule')}<button class="learn" ${x.on(x.priestLesson)} title="A two-minute lesson for players who know the game">Learn them</button></span>`;
function solo(x: MenuCtx) {
  const playing = ALL.filter((f) => menu.seats[f] !== 'out'), bots = ALL.filter((f) => menu.seats[f] === 'bot');
  const ready = playing.length >= 2;
  const take = (f: FactionId) => { claim(f); sting(f); x.render(); };
  const full = playing.length >= MAX;
  return `<div class="pg solo">${head(x, 'Versus Bots', 'Click a figure to play that faction, then fill the other seats. Two to four factions.')}
    <div class="gods">${ALL.map((f) => { const st = menu.seats[f]; return `<div class="godCol ${st}" style="--c:${x.C(f)};--p:${x.P(f)}">
      <button class="god ${st !== 'out' ? 'on' : ''}" aria-pressed="${st === 'you'}" ${x.on(() => take(f))}><img src="./units/${patron[f]}.webp" alt=""><span class="gn">${seal(f)}<b>${FACTIONS[f].name}</b></span></button>
      <p class="gTag"><b>${GUIDE[f].level}</b>${GUIDE[f].tag}</p>
      ${st === 'you' ? '<span class="youTag">You</span>' : seg(x, st, st === 'out' && full ? [['out', 'Table full']] : [['bot', 'Bot'], ['human', 'Friend'], ['out', 'Out']], (v) => { menu.seats[f] = v; }, `${FACTIONS[f].name} seat`)}</div>`; }).join('')}</div>
    <div class="soloBar"><div class="soloSide"><span class="lbl">Bot difficulty</span>${seg(x, menu.level, [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']], (v) => { menu.level = v; store('cw-bot-level', v); }, 'Bot difficulty')}</div>${priests(x)}
      <button class="sealBtn big ${ready ? 'lit' : ''}" style="--c:#f0d590" ${ready ? x.on(x.begin) : 'disabled'}><span class="in"><b>Begin</b><small>${playing.length} factions</small></span></button>
      <p class="soloSide note">${!ready ? 'Add at least one opponent.' : bots.length ? `${playing.length === 2 ? 'Two-player rules.' : playing.length === 3 ? '13 Areas on this map.' : '17 Areas on this map.'}` : 'No bots: everyone shares this screen.'}${x.hasSave ? ' Starting replaces your saved game.' : ''}</p></div></div>`;
}

// ---------------------------------------------------------------- online

function online(x: MenuCtx) {
  const n = x.roster.size;
  if (!x.web) return `<div class="pg online">${head(x, 'Online Play', 'This copy plays on one screen, alone or against bots. Online tables run on the hosted version.')}<section class="slab"><h3>Play online</h3><p>Open the hosted game, choose Online Play and send your friends the invite link.</p><a class="wax" href="${ONLINE}" target="_blank" rel="noopener">Open the online version</a></section></div>`;
  return `<div class="pg online">${head(x, 'Online Play', 'Private tables for two to four players. No account needed.')}
    <div class="cols2"><section class="slab"><h3>Host a table</h3><p>Pick the factions in play. You choose your own seat next, then share the link.</p>
      <div class="pickers">${ALL.map((f) => `<button class="pick ${x.roster.has(f) ? 'on' : ''}" aria-pressed="${x.roster.has(f)}" style="--c:${x.C(f)}" ${x.on(() => { if (x.roster.has(f)) x.roster.delete(f); else { if (x.roster.size >= MAX) x.roster.delete([...x.roster][0]); x.roster.add(f); } play('select'); x.render(); })}><img src="./units/${patron[f]}.webp" alt=""><b>${FACTIONS[f].name}</b></button>`).join('')}</div>
      ${priests(x)}<button class="wax" ${n >= 2 ? x.on(x.host) : 'disabled'}>${n >= 2 ? `Host for ${n} players` : 'Pick at least two factions'}</button></section>
    <section class="slab"><h3>Join a table</h3><p>Open the invite link your host sent you, or paste it here.</p>
      <input id="joinLink" type="text" autocomplete="off" spellcheck="false" placeholder="Invite link" aria-label="Invite link">
      <p class="err" role="status">${menu.joinError}</p>
      <button class="wax" ${x.on(() => x.join((document.getElementById('joinLink') as HTMLInputElement).value))}>Join</button>
      ${x.lastTable ? `<h3 class="again">Last table</h3><p>Your seat is kept in this browser.</p><button class="plaque" ${x.on(() => x.join(x.lastTable!))}>Rejoin</button>` : ''}</section></div></div>`;
}

// ---------------------------------------------------------------- faction viewer

function factions(x: MenuCtx) {
  const f = menu.face, d = FACTIONS[f], g = GUIDE[f], ft = FACTION_TEXT[f];
  const show = (n: FactionId) => { menu.face = n; sting(n); x.render(); };
  const unitRows = d.units.map((t) => {
    const u = UNIT_DEFS[t], goo = u.kind === 'goo' ? ft.goos.find((q) => q.name.replace(/^The /, '') === u.name.replace(/^The |^Great /, '')) ?? ft.goos[0] : undefined;
    const text = goo ? [goo.awaken, goo.combat, ...goo.abilities].map((p) => `<p>${fmt(p)}</p>`).join('') : `${UNIT_COST_TEXT[t] ? `<p>${fmt(UNIT_COST_TEXT[t]!)}</p>` : ''}<p>${fmt(UNIT_COMBAT_TEXT[t] ?? `Combat: ${u.combat}`)}</p>`;
    return `<div class="uRow ${u.kind}"><img src="./units/${face(f, t)}.webp" alt=""><div><h4>${u.name}<small>${goo ? 'Great Old One' : `${u.count} in your Pool`}</small></h4>${text}</div>${goo ? '' : `<span class="uCost" title="Cost in Power">${glyph('power')}<b>${UNIT_COST_TEXT[t] ? '✱' : u.cost}</b></span>`}</div>`;
  });
  const body = menu.tab === 'units' ? unitRows.reverse().join('') // Great Old Ones first
    : menu.tab === 'books' ? d.spellbooks.map((b) => `<div class="bRow"><img src="./hud/${b}.png" alt=""><p>${fmt(BOOK_TEXT[b])}</p></div>`).join('')
      : `<p class="hint">Meet a requirement once and take any Spellbook you like. All six are needed to win.</p>${d.reqs.map((r, i) => `<div class="rRow"><b>${i + 1}</b><p>${r.text}</p></div>`).join('')}`;
  return `<div class="pg fac" style="--c:${x.C(f)};--p:${x.P(f)}">${head(x, 'Factions', 'Seven ways to end the world.')}
    <nav class="facTabs" aria-label="Factions">${ALL.map((n) => `<button class="${n === f ? 'on' : ''}" style="--c:${x.C(n)}" aria-pressed="${n === f}" ${x.on(() => show(n))}>${seal(n)}<span>${FACTIONS[n].name}</span></button>`).join('')}</nav>
    <img class="facGod" src="./units/${patron[f]}.webp" alt="">
    <section class="facIntro"><h2>${d.name}</h2><p class="tag">${g.tag}</p><span class="lvl">${g.level}</span>
      <p class="pitch">${g.pitch}</p>
      <dl class="meters">${g.meters.map(([k, v]) => `<dt>${k}</dt><dd aria-label="${v} of 5">${Array.from({ length: 5 }, (_, i) => `<i class="${i < v ? 'f' : ''}"></i>`).join('')}</dd>`).join('')}</dl>
      <dl class="plan">${g.plan.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>
      <p class="likes"><b>You will like it if you enjoy</b> ${g.likes.charAt(0).toLowerCase() + g.likes.slice(1)}.</p>
      <button class="wax" ${x.on(() => { claim(f); go('solo', x.render); })}>Play ${d.name}</button><button class="plaque" ${x.on(() => x.models(f))}>View the models</button></section>
    <section class="facData"><div class="facAbility"><p>${fmt(ft.ability)}</p></div>${seg(x, menu.tab, [['units', 'Units'], ['books', 'Spellbooks'], ['reqs', 'How to earn them']], (v) => { menu.tab = v; }, 'Faction details')}
      <div class="facBody" tabindex="0">${body}</div></section></div>`;
}

// ---------------------------------------------------------------- options

function options(x: MenuCtx) {
  const a = audioSettings();
  const slider = (k: string, label: string, v: number) => `<label class="oRow"><span>${label}</span><input type="range" min="0" max="1" step="0.05" value="${v}" data-set="${k}"></label>`;
  const full = !!document.fullscreenElement, q = x.quality();
  return `<div class="pg opt">${head(x, 'Options', 'Changes are saved on this computer.')}
    <div class="cols2"><section class="slab"><h3>Sound</h3>${slider('volume', 'Master', a.volume)}${slider('sfx', 'Effects', a.sfx)}${slider('music', 'Music', a.music)}
      <label class="oRow"><span>Mute everything</span><input type="checkbox" data-set="muted" ${a.muted ? 'checked' : ''}></label></section>
    <section class="slab"><h3>Play</h3>
      <div class="oRow"><span>Bot speed</span>${seg(x, x.botSpeed, [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']], (v) => { x.botSpeed = v; store('cw-bot-speed', v); }, 'Bot speed')}</div>
      <div class="oRow"><span>Tips in bot games</span>${seg(x, x.tips ? 'on' : 'off', [['on', 'On'], ['off', 'Off']], (v) => x.setTips(v === 'on'), 'Tips')}</div>
      <label class="oRow"><span>Wait for a click between turns<small>Hides the table while friends swap seats</small></span><input type="checkbox" data-set="handoff" ${x.handoff === 'click' ? 'checked' : ''}></label>
      <h3>Display</h3><div class="oRow"><span>Faction boards</span>${seg(x, x.side ? 'side' : 'top', [['side', 'Right side'], ['top', 'Top']], (v) => x.setSide(v === 'side'), 'Faction boards')}</div><div class="oRow"><span>Animations</span>${seg(x, reduced.matches ? 'reduced' : 'full', [['full', 'Full'], ['reduced', 'Reduced']], (v) => setReduced(v === 'reduced'), 'Animations')}</div><div class="oRow"><span>Models face</span>${seg(x, x.facing, [['action', 'March and enemy'], ['camera', 'Always you']], (v) => x.setFacing(v), 'Models face')}</div><div class="oRow"><span>Graphics<small>Auto lowers the detail if the game runs slowly</small></span>${seg(x, q, [['auto', 'Auto'], ['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], (v) => x.setQuality(v), 'Graphics')}</div><div class="oRow"><span>Full screen</span>${seg(x, full ? 'on' : 'off', [['off', 'Off'], ['on', 'On']], (v) => { void (v === 'on' ? document.documentElement.requestFullscreen?.() : document.exitFullscreen?.())?.then(x.render).catch(() => {}); }, 'Full screen')}</div>
      <h3>Controls</h3><dl class="keys"><dt>W A S D</dt><dd>Pan the map</dd><dt>Tab</dt><dd>Next army</dd><dt>1 to 9</dt><dd>Take an Action</dd><dt>Space</dt><dd>End turn</dd><dt>F1</dt><dd>Rulebook</dd><dt>Esc</dt><dd>Back, or pause</dd></dl></section></div></div>`;
}

// ---------------------------------------------------------------- life: item focus, embers, parallax

function setCurrent(el: HTMLElement | null) {
  if (!el) return;
  document.querySelectorAll('.mi2.cur').forEach((n) => n.classList.toggle('cur', n === el));
  el.classList.add('cur');
  const d = document.querySelector('.mmDesc'); if (d && d.textContent !== el.dataset.desc) d.textContent = el.dataset.desc ?? '';
}
export function afterMenuPaint() {
  if (menu.page === 'main' && !document.querySelector('.mi2.cur')) setCurrent(document.querySelector('.mi2'));
  const c = document.querySelector<HTMLCanvasElement>('.mbEmbers');
  if (c && !c.dataset.live) { c.dataset.live = '1'; embers(c); }
}
for (const ev of ['pointerover', 'focusin']) document.addEventListener(ev, (e) => setCurrent((e.target as HTMLElement).closest?.('.mi2') as HTMLElement | null));

/** Menu keyboard. Returns true when the key was used. */
export function menuKey(e: KeyboardEvent, render: () => void): boolean {
  if (e.key === 'Escape' && menu.page !== 'main') { go('main', render); return true; }
  if (menu.page === 'factions' && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
    menu.face = ALL[(ALL.indexOf(menu.face) + (e.key === 'ArrowRight' ? 1 : ALL.length - 1)) % ALL.length]; sting(menu.face); render(); return true;
  }
  if (menu.page !== 'main') return false;
  const items = Array.from(document.querySelectorAll<HTMLElement>('.mi2')), i = items.findIndex((n) => n.classList.contains('cur'));
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { const n = items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]; n.focus(); setCurrent(n); play('click', 0.5); return true; }
  if (e.key === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { items[i]?.click(); return true; }
  return false;
}

function embers(c: HTMLCanvasElement) {
  if (reduced.matches) return;
  const g = c.getContext('2d')!, N = 70;
  // sparks thrown off the rim of the eclipse, in the painting's own coordinates
  const born = () => { const q = Math.random() * 6.283, sp = 0.006 + Math.random() * 0.016; return { x: 0.4902 + Math.cos(q) * 0.0955, y: 0.4396 + Math.sin(q) * 0.0955 * 2.344, vx: Math.cos(q) * sp, vy: Math.sin(q) * sp * 2.344 - 0.008, t: 0, life: 4 + Math.random() * 6, r: 0.6 + Math.random() * 1.6 }; };
  const all = Array.from({ length: N }, () => { const p = born(), k = Math.random() * p.life; p.t = k; p.x += p.vx * k; p.y += p.vy * k; return p; });
  let last = performance.now();
  const frame = (now: number) => {
    if (!c.isConnected) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (c.width !== c.clientWidth || c.height !== c.clientHeight) { c.width = c.clientWidth; c.height = c.clientHeight; }
    g.clearRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'lighter';
    for (const p of all) {
      p.t += dt; if (p.t > p.life) Object.assign(p, born(), { t: 0 });
      p.x += (p.vx + Math.sin(p.t * 1.7 + p.r * 9) * 0.012) * dt; p.y += p.vy * dt;
      const k = p.t / p.life, a = Math.min(1, k * 8) * (1 - k) * (0.65 + 0.35 * Math.sin(p.t * 9 + p.r * 20));
      const x = p.x * c.width, y = p.y * c.height;
      g.fillStyle = `rgba(60,255,170,${a * 0.16})`; g.beginPath(); g.arc(x, y, p.r * 4.5, 0, 7); g.fill();
      g.fillStyle = `rgba(200,255,225,${a})`; g.beginPath(); g.arc(x, y, p.r, 0, 7); g.fill();
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  addEventListener('pointermove', (e) => {
    const art = document.querySelector<HTMLElement>('.mbArt'); if (!art) return;
    art.style.transform = `translate(${(0.5 - e.clientX / innerWidth) * 20}px, ${(0.5 - e.clientY / innerHeight) * 10}px)`;
  });
}
