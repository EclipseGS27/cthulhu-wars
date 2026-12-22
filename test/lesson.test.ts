// The High Priest lesson is scripted on the real rules: every step must stay reachable when the rules or the script change.
import { expect, it } from 'vitest';
import { activePrompt, apply, type Command } from '../src/engine/engine';
import { Tutorial, type View } from '../client/tutorial';

it('the High Priest lesson can be finished', () => {
  let s = Tutorial.start('priests'); const t = new Tutorial(0, 'priests'), v = (): View => ({ s, sel: null, picked: new Set(), moves: [] });
  const play = (f: 'GC' | 'CC', cmd: Command) => { const r = apply(s, f, cmd); if (!r.ok) throw new Error(`${f} ${cmd.type}: ${r.error}`); s = r.state; t.check(v()); };
  const rival = () => { for (let i = 0; i < 9 && activePrompt(s)!.faction === 'CC' && !t.reading; i++) play('CC', Tutorial.rival(s, 'priests')); };
  t.check(v()); t.next(); t.check(v());
  const mine: Command[] = [
    { type: 'recruit', area: 'SouthPacific', unit: 'HighPriest' },
    { type: 'move', moves: [{ unit: 'GC-HighPriest-1', to: 'IndianOcean' }, { unit: 'GC-Acolyte-3', to: 'IndianOcean' }] },
    { type: 'buildGate', area: 'IndianOcean' }, { type: 'oath' }, { type: 'summon', unit: 'Shoggoth', area: 'IndianOcean' }];
  for (const cmd of mine) { expect(t.allows(v(), cmd)).toBe(true); play('GC', cmd); if (cmd.type !== 'oath' && activePrompt(s)!.faction === 'GC' && s.turnState.mainDone) play('GC', { type: 'endTurn' }); rival(); }
  expect(t.last).toBe(true); expect(s.turn).toBe(1);
});

it('the main lesson can be finished', () => {
  let s = Tutorial.start(); const t = new Tutorial(), v = (): View => ({ s, sel: null, picked: new Set(), moves: [] }), seen: string[] = [];
  const play = (f: 'GC' | 'CC', cmd: Command) => { const r = apply(s, f, cmd); if (!r.ok) throw new Error(`${t.step.title}: ${f} ${cmd.type}: ${r.error}`); s = r.state; settle(); };
  const settle = () => { for (let i = 0; i < 9; i++) { t.check(v()); if (t.why) seen.push(t.why[0]); if (!t.reading || t.last) return; t.next(); } };
  settle();
  const spare = () => Object.values(s.units).filter((u) => u.faction === 'GC' && u.type === 'Acolyte' && u.loc === 'SouthPacific' && !s.gates.some((g) => g.controller === u.id)).at(-1)!.id;
  const answer = (): Command => {
    const p = activePrompt(s)!, book = () => ({ type: 'chooseSpellbook', spellbook: (['Dreams', 'Absorb', 'Regenerate', 'YhaNthlei', 'Devolve', 'Submerge'] as const).find((b) => !s.f.GC.spellbooks.includes(b))! }) as Command;
    if (p.kind === 'chooseSpellbook') return book();
    if (p.kind === 'ritual') return { type: 'ritual', perform: s.turn === 3 };
    if (p.kind === 'assign') return { type: 'assign', results: { [spare()]: ['pain'] } };
    if (p.kind === 'retreat') { return { type: 'retreat', dest: { [spare()]: 'SouthAmerica' } } as Command; }
    if (p.kind !== 'action') return s.battle!.preUsed.GC?.includes('devour') ? { type: 'preDone' } : { type: 'devour' };
    if (s.turnState.mainDone) return { type: 'endTurn' };
    return ({
      'March a Cultist': { type: 'move', moves: [{ unit: spare(), to: 'IndianOcean' }] }, 'Build a Gate': { type: 'buildGate', area: 'IndianOcean' }, 'Summon a guard': { type: 'summon', unit: 'Starspawn', area: 'SouthPacific' },
      'Capture the intruder': { type: 'capture', enemy: 'CC', area: 'SouthPacific' }, 'Awaken Cthulhu': { type: 'awaken', unit: 'Cthulhu', area: 'SouthPacific' }, 'They dare to attack': { type: 'battle', enemy: 'CC', area: 'SouthPacific' },
      'One march, two Areas': { type: 'move', moves: [{ unit: spare(), to: 'NorthPacific' }, { unit: 'GC-Starspawn-1', to: 'IndianOcean' }] }, 'The third Gate': { type: 'buildGate', area: 'NorthPacific' },
    } as Record<string, Command>)[t.step.title];
  };
  for (let i = 0; i < 90 && !t.last; i++) {
    const p = activePrompt(s)!;
    if (p.faction === 'CC') { const c = Tutorial.rival(s); t.note(s, c); play('CC', c); continue; }
    const cmd = answer(); expect([t.step.title, t.allows(v(), cmd)]).toEqual([t.step.title, true]); play('GC', cmd);
  }
  expect(t.last).toBe(true); expect(s.f.GC.spellbooks.length).toBe(5); expect(new Set(seen).size).toBe(7);
});
