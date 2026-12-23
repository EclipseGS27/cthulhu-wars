// Moments: reads the difference between two game states and plays sound, title cards and camera moves.
import { bookName, FACTIONS, UNIT_DEFS, type FactionId } from '../src/engine/data';
import { AREAS, isArea, type AreaId } from '../src/engine/map';
import type { GameState } from '../src/engine/types';
import { reduced } from './motion';
import { play, sting, duck } from './audio';
import { burst } from './juice';
import { added } from './shows';

export interface Stage { flyTo: (a: AreaId, zoom?: number) => void; punch: () => void; flare: (color: string) => void; rite?: () => boolean; omen?: (kind: 'ice' | 'curse' | 'beyond', a: AreaId, from?: AreaId) => void; gateAt: (a: AreaId) => { x: number; y: number }; marker: (f: FactionId) => HTMLElement | null; pip: (f: FactionId) => HTMLElement | null }

let cineTimer = 0, cineEnd = 0;
/** Milliseconds until the title card on screen has gone. */
/** Keep other announcements waiting this long. */
export const hold = (ms: number) => { cineEnd = performance.now() + ms; };
export const cineLeft = () => Math.max(0, cineEnd - performance.now());
export function titleCard(text: string, sub: string, color: string, kind = '') {
  let el = document.getElementById('cine');
  if (!el) { el = document.createElement('div'); el.id = 'cine'; el.setAttribute('aria-live', 'polite'); document.body.append(el); }
  el.className = kind;
  el.style.setProperty('--c', color);
  el.innerHTML = `<div class="veil"></div><div class="words"><h1>${text}</h1>${sub ? `<p>${sub}</p>` : ''}</div>`;
  void el.offsetWidth; el.classList.add('show');
  clearTimeout(cineTimer); cineEnd = performance.now() + (kind === 'doom' ? 3300 : kind === 'big' ? 2600 : 1700) + 250;
  cineTimer = window.setTimeout(() => el!.classList.remove('show'), kind === 'doom' ? 3300 : kind === 'big' ? 2600 : 1700);
}

export function moments(prev: GameState, cur: GameState, st: Stage) {
  const flyTo = st.flyTo;
  const was = prev.units, now = cur.units;
  let sound: Parameters<typeof play>[0] | null = null;
  const awakened: { f: FactionId; type: string; area: AreaId }[] = [];
  let summoned = 0, recruited = 0, moved = 0, removed = 0, captured = 0, submerged = 0; let risen: { f: FactionId; area: AreaId } | null = null;
  for (const id in now) {
    const a = was[id], b = now[id];
    if (!a || a.loc === b.loc) continue;
    const kind = UNIT_DEFS[b.type].kind;
    if (a.loc === 'pool' && isArea(b.loc)) {
      if (kind === 'goo') awakened.push({ f: b.faction, type: b.type, area: b.loc });
      else if (kind === 'monster') summoned++; else recruited++;
    } else if (a.loc === 'submerged' && isArea(b.loc)) { if (kind === 'goo') risen = { f: b.faction, area: b.loc }; }
    else if (isArea(a.loc) && isArea(b.loc)) moved++;
    else if (isArea(a.loc) && b.loc === 'pool') removed++;
    else if (b.loc === 'captured') captured++;
    else if (b.loc === 'submerged') submerged++;
  }
  const god = risen as { f: FactionId; area: AreaId } | null; // the water carries its own sounds, timed to scene.ts
  if (god) { play('submerge', .9); duck(-5, 3000); setTimeout(() => { play('wave', 1.2, undefined, .85); play('slam', .7, undefined, .75); titleCard('Cthulhu rises', `out of the deep in ${AREAS[god.area].name}`, FACTIONS[god.f].color, 'big'); }, reduced.matches ? 0 : 850); return; }
  if (submerged) { play('submerge'); play('whisper', .5); duck(-4, 3000); if (!reduced.matches) setTimeout(() => play('wave', .9, undefined, .9), 2500); }
  const newBooks = cur.seats.flatMap((f) => cur.f[f].spellbooks.filter((x) => !prev.f[f].spellbooks.includes(x)).map((x) => ({ f, x })));
  const ritual = added(prev.log, cur.log).some((l) => l.includes(' performs a Ritual of Annihilation'));

  if (cur.phase === 'over' && prev.phase !== 'over') {
    return; // the world ends on the board itself
  }
  if (awakened.length && st.rite?.()) return; // the board plays the awakening itself
  if (awakened.length) {
    const g = awakened[0];
    play('roar'); sting(g.f, 0.8); setTimeout(() => play('battle', 0.7), 120); duck(-4, 2600);
    flyTo(g.area, 0.7); st.punch(); st.flare(FACTIONS[g.f].color); // every candle on the table burns in the faction's colour
    titleCard(`${UNIT_DEFS[g.type as keyof typeof UNIT_DEFS].name} awakens`, AREAS[g.area].name, FACTIONS[g.f].color, 'big');
    return;
  }
  if (ritual) return; // shows.ts scores it, Gate by Gate
  if (newBooks.length) {
    play('book');
    const b = newBooks[0];
    setTimeout(() => burst(st.pip(b.f)), 350);
    if (cur.f[b.f].spellbooks.length === 6) { sting(b.f, .9); titleCard(`${FACTIONS[b.f].name} has all six Spellbooks`, 'It can now win the game, and its Battles are Unlimited', FACTIONS[b.f].color, 'big'); return; }
    titleCard(bookName(b.x), `${FACTIONS[b.f].name} learns a Spellbook · ${cur.f[b.f].spellbooks.length}/6`, FACTIONS[b.f].color);
    return;
  }
  // the new factions' own powers show on the board
  const said = cur.log.slice(prev.log.length), named = (x: string) => (Object.keys(AREAS) as AreaId[]).find((a) => AREAS[a].name === x), curse = said.map((l) => /^Dread Curse of Azathoth on (.+): rolled/.exec(l)).find(Boolean), door = said.map((l) => /^The Beyond One: .+ from (.+) to (.+)$/.exec(l)).find(Boolean);
  if (cur.iceAge && cur.iceAge !== prev.iceAge) { st.omen?.('ice', cur.iceAge); play('freeze'); play('gale', .6); return; }
  if (curse) { const a = named(curse[1]); if (a) st.omen?.('curse', a); play('curse', 1.1); play('chorus', .8); return; }
  if (door) { const a = named(door[2]); if (a) st.omen?.('beyond', a, named(door[1])); play('portal'); return; }
  if (cur.seats.some((f) => cur.f[f].hibernating && !prev.f[f].hibernating)) { play('snore'); return; }
  if (said.some((l) => /howl/i.test(l))) play('wendigo');
  if (cur.battle && !prev.battle) { sound = 'battle'; duck(-8, 6000); }
  else if (removed && (cur.battle || prev.battle)) sound = 'kill';
  else if (captured) sound = 'whisper';
  else if (cur.gates.length > prev.gates.length) sound = 'gate';
  else if (summoned) sound = 'summon';
  else if (recruited) sound = 'recruit';
  else if (moved && (cur.battle || prev.battle)) sound = 'pain';
  else if (moved) sound = 'move';
  else if (removed) sound = 'kill';
  if (cur.phase === 'doom' && prev.phase !== 'doom') {
    return; // phases.ts has just shown the scoring
  }
  else if (cur.turn !== prev.turn) sound = 'turn';
  if (sound) play(sound);
}
