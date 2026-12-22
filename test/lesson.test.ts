// The High Priest lesson is scripted on the real rules: every step must stay reachable when the rules or the script change.
import { expect, it } from 'vitest';
import { activePrompt, apply, type Command } from '../src/engine/engine';
import { Tutorial, type View } from '../client/tutorial';

it('the High Priest lesson can be finished', () => {
  let s = Tutorial.start('priests'); const t = new Tutorial(0, 'priests'), v = (): View => ({ s, sel: null, picked: new Set(), moves: [] });
  const play = (f: 'GC' | 'CC', cmd: Command) => { const r = apply(s, f, cmd); if (!r.ok) throw new Error(`${f} ${cmd.type}: ${r.error}`); s = r.state; t.check(v()); };
  const rival = () => { for (let i = 0; i < 5 && activePrompt(s)!.faction === 'CC' && !t.reading; i++) play('CC', Tutorial.rival(s, 'priests')); };
  t.check(v()); t.next(); t.check(v());
  const mine: Command[] = [
    { type: 'recruit', area: 'SouthPacific', unit: 'HighPriest' },
    { type: 'move', moves: [{ unit: 'GC-HighPriest-1', to: 'IndianOcean' }, { unit: 'GC-Acolyte-3', to: 'IndianOcean' }] },
    { type: 'buildGate', area: 'IndianOcean' }, { type: 'oath' }, { type: 'summon', unit: 'Shoggoth', area: 'IndianOcean' }];
  for (const cmd of mine) { expect(t.allows(v(), cmd)).toBe(true); play('GC', cmd); rival(); }
  expect(t.last).toBe(true); expect(s.turn).toBe(1);
});
