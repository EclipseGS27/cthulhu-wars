// Between turns: the Power everyone collects, who goes first, and the Doom their Gates score, one step at a time over the board.
import { AREAS, isArea, type AreaId } from '../src/engine/map';
import { FACTIONS, UNIT_DEFS, type FactionId } from '../src/engine/data';
import type { GameState } from '../src/engine/types';
import { ember } from './juice';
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

export interface PhaseCard { html: string; ms: number; run: (d: HTMLElement) => void }
type Look = { C: (f: FactionId) => string; spot: (a: AreaId) => { x: number; y: number } };
const NOTE: Record<string, string> = { Cultists: '1 for each Cultist on the map', Gates: '2 for each Gate you control', 'Abandoned Gates': '1 for each Gate nobody controls', Captives: '1 for each prisoner, who goes home', 'Minimum Power': 'raised to half of the highest total', Hibernate: 'kept from last turn', 'Unspeakable Oath': 'the High Priest was sacrificed' };

const column = (f: FactionId, C: Look['C'], from: number, sign: string) => `<section data-f="${f}" style="--c:${C(f)}"><header>${seal(f)}<b>${FACTIONS[f].name}</b></header><div class="sum">${glyph(sign)}<strong>${from}</strong></div><ul></ul></section>`;
const shell = (now: string, title: string, text: string, cols: string) => `<div class="phaseCard">${rail(now)}<h2>${title}</h2><p>${text}</p><div class="cols">${cols}</div><p class="goOn">Click to continue</p></div>`;

/** Every card this change of state deserves, in order. */
export function phaseCards(prev: GameState, cur: GameState, look: Look): PhaseCard[] {
  const out: PhaseCard[] = [], { C } = look, seats = cur.seats;
  const g = cur.gathered;
  if (g?.done && !(prev.gathered?.done && prev.gathered.turn === g.turn) && g.turn > 1) {
    const steps = Math.max(...seats.map((f) => g.rows[f]?.length ?? 0)), each = 850, end = 500 + steps * each;
    const total = (f: FactionId) => g.rows[f]!.reduce((a, [, n]) => a + n, 0), most = Math.max(...seats.map(total)), top = seats.filter((f) => total(f) === most);
    out.push({
      ms: end + 7000, html: shell('gather', `Turn ${cur.turn}: Gather Power`, PHASES[0][2], seats.map((f) => column(f, C, 0, 'power')).join('')),
      run: (d) => {
        for (const f of seats) { let sum = 0;
          g.rows[f]!.forEach(([what, n], i) => setTimeout(() => {
            if (!d.isConnected) return; const box = d.querySelector<HTMLElement>(`[data-f="${f}"]`)!, num = box.querySelector<HTMLElement>('strong')!;
            box.querySelector('ul')!.insertAdjacentHTML('beforeend', `<li><span>${what}<small>${NOTE[what] ?? 'faction power'}</small></span><b>+${n}</b></li>`);
            const places = what === 'Cultists' ? Object.values(prev.units).filter((u) => u.faction === f && UNIT_DEFS[u.type].kind === 'cultist' && isArea(u.loc)).map((u) => u.loc as AreaId)
              : what === 'Gates' ? prev.gates.filter((q) => q.controller && prev.units[q.controller].faction === f).map((q) => q.area) : what === 'Abandoned Gates' ? prev.gates.filter((q) => !q.controller).map((q) => q.area) : [];
            places.slice(0, 8).forEach((a, k) => { const p = look.spot(a); ember(p.x + (k % 3 - 1) * 14, p.y, num, C(f), k * 55, undefined, d); });
            const from = sum; sum += n; for (let k = 1; k <= n; k++) setTimeout(() => { num.textContent = String(from + k); }, 380 + k * Math.min(45, 330 / n)); play('click', .45);
          }, 500 + i * each)); }
        setTimeout(() => { if (!d.isConnected) return; for (const f of seats) d.querySelector(`[data-f="${f}"] strong`)!.textContent = String(total(f)); const line = document.createElement('p'); line.className = 'verdict';
          line.innerHTML = top.length === 1 ? `<b style="color:${C(top[0])}">${FACTIONS[top[0]].name}</b> has the most Power and becomes First Player.` : `${top.map((f) => `<b style="color:${C(f)}">${FACTIONS[f].name}</b>`).join(' and ')} are tied. The last First Player decides who goes first.`;
          d.querySelector('.cols')!.after(line); d.querySelectorAll('.rail li').forEach((x, i) => x.classList.toggle('now', i === 1)); for (const f of top) d.querySelector(`[data-f="${f}"]`)!.classList.add('top'); play('turn', .35); }, end + 350);
      },
    });
  }
  if (cur.scored && cur.scored.turn !== prev.scored?.turn) {
    const won = cur.scored.gates, duel = !!cur.opts?.duel;
    out.push({
      ms: duel ? 4500 : 7000, html: shell('doom', `Turn ${cur.turn}: Doom Phase`, duel ? 'With two players, Gates score no Doom by themselves. A Ritual still does.' : 'Every Gate scores 1 Doom for whoever controls it.', seats.map((f) => column(f, C, prev.f[f].doom, 'doom')).join('')),
      run: (d) => {
        play('doom', .8);
        seats.forEach((f, i) => setTimeout(() => {
          if (!d.isConnected) return; const n = won[f] ?? 0, box = d.querySelector<HTMLElement>(`[data-f="${f}"]`)!, num = box.querySelector<HTMLElement>('strong')!, held = cur.gates.filter((q) => q.controller && cur.units[q.controller].faction === f);
          if (duel) return; box.querySelector('ul')!.innerHTML = `<li><span>${n} ${n === 1 ? 'Gate' : 'Gates'}<small>${held.map((q) => AREAS[q.area].name).join(', ') || 'none controlled'}</small></span><b>+${n}</b></li>`;
          held.forEach((q, k) => { const p = look.spot(q.area); ember(p.x, p.y, num, C(f), k * 110, () => { num.textContent = String(prev.f[f].doom + Math.min(n, k + 1)); play('click', .5); }, d); });
          setTimeout(() => { num.textContent = String(prev.f[f].doom + n); }, 600 + held.length * 110);
        }, 500 + i * 500));
        setTimeout(() => { if (d.isConnected) d.querySelector('.cols')!.insertAdjacentHTML('afterend', '<p class="verdict">Next, in turn order, each player may pay for a Ritual of Annihilation.</p>'); }, 700 + seats.length * 500);
      },
    });
  }
  return out;
}
