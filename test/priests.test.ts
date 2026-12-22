import { describe, expect, it } from 'vitest';
import { activePrompt, apply, createGame, type Command } from '../src/engine/engine';
import type { FactionId } from '../src/engine/data';
import { MAPS, type AreaId } from '../src/engine/map';
import type { GameState } from '../src/engine/types';

const act = (s: GameState, f: FactionId, c: Command) => { const r = apply(s, f, c); if (!r.ok) throw new Error(`${f} ${c.type}: ${r.error}`); return r.state; };
const priest = (s: GameState, f: FactionId) => Object.values(s.units).find((u) => u.faction === f && u.type === 'HighPriest')!;
const home = (s: GameState, f: FactionId) => Object.values(s.units).find((u) => u.faction === f && u.type === 'Acolyte')!.loc as never;

describe('High Priests', () => {
  it('exist only when the option is on', () => {
    expect(Object.values(createGame(['GC', 'CC'], 1).units).some((u) => u.type === 'HighPriest')).toBe(false);
    expect(Object.values(createGame(['GC', 'CC'], 1, { highPriests: true }).units).filter((u) => u.type === 'HighPriest')).toHaveLength(2);
  });
  it('is Recruited for 3 Power, once', () => {
    const s = createGame(['GC', 'CC'], 1, { highPriests: true }), p = s.f.GC.power;
    const next = act(s, 'GC', { type: 'recruit', area: home(s, 'GC'), unit: 'HighPriest' });
    expect(next.f.GC.power).toBe(p - 3); expect(priest(next, 'GC').loc).toBe(home(s, 'GC'));
    const again = structuredClone(next); again.turnState.mainDone = false;
    expect(apply(again, 'GC', { type: 'recruit', area: home(s, 'GC'), unit: 'HighPriest' }).ok).toBe(false);
  });
  it('can swear the Oath on another player\'s turn', () => {
    const s = createGame(['GC', 'CC'], 1, { highPriests: true }), p = s.f.CC.power;
    priest(s, 'CC').loc = home(s, 'CC');
    expect(activePrompt(s)).toMatchObject({ kind: 'action', faction: 'GC' });
    const next = act(s, 'CC', { type: 'oath' });
    expect(next.f.CC.power).toBe(p + 2); expect(priest(next, 'CC').loc).toBe('pool');
    expect(activePrompt(next)).toMatchObject({ kind: 'action', faction: 'GC' });
    expect(apply(next, 'CC', { type: 'oath' }).ok).toBe(false);
  });
  it('gets a last chance before the Action phase ends', () => {
    const s = createGame(['GC', 'CC'], 1, { highPriests: true });
    priest(s, 'CC').loc = home(s, 'CC'); s.f.CC.power = 0;
    const end = act(s, 'GC', { type: 'pass' });
    expect(activePrompt(end)).toMatchObject({ kind: 'oath', faction: 'CC', when: 'lastAction' });
    expect(activePrompt(act(end, 'CC', { type: 'oath' }))).toMatchObject({ kind: 'action', faction: 'CC' });
    expect(act(end, 'CC', { type: 'oath', use: false }).turn).toBe(2);
  });
});

describe('two-player rules', () => {
  const game = () => createGame(['GC', 'CC'], 1, { duel: true });
  it('uses the 3-player map and the 4-player Ritual track', () => {
    const s = game(); expect(s.map).toBe('3p'); expect(s.ritual.track).toEqual(createGame(['GC', 'CC', 'BG', 'YS'], 1).ritual.track);
  });
  it('does not let a player pass while they have Power', () => expect(apply(game(), 'GC', { type: 'pass' }).ok).toBe(false));
  it('charges Decay to the player still acting', () => {
    const s = game(); s.f.CC.power = 0; const p = s.f.GC.power;
    const u = s.units['GC-Acolyte-2'], from = u.loc as AreaId;
    let n = act(s, 'GC', { type: 'move', moves: [{ unit: u.id, to: MAPS['3p'].adj[from]![0] }] });
    if (n.current === 'GC' && n.turnState.mainDone) n = act(n, 'GC', { type: 'endTurn' });
    expect(n.current).toBe('GC'); expect(n.decay).toBe(1); expect(n.f.GC.power).toBe(p - 2);
  });
  it('is ignored with three or more players', () => expect(createGame(['GC', 'CC', 'BG'], 1, { duel: true }).opts?.duel).toBe(false));
});
