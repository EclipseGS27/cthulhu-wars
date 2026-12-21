import { rollSound } from './audio';
import { FACTIONS } from '../src/engine/data';
import { AREAS } from '../src/engine/map';
import type { GameState } from '../src/engine/types';
import { medal } from './insignia';

type Roll = NonNullable<GameState['lastRoll']>;
export const result = (n: number) => n === 6 ? 'kill' : n >= 4 ? 'pain' : 'miss';
// Opposite faces sum to seven. Rotate the resolved face toward the player.
const axes = [[0, 0], [0, 90], [90, 0], [-90, 0], [0, -90], [0, 180]];
export function die(value: number, index: number, base = 0, combat = true) {
  const [x, y] = axes[value - 1];
  return `<span class="well" role="img" aria-label="Rolled ${value}${combat ? ", " + result(value) : ""}">
 <span class="tilt"><span class="cube" aria-hidden="true" style="--rx:${-x}deg;--ry:${-y}deg;--delay:${base + Math.min(index, 11) * 38}ms">
 ${axes.map(([a, b], i) => `<span class="face ${combat ? result(i + 1) : "number"} ${value === i + 1 ? "up" : ""}" style="transform:rotateY(${b}deg) rotateX(${a}deg) translateZ(calc(var(--size)/2))">${combat ? medal(result(i + 1)) : ''}<b>${i + 1}</b></span>`).join('')}
 </span></span></span>`;
}
const tally = (dice: number[], delay: number) => {
  const n = (k: string) => dice.filter((d) => result(d) === k).length;
  return `<div class="tallies" style="--d:${delay}ms"><span class="tk">${medal('kill')}<b>${n('kill')}</b> Kill${n('kill') === 1 ? '' : 's'}</span><span class="tp">${medal('pain')}<b>${n('pain')}</b> Pain${n('pain') === 1 ? '' : 's'}</span></div>`;
};
/** The dice tray, drawn inline on the table (attack dice tumble first, then defence). */
export function tray(r: Roll, animate = false) {
  const late = Math.min(11, r.attack.length) * 38 + 650;
  if (animate) {
    rollSound(r.attack.length, 0, -.25);
    rollSound(r.defense.length, late, .25);
  }
  const side = (f: typeof r.attacker, dice: number[], label: string, base: number) =>
    `<section style="--c:${FACTIONS[f].color}"><h4>${label} · ${FACTIONS[f].name}</h4><div class="pool">${dice.map((d, i) => die(d, i, base)).join('') || '<span class="muted">No combat dice</span>'}</div>${tally(dice, base + Math.min(11, dice.length) * 38 + 800)}</section>`;
  return `<div class="trayIn${animate ? "" : " settled"}" data-seq="${r.sequence}"><div class="trayHd">Battle of ${AREAS[r.area].name} · 1–3 Miss · 4–5 Pain · 6 Kill</div>
    <div class="ranks">${side(r.attacker, r.attack, 'Attacker', 0)}${side(r.defender, r.defense, 'Defender', late)}</div></div>`;
}
/** Replay the last roll from the menu: the tray floats over the table for a few seconds. */
export function showRoll(r: Roll) {
  const el = document.createElement('div'); el.className = 'replayTray'; el.innerHTML = tray(r, true);
  el.onclick = () => el.remove(); document.body.append(el); setTimeout(() => el.remove(), 6000);
}
