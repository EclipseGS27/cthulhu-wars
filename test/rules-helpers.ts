import { expect } from 'vitest';
import { activePrompt, apply, createGame, type Command } from '../src/engine/engine';
import { FACTIONS, type FactionId, type SpellbookId, type UnitType } from '../src/engine/data';
import type { AreaId } from '../src/engine/map';
import type { GameState } from '../src/engine/types';
export const act = (s: GameState, f: FactionId, c: Command): GameState => { const r = apply(s, f, c); if (!r.ok) throw new Error(`${f} ${JSON.stringify(c)}: ${r.error}`); return r.state; };
export const ok = (s: GameState, f: FactionId, c: Command) => apply(s, f, c).ok;
export const err = (s: GameState, f: FactionId, c: Command) => { const r = apply(s, f, c); return r.ok ? '' : r.error; };
export const us = (s: GameState, f: FactionId, type?: string, loc?: string) => Object.values(s.units).filter((u) => u.faction === f && (!type || u.type === type) && (!loc || u.loc === loc));
export const put = (s: GameState, f: FactionId, type: UnitType, loc: string, n = 1) => { const l = us(s, f, type, 'pool').slice(0, n); expect(l.length).toBe(n); for (const u of l) u.loc = loc as never; return l[0]; };
export const learn = (s: GameState, f: FactionId, ...b: SpellbookId[]) => { s.f[f].spellbooks.push(...b); };
export const need = (s: GameState, f: FactionId, r: string) => { s.f[f].reqsMet = s.f[f].reqsMet.filter((x) => x !== r); };
export const top = (s: GameState) => activePrompt(s) as any;
export const turn = (s: GameState, f: FactionId) => { s.phase = 'action'; s.current = f; s.queue = [{ kind: 'action', faction: f }]; s.turnState = { mainDone: false, battled: [], acted: false, ended: false, chained: false, passion: false }; return s; };
export const mv = (s: GameState, ids: string[], to: AreaId): Command => ({ type: 'move', moves: ids.map((unit) => ({ unit, to })) });
export const doom = (s: GameState, order: FactionId[]) => { s.phase = 'doom'; s.turn = 3; s.current = null; s.doomSpecialsDone = false; const [a, ...r] = order; s.doomRitualQueue = r; s.queue = [{ kind: 'ritual', faction: a }]; return s; };
export function table(seats: FactionId[], t: FactionId, starts: Partial<Record<FactionId, AreaId>> = {}, opts = {}) {
  let s = createGame(seats, 3, opts);
  for (let p = top(s); p?.kind === 'setup'; p = top(s)) s = act(s, p.faction, { type: 'setup', area: starts[p.faction as FactionId] ?? p.areas[0] });
  if (top(s)?.kind === 'direction') s = act(s, s.first, { type: 'direction', dir: 1 });
  for (const f of seats) { s.f[f].reqsMet = FACTIONS[f].reqs.map((r) => r.id); s.f[f].power = 20; }
  return turn(s, t);
}
