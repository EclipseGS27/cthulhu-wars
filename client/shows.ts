// Score shows: a Ritual of Annihilation tears its Doom out of each Gate, and every Elder Sign is seen arriving. While one plays, the counters
// hold their old values and climb as each piece lands.
import { FACTIONS, type FactionId } from '../src/engine/data';
import { isArea, type AreaId } from '../src/engine/map';
import type { GameState } from '../src/engine/types';
import { play, duck, sting } from './audio';
import { burst } from './juice';
import { reduced } from './motion';
import { medal } from './insignia';

/** What the counters show instead of the truth, while something is on its way to them. */
export const held: { doom: Partial<Record<FactionId, number>>; sign: Partial<Record<FactionId, number>>; power: Partial<Record<FactionId, number>> } = { doom: {}, sign: {}, power: {} };
type Point = { x: number; y: number };
export interface Hooks {
  C: (f: FactionId) => string; repaint: () => void; /** How an Area is called, and whose picture goes with a faction. */ area: (a: AreaId) => string; portrait: (f: FactionId) => string;
  counter: (f: FactionId, what: 'doom' | 'sign') => HTMLElement | null; blocked: () => boolean; hold: (ms: number) => void;
  annihilate: (f: FactionId, gates: (AreaId | null)[], at: number[], life: number) => void; calm: () => void; screenOf: (a: AreaId) => Point; gods: (f: FactionId) => Point[]; glint: (f: FactionId) => void; middle: () => Point;
}
interface Rite { f: FactionId; n: number; twice: boolean; gates: (AreaId | null)[] }
interface Gain { f: FactionId; n: number; gods: boolean }
export interface Plan { rites: Rite[]; gains: Gain[]; ms: number }

/** Lines the Log gained. An online table keeps only the last 200. */
export function added(was: string[], now: string[]) {
  let from = was.length; if (now.length === 200) { const tail = was.slice(-4).join('\n'); for (from = now.length; from > 4 && now.slice(from - 4, from).join('\n') !== tail; from--); }
  return now.slice(from);
}
const beat = (n: number) => Math.min(1, 6 / Math.max(1, n)), LEAD = 1.3; // about one Gate a second, so each Doom lands before the next is torn out
/** What this change of state deserves. Holds the counters back, so call it before painting. */
export function plan(prev: GameState, cur: GameState): Plan | null {
  const rites: Rite[] = [], gains: Gain[] = [];
  for (const l of added(prev.log, cur.log)) {
    const m = /^(.+) performs a Ritual of Annihilation \(\d+ Power, \+(\d+) Doom(, doubled)?/.exec(l), f = m && cur.seats.find((x) => FACTIONS[x].name === m[1]); if (!f) continue;
    const gates: (AreaId | null)[] = cur.gates.filter((g) => g.controller && cur.units[g.controller].faction === f).map((g) => g.area), n = Number(m[2]), each = m[3] ? n / 2 : n; while (gates.length < each) gates.push(null); // Yog-Sothoth, or a Gate asleep on its card
    if (f === 'OW') { const yog = Object.values(cur.units).find((u) => u.type === 'YogSothoth' && isArea(u.loc)), i = gates.indexOf(null); if (yog && i >= 0) gates[i] = yog.loc as AreaId; }
    rites.push({ f, n, twice: !!m[3], gates: gates.slice(0, each) });
  }
  if (cur.phase !== 'over') for (const f of cur.seats) { const n = cur.f[f].elderSigns.length - prev.f[f].elderSigns.length; if (n > 0) gains.push({ f, n, gods: rites.some((r) => r.f === f) }); }
  if (!rites.length && !gains.length) return null;
  for (const r of rites) held.doom[r.f] = prev.f[r.f].doom; for (const g of gains) held.sign[g.f] = prev.f[g.f].elderSigns.length;
  return { rites, gains, ms: 1000 * rites.reduce((a, r) => a + LEAD + beat(r.n) * r.n + 2.8, 0) + gains.length * 2900 };
}

let run = 0, quick = false, startedAt = 0; const naps = new Set<() => void>();
export const showing = () => startedAt > 0;
const sleep = (ms: number) => new Promise<void>((ok) => { if (quick) return ok(); const end = () => { clearTimeout(t); naps.delete(end); ok(); }, t = setTimeout(end, ms); naps.add(end); });
const wake = () => { for (const f of [...naps]) f(); };
/** Finish at once: every counter goes to its true value. */
export function hurry() { if (!startedAt || performance.now() - startedAt < 450) return false; quick = true; wake(); return true; }
/** Forget whatever is playing: the position it belonged to is gone. */
export function drop() { run++; quick = true; wake(); startedAt = 0; held.doom = {}; held.sign = {}; held.power = {}; layer.innerHTML = ''; delete document.body.dataset.show; }
const layer = document.createElement('div'); layer.id = 'shows'; layer.setAttribute('aria-live', 'polite'); document.body.append(layer);
const el = (cls: string, html: string, c: string) => { const d = document.createElement('div'); d.className = cls; d.style.setProperty('--c', c); d.innerHTML = html; layer.append(d); return d; };
const centre = (e: HTMLElement): Point => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };

/** Something flies along an arc to a counter, shedding sparks. */
function fly(what: HTMLElement, from: Point, to: Point, ms: number, scale: [number, number], c: string, bow = 1) {
  const mid = { x: (from.x + to.x) / 2 + (to.y - from.y) * .22 * bow, y: Math.min(from.y, to.y) - 90 }, t0 = performance.now(); let shed = 0;
  return new Promise<void>((ok) => { const frame = (now: number) => {
    const k = quick ? 1 : Math.min(1, (now - t0) / ms), e = k * k * (2.2 - 1.2 * k), u = 1 - e, x = u * u * from.x + 2 * u * e * mid.x + e * e * to.x, y = u * u * from.y + 2 * u * e * mid.y + e * e * to.y;
    what.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(${scale[0] + (scale[1] - scale[0]) * e}) rotate(${e * 200 * bow}deg)`;
    if (now - shed > 22 && k < 1) { shed = now; const d = document.createElement('i'); d.className = 'mote'; d.style.cssText = `left:${x}px;top:${y}px;--c:${c};--dx:${(Math.random() - .5) * 46}px;--dy:${20 + Math.random() * 46}px`; layer.append(d); setTimeout(() => d.remove(), 700); }
    if (k < 1) requestAnimationFrame(frame); else { what.remove(); ok(); } }; requestAnimationFrame(frame); });
}
/** A counter takes the hit. */
function land(h: Hooks, f: FactionId, what: 'doom' | 'sign', c: string) { h.repaint(); const at = h.counter(f, what); if (!at) return; burst(at, 22, c); at.animate([{ transform: 'scale(2.1)', filter: `brightness(2.4) drop-shadow(0 0 16px ${c})` }, { transform: 'scale(1)', filter: 'none' }], { duration: 750, easing: 'cubic-bezier(.2,.9,.3,1)' }); }

async function ritual(r: Rite, h: Hooks, me: number) {
  const c = h.C(r.f), each = beat(r.n), hits = r.twice ? [...r.gates, ...r.gates] : r.gates, still = reduced.matches, at = hits.map((_, i) => LEAD + i * each), flights: Promise<void>[] = [];
  play('ritual'); sting(r.f, .6); duck(-7, 4500 + hits.length * each * 1000);
  h.annihilate(r.f, hits, at, LEAD + hits.length * each + 2.4);
  // the console becomes the altar: every Gate that will pay has a place on it, and the Doom gathers in the bowl at the end
  const card = el('altarDock', `<img class="god" alt="" src="${h.portrait(r.f)}"><div class="who"><h2>Ritual of Annihilation</h2><p>${FACTIONS[r.f].name}${r.twice ? ' · Dragon Descending: every Gate twice' : ''}</p></div>
    <ol class="slots">${r.gates.map((a) => `<li>${medal('gate')}<span>${a ? h.area(a) : 'Off the map'}</span><b></b></li>`).join('') || '<li class="none"><span>No Gates to score</span></li>'}</ol>
    <div class="bowl"><strong>${held.doom[r.f] ?? 0}</strong><em>+0</em></div>`, c), num = card.querySelector('em')!, sum = card.querySelector('strong')!, slots = [...card.querySelectorAll<HTMLElement>('.slots li')], bowl = card.querySelector<HTMLElement>('.bowl')!;
  document.body.dataset.show = 'rite';
  await sleep(LEAD * 1000);
  for (let i = 0; i < hits.length && me === run; i++) {
    num.textContent = `+${i + 1}`; if (!still) num.animate([{ transform: 'scale(1.9)', filter: 'brightness(2.2)' }, { transform: 'scale(1)', filter: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.9,.3,1)' });
    const slot = slots[i % r.gates.length]; slot.classList.add('lit'); slot.querySelector('b')!.textContent = `+${Math.floor(i / r.gates.length) + 1}`;
    if (!quick) { play('crack'); play('flame', .7); }
    const score = () => { if (me !== run) return; held.doom[r.f] = (held.doom[r.f] ?? 0) + 1; sum.textContent = String(held.doom[r.f]); if (!still) bowl.animate([{ transform: 'scale(1.16)', filter: `brightness(1.7) drop-shadow(0 0 20px ${c})` }, { transform: 'scale(1)', filter: 'none' }], { duration: 480, easing: 'cubic-bezier(.2,.9,.3,1)' }); if (!quick) play('gong', .9); land(h, r.f, 'doom', c); }, to = bowl, from = hits[i] ? h.screenOf(hits[i]!) : h.middle();
    if (to && !still && !quick) flights.push(fly(el('soul', medal('doom'), c), { x: from.x, y: from.y - 70 }, centre(to), 900, [1, .7], c, i % 2 ? 1 : -1).then(score)); else score();
    await sleep(each * 1000);
  }
  await Promise.all(flights); if (!quick && me === run) play('toll', .7); await sleep(1500); if (quick) h.calm(); delete held.doom[r.f];
  card.classList.add('gone'); setTimeout(() => card.remove(), 320);
}

async function sign(g: Gain, h: Hooks, me: number) {
  while (h.blocked() && me === run && !quick) await sleep(140); if (me !== run) return;
  const c = h.C(g.f), gold = '#ffd27a', still = reduced.matches, start = g.gods ? h.gods(g.f) : [], mid = { x: innerWidth * .5, y: innerHeight * .4 }, wide = Math.min(190, innerWidth * .6 / g.n);
  if (g.gods) h.glint(g.f); play('whisper', .7);
  const text = el('signWords notice plain', `<div class="words"><small>${FACTIONS[g.f].name}</small><h1>${g.n > 1 ? `${g.n} Elder Signs` : 'An Elder Sign'}</h1><p>${g.n > 1 ? 'Each is' : ''} worth 1 to 3 secret Doom</p></div>`.replace('<p> worth', '<p>Worth'), c), size = g.n > 3 ? 130 : 190;
  const all = Array.from({ length: g.n }, (_, i) => { const x = mid.x + (i - (g.n - 1) / 2) * wide, from = start[i % Math.max(1, start.length)] ?? mid, e = el('signBig', `<i class="aura"></i><i class="ghost">${medal('sign')}</i>${medal('sign')}`, c); e.style.setProperty('--size', `${size}px`);
    e.style.transform = `translate(${x}px, ${mid.y}px) translate(-50%, -50%)`; if (!still) e.animate([{ transform: `translate(${from.x}px, ${from.y}px) translate(-50%, -50%) scale(.1) rotate(-150deg)`, opacity: 0 }, { opacity: 1, offset: .25 }, { transform: `translate(${x}px, ${mid.y}px) translate(-50%, -50%) scale(1.14) rotate(8deg)`, offset: .78 }, { transform: `translate(${x}px, ${mid.y}px) translate(-50%, -50%)`, opacity: 1 }], { duration: 760, delay: i * 90, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }); return { e, x }; });
  await sleep(760 + g.n * 90); if (!quick && me === run) play('handbell');
  await sleep(1050); text.classList.add('gone'); setTimeout(() => text.remove(), 320);
  await Promise.all(all.map(async ({ e, x }, i) => { await sleep(i * 170); const to = me === run ? h.counter(g.f, 'sign') : null; e.classList.add('off'); if (to && !still && !quick) await fly(e, { x, y: mid.y }, centre(to), 560, [1, .16], gold, i % 2 ? .6 : -.6); else e.remove();
    if (me === run) { held.sign[g.f] = (held.sign[g.f] ?? 0) + 1; land(h, g.f, 'sign', gold); if (!quick) play('coin', 1.2); } }));
  await sleep(260); delete held.sign[g.f];
}

/** Play it through. Resolves when the last piece has landed; false when the game moved somewhere else meanwhile. */
export async function perform(p: Plan, h: Hooks) {
  const me = ++run; quick = false; startedAt = performance.now(); layer.innerHTML = ''; document.body.dataset.show = '1'; h.hold(p.ms);
  for (const r of p.rites) if (me === run) await ritual(r, h, me);
  if (me === run) document.body.dataset.show = '1';
  for (const g of p.gains) if (me === run) await sign(g, h, me);
  if (me !== run) return false;
  startedAt = 0; held.doom = {}; held.sign = {}; delete document.body.dataset.show; h.hold(0); h.repaint(); return true;
}
