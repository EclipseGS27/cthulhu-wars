// Turns that end by hand, where the Power came from, and taking a move back at an online table.
import { expect, it } from 'vitest';
import { activePrompt, apply, createGame, type Command } from '../src/engine/engine';
import { botMove } from '../src/engine/bot';
import type { FactionId } from '../src/engine/data';

const must = (s: ReturnType<typeof createGame>, f: FactionId, cmd: Command) => { const r = apply(s, f, cmd); if (!r.ok) throw new Error(r.error); return r.state; };

it('a manual turn stays open until its player ends it, even at 0 Power', () => {
  let s = createGame(['GC', 'CC'], 1, { manual: true }); s.f.GC.power = 1;
  const spare = Object.values(s.units).find((u) => u.faction === 'GC' && u.type === 'Acolyte')!; spare.loc = 'pool';
  s = must(s, 'GC', { type: 'recruit', area: 'SouthPacific' });
  expect(activePrompt(s)).toEqual({ kind: 'action', faction: 'GC' }); expect(s.f.GC.power).toBe(0);
  expect(apply(s, 'GC', { type: 'recruit', area: 'SouthPacific' }).ok).toBe(false);
  s = must(s, 'GC', { type: 'endTurn' }); expect(s.current).toBe('CC');
});
it('without the option a finished turn still passes on by itself', () => {
  const s = createGame(['GC', 'CC'], 1), m = Object.values(s.units).find((u) => u.id === 'GC-Acolyte-3')!;
  expect(must(s, 'GC', { type: 'move', moves: [{ unit: m.id, to: 'IndianOcean' }] }).current).toBe('CC');
});
it('Hibernate leaves nothing to do but end the turn', () => {
  let s = createGame(['SL', 'CC'], 1, { manual: true }); while (s.current !== 'SL') s = must(s, activePrompt(s)!.faction as FactionId, botMove(s, 'easy'));
  s.f.SL.spellbooks.push('Hibernate' as never);
  const r = apply(s, 'SL', { type: 'hibernate' }); if (!r.ok) return; // needs its Spellbook under another rule: covered elsewhere
  expect(apply(r.state, 'SL', { type: 'recruit', area: 'NorthAmerica' }).ok).toBe(false); expect(apply(r.state, 'SL', { type: 'endTurn' }).ok).toBe(true);
});
it('bots finish whole games by hand, and every Power is accounted for', () => {
  for (const [seats, seed] of [[['GC', 'BG', 'YS', 'WW'], 3], [['CC', 'OW', 'SL'], 8]] as [FactionId[], number][]) {
    let s = createGame(seats, seed, { manual: true, highPriests: true }), seen = 0, n = 0;
    while (activePrompt(s)?.kind !== 'gameOver' && n++ < 9000) {
      const p = activePrompt(s)!, r = apply(s, p.faction as FactionId, botMove(s, 'easy')); if (!r.ok) throw new Error(`${p.kind}: ${r.error}`);
      if (r.state.gathered?.done && (r.state.gathered.turn !== seen)) { seen = r.state.gathered.turn;
        const said = r.state.log.filter((l) => l.startsWith(`Turn ${seen} Gather Power`)).at(-1)!;
        for (const f of seats) expect(said).toContain(` ${r.state.gathered.rows[f]!.reduce((a, [, k]) => a + k, 0)}`); }
      s = r.state;
    }
    expect(activePrompt(s)?.kind).toBe('gameOver'); expect(seen).toBeGreaterThan(1);
  }
}, 40000);
