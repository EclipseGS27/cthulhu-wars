// Between turns: the Power everyone collects, who goes first, and the Doom their Gates score, one step at a time over the board.
import { AREAS, isArea, type AreaId } from '../src/engine/map';
import { FACTIONS, UNIT_DEFS, type FactionId } from '../src/engine/data';
import type { GameState } from '../src/engine/types';
import { patron } from './ledger';
import { reduced } from './motion';
import { held } from './shows';
import { glyph } from './insignia';
import { seal } from './seals';
import { play } from './audio';

export const PHASES: [id: string, title: string, what: string][] = [
  ['gather', 'Gather Power', 'Everyone collects Power from Cultists, Gates and captives.'],
  ['first', 'First Player', 'The most Power goes first and picks the direction of play.'],
  ['doom', 'Doom Phase', 'Gates score Doom. Then each player may perform one Ritual.'],
  ['action', 'Action Phase', 'Take turns, one Action each, until nobody has Power left.'],
];
export const rail = (now: string) => `<ol class="rail">${PHASES.map(([id, t], i) => `<li class="${id === now ? 'now' : ''}"><i>${i + 1}</i>${t}</li>`).join('')}</ol>`;

export interface PhaseCard { html: string; ms: number; hold: () => void; run: (d: HTMLElement) => void }
type Point = { x: number; y: number };
export interface Look {
  C: (f: FactionId) => string; repaint: () => void; spot: (a: AreaId) => Point; heads: (ids: string[]) => Point[];
  /** A Gate flares as it pays. `k` counts up, so each one hits a little harder. */
  bless: (a: AreaId, c: string, k: number, how: 'power' | 'doom' | 'faint') => void;
  /** These Units hop and light up, one after another. Seconds between them. */
  cheer: (ids: string[], c: string, step: number) => void;
}
const NOTE: Record<string, string> = { 'Abandoned Gates': 'for everyone', Captives: 'they go home now', 'Minimum Power': 'half of the highest total', Hibernate: 'kept from last turn', 'Unspeakable Oath': 'High Priest sacrificed', Feast: 'your Desecrated Areas', 'Red Sign': 'your Dark Young', "Y'ha Nthlei": 'enemy ocean Gates' };

const column = (f: FactionId, C: Look['C'], from: number, kind: 'power' | 'doom') => `<section data-f="${f}" style="--c:${C(f)}"><img class="god" alt="" src="./units/${patron[f]}.webp"><div class="sum ${kind}"><strong>${from}</strong>${glyph(kind)}</div><div class="won"><header>${seal(f)}<b>${FACTIONS[f].name}</b></header><ul></ul></div></section>`;
const shell = (now: string, title: string, text: string, cols: string) => `<div class="phaseCard"><div class="phTop"><h2>${title}</h2>${rail(now)}</div><div class="cols">${cols}</div><div class="phEnd"><p class="verdict">${text}</p><p class="goOn">Click to skip the count</p></div></div>`;

/** One thing that pays: what it is, where on the map, and how it shows. */
interface Source { what: string; note: string; n: number; kind: 'gate' | 'unit' | 'card'; areas: AreaId[]; ids: string[] }
const GATE = 300, HOP = 70, FLY = 480;
const last = (q: Source) => q.kind === 'gate' ? Math.max(0, q.areas.length - 1) * GATE + 430 : q.kind === 'unit' ? Math.max(0, q.ids.length - 1) * HOP + 480 : 330;

/** Counts every faction in turn: its Gates flare one by one, then its Cultists, then whatever else pays. The first click finishes the count, the next one goes on. */
function count(d: HTMLElement, look: Look, kind: 'power' | 'doom', seats: FactionId[], from: (f: FactionId) => number, rows: (f: FactionId) => Source[], done: (d: HTMLElement) => void) {
  const naps: number[] = [], sum: Partial<Record<FactionId, number>> = {}, still = reduced.matches; let over = false;
  const box = (f: FactionId) => d.querySelector<HTMLElement>(`[data-f="${f}"]`)!, after = (ms: number, go: () => void) => { naps.push(window.setTimeout(() => { if (d.isConnected && !over) go(); }, ms)); };
  const total = (f: FactionId) => rows(f).reduce((a, q) => a + q.n, from(f));
  const line = (f: FactionId, q: Source) => { box(f).querySelector('ul')!.insertAdjacentHTML('beforeend', `<li><span>${q.what}<small>${q.note}</small></span><b>+${q.n}</b></li>`); };
  const set = (f: FactionId, n: number) => { sum[f] = n; held[kind][f] = n; box(f).querySelector('strong')!.textContent = String(n); look.repaint(); };
  const hit = (f: FactionId, n: number, big: boolean, k: number) => {
    set(f, (sum[f] ?? from(f)) + n); const orb = box(f).querySelector<HTMLElement>('.sum')!, c = look.C(f); if (still) return;
    orb.animate([{ transform: `scale(${big ? 1.24 : 1.1})`, filter: `brightness(${big ? 2 : 1.5}) drop-shadow(0 0 ${big ? 22 : 12}px ${c})` }, { transform: 'scale(1)', filter: 'none' }], { duration: big ? 380 : 240, easing: 'cubic-bezier(.2,.9,.3,1)' });
    if (big) { const r = document.createElement('i'); r.className = 'wave'; orb.append(r); setTimeout(() => r.remove(), 600); }
    if (kind === 'doom') { play('doom', .6, undefined, .85 + .09 * k); play('slam', .3, undefined, .9 + .05 * k); } else play(big ? 'select' : 'click', big ? .6 : .35, undefined, .85 + .07 * k);
  };
  /** A piece of Power or Doom leaves the map with its worth written over it. */
  const send = (f: FactionId, at: Point, n: number, big: boolean, k: number) => {
    const c = look.C(f); if (still) return hit(f, n, big, k);
    const t = document.createElement('b'); t.className = `gainAt ${big ? 'big' : ''}`; t.style.cssText = `left:${at.x}px;top:${at.y}px;--c:${c}`; t.textContent = `+${n}`; d.append(t); setTimeout(() => t.remove(), 950);
    const e = document.createElement('i'); e.className = `wisp ${big ? 'big' : ''}`; e.style.setProperty('--c', c); if (big) e.innerHTML = glyph(kind); d.append(e);
    const r = box(f).querySelector('.sum')!.getBoundingClientRect(), to = { x: r.left + r.width / 2, y: r.top + r.height / 2 }, mid = { x: (at.x + to.x) / 2 + (k % 2 ? 90 : -90), y: Math.min(at.y, to.y) - 70 }, t0 = performance.now(); let shed = 0;
    const frame = (now: number) => {
      if (over || !d.isConnected) return e.remove(); const p = Math.min(1, (now - t0) / FLY), q = p * p * (1.8 - .8 * p), u = 1 - q, x = u * u * at.x + 2 * u * q * mid.x + q * q * to.x, y = u * u * at.y + 2 * u * q * mid.y + q * q * to.y;
      e.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) scale(${1.15 - .5 * q})`;
      if (big && now - shed > 26) { shed = now; const m = document.createElement('i'); m.className = 'mote'; m.style.cssText = `position:fixed;left:${x}px;top:${y}px;--c:${c};--dx:${(Math.random() - .5) * 40}px;--dy:${14 + Math.random() * 40}px`; d.append(m); setTimeout(() => m.remove(), 700); }
      if (p < 1) requestAnimationFrame(frame); else { e.remove(); hit(f, n, big, k); }
    }; requestAnimationFrame(frame);
  };
  const share = (n: number, of: number, i: number) => Math.round(n * (i + 1) / of) - Math.round(n * i / of);
  let at = 450;
  for (const f of seats) {
    const c = look.C(f); let k = 0; after(at, () => { d.querySelectorAll('section.live').forEach((x) => x.classList.remove('live')); box(f).classList.add('live'); });
    for (const q of rows(f)) {
      after(at, () => line(f, q)); const from = k; k += q.kind === 'gate' ? q.areas.length : 1;
      if (q.kind === 'gate' && q.areas.length) q.areas.forEach((a, i) => after(at + 60 + i * GATE, () => { look.bless(a, c, from + i, q.what === 'Abandoned Gates' ? 'faint' : kind); const p = look.spot(a); send(f, { x: p.x, y: p.y - 30 }, share(q.n, q.areas.length, i), true, from + i); }));
      else if (q.kind === 'unit' && q.ids.length) { after(at + 60, () => { look.cheer(q.ids, c, HOP / 1000); play('whoosh', .3); }); q.ids.forEach((id, i) => after(at + 170 + i * HOP, () => { const p = look.heads([id])[0] ?? look.spot(q.areas[i]), n = share(q.n, q.ids.length, i); if (n) send(f, p, n, false, from + i); })); }
      else after(at + 200, () => hit(f, q.n, true, from));
      at += last(q);
    }
    at += FLY + 120; const shut = at; after(shut - 60, () => { box(f).classList.add('paid'); });
  }
  const finish = () => {
    if (over) return; over = true; naps.forEach(clearTimeout); d.querySelectorAll('.wisp, .gainAt').forEach((x) => x.remove());
    for (const f of seats) { const b = box(f); b.classList.remove('live'); b.classList.add('paid'); b.querySelector('ul')!.innerHTML = ''; for (const q of rows(f)) line(f, q); set(f, total(f)); }
    d.querySelector('.goOn')!.textContent = 'Click to continue'; done(d);
  };
  naps.push(window.setTimeout(() => { if (d.isConnected) finish(); }, at + 150));
  const go = d.onclick; d.onclick = (e) => { if (!over) finish(); else go?.call(d, e); };
  d.addEventListener('close', () => { over = true; naps.forEach(clearTimeout); for (const f of seats) delete held[kind][f]; look.repaint(); });
}
const length = (seats: FactionId[], rows: (f: FactionId) => Source[]) => seats.reduce((a, f) => a + rows(f).reduce((b, q) => b + last(q), 0) + FLY + 120, 600);

/** Every card this change of state deserves, in order. */
export function phaseCards(prev: GameState, cur: GameState, look: Look): PhaseCard[] {
  const out: PhaseCard[] = [], { C } = look, seats = cur.seats, name = (f: FactionId) => `<b style="color:${C(f)}">${FACTIONS[f].name}</b>`;
  const say = (d: HTMLElement, html: string) => { const v = d.querySelector<HTMLElement>('.verdict')!; v.innerHTML = html; v.classList.add('said'); };
  const g = cur.gathered;
  if (g?.done && !(prev.gathered?.done && prev.gathered.turn === g.turn) && g.turn > 1) {
    const mine = (f: FactionId, ok: (u: GameState['units'][string]) => boolean) => Object.values(prev.units).filter((u) => u.faction === f && isArea(u.loc) && ok(u));
    const ORDER = ['Gates', 'Abandoned Gates', 'Cultists'], rank = (w: string) => { const i = ORDER.indexOf(w); return i < 0 ? 9 : i; }, made = new Map<FactionId, Source[]>();
    for (const f of seats) made.set(f, [...g.rows[f] ?? []].sort((a, b) => rank(a[0]) - rank(b[0])).map(([what, n]): Source => {
      const gates = what === 'Gates' ? prev.gates.filter((q) => q.controller && prev.units[q.controller].faction === f) : what === 'Abandoned Gates' ? prev.gates.filter((q) => !q.controller) : what === "Y'ha Nthlei" ? prev.gates.filter((q) => AREAS[q.area].ocean && q.controller && prev.units[q.controller].faction !== f) : [];
      const units = what === 'Cultists' ? mine(f, (u) => UNIT_DEFS[u.type].kind === 'cultist') : what === 'Red Sign' ? mine(f, (u) => u.type === 'DarkYoung') : [];
      const areas = what === 'Feast' ? prev.desecrated.filter((a) => mine(f, (u) => u.loc === a).length) : units.length ? units.map((u) => u.loc as AreaId) : gates.map((q) => q.area);
      return { what, n, areas, ids: units.map((u) => u.id), kind: units.length ? 'unit' : areas.length ? 'gate' : 'card', note: NOTE[what] ?? (what === 'Gates' ? `${n / 2} × 2 Power` : what === 'Cultists' ? `${n} × 1 Power` : 'faction power') };
    }));
    const rows = (f: FactionId) => made.get(f)!, total = (f: FactionId) => rows(f).reduce((a, q) => a + q.n, 0), most = Math.max(...seats.map(total)), top = seats.filter((f) => total(f) === most);
    out.push({
      ms: length(seats, rows) + 7000, html: shell('gather', `Turn ${cur.turn}: Gather Power`, PHASES[0][2], seats.map((f) => column(f, C, 0, 'power')).join('')),
      hold: () => { for (const f of seats) held.power[f] = 0; },
      run: (d) => count(d, look, 'power', seats, () => 0, rows, () => {
        say(d, top.length === 1 ? `${name(top[0])} has the most Power and becomes First Player.` : `${top.map(name).join(top.length > 2 ? ', ' : ' and ')} are tied. The last First Player decides who goes first.`);
        d.querySelectorAll('.rail li').forEach((x, i) => x.classList.toggle('now', i === 1)); for (const f of top) d.querySelector(`[data-f="${f}"]`)!.classList.add('top'); play('turn', .4);
      }),
    });
  }
  if (cur.scored && cur.scored.turn !== prev.scored?.turn) {
    const won = cur.scored.gates, duel = !!cur.opts?.duel, n = (f: FactionId) => duel ? 0 : won[f] ?? 0, base = (f: FactionId) => cur.f[f].doom - n(f);
    const rows = (f: FactionId): Source[] => n(f) ? [{ what: n(f) === 1 ? 'Gate' : 'Gates', note: `${n(f)} × 1 Doom`, n: n(f), kind: 'gate', ids: [], areas: cur.gates.filter((q) => q.controller && cur.units[q.controller].faction === f).map((q) => q.area) }] : [];
    out.push({
      ms: length(seats, rows) + 4500, html: shell('doom', `Turn ${cur.turn}: Doom Phase`, duel ? 'With two players, Gates score no Doom by themselves. A Ritual still does.' : 'Every Gate scores 1 Doom for whoever controls it.', seats.map((f) => column(f, C, base(f), 'doom')).join('')),
      hold: () => { for (const f of seats) held.doom[f] = base(f); },
      run: (d) => { play('doom', .7); count(d, look, 'doom', seats, base, rows, () => { say(d, `${duel ? 'With two players, Gates score no Doom by themselves. ' : ''}Next, in turn order, each player may pay for a Ritual of Annihilation.`); }); },
    });
  }
  return out;
}
