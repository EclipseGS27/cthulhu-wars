import { describe, expect, it } from 'vitest';
import { activePrompt, apply, putBack } from '../src/engine/engine';
import { act, put, table } from './rules-helpers';

const open = () => { const s = table(['GC', 'CC', 'BG'], 'GC'); s.opts = { ...s.opts, manual: true, openPicks: true }; s.f.CC.power = 6; s.f.BG.power = 6; s.f.CC.reqsMet = []; return s; };
/** Great Cthulhu moves, and by then Crawling Chaos has met a requirement. */
const earned = () => { const s = open(); s.events.push({ faction: 'CC', req: 'CC_Capture' }); return act(s, 'GC', { type: 'summon', unit: 'DeepOne', area: s.gates.find((g) => g.controller?.startsWith('GC'))!.area }); };

describe('play on while somebody chooses a Spellbook', () => {
  it('the turn goes on, fights wait, and the choice can be made at any moment', () => {
    let s = earned(); expect(s.picks).toEqual([{ faction: 'CC', req: 'CC_Capture' }]); expect(activePrompt(s)).toMatchObject({ kind: 'action', faction: 'GC' });
    const n = apply(put(s, 'CC', 'Nightgaunt', s.gates[0].area) && s, 'GC', { type: 'battle', area: s.gates[0].area, enemy: 'CC' }); expect(n).toMatchObject({ ok: false }); expect((n as { error: string }).error).toMatch(/still choosing/);
    expect(apply(s, 'BG', { type: 'chooseSpellbook', spellbook: 'Frenzy' }).ok).toBe(false);
    s = act(s, 'CC', { type: 'chooseSpellbook', spellbook: 'Madness' }); expect(s.picks).toBeUndefined(); expect(s.f.CC.spellbooks).toEqual(['Madness']); expect(activePrompt(s)).toMatchObject({ kind: 'action', faction: 'GC' });
    s = putBack(s, 'CC', 'Madness', 'CC_Capture'); expect(s.f.CC.spellbooks).toEqual([]); expect(s.picks).toHaveLength(1);
  });
  it('the choice is due before that player\'s own turn', () => {
    const s = act(earned(), 'GC', { type: 'endTurn' }); expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'CC' }); expect(s.picks).toBeUndefined();
    expect(activePrompt(act(s, 'CC', { type: 'chooseSpellbook', spellbook: 'Madness' }))).toMatchObject({ kind: 'action', faction: 'CC' });
  });
  it('and before the Phase ends, even for someone without Power', () => {
    let s = earned(); s.f.CC.power = 0; s.f.BG.power = 0; s.f.GC.power = 0; s = act(s, 'GC', { type: 'endTurn' });
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'CC' }); expect(s.phase).toBe('action'); const t = s.turn;
    s = act(s, 'CC', { type: 'chooseSpellbook', spellbook: 'Madness' }); expect(s.turn).toBe(t + 1);
  });
  it('whoever earns one on their own turn may hand the turn over first', () => {
    let s = open(); s.f.GC.reqsMet = []; s.events.push({ faction: 'GC', req: 'GC_Kill1' }); s = act(s, 'GC', { type: 'summon', unit: 'DeepOne', area: s.gates.find((g) => g.controller?.startsWith('GC'))!.area });
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'GC' }); s = act(s, 'GC', { type: 'endTurn' }); expect(activePrompt(s)).toMatchObject({ kind: 'action', faction: 'CC' }); expect(s.picks).toMatchObject([{ faction: 'GC' }]);
  });
  it('without the option everything waits, as in the rulebook', () => { const s = open(); delete s.opts!.openPicks; s.events.push({ faction: 'CC', req: 'CC_Capture' }); const n = act(s, 'GC', { type: 'summon', unit: 'DeepOne', area: s.gates.find((g) => g.controller?.startsWith('GC'))!.area }); expect(activePrompt(n)).toMatchObject({ kind: 'chooseSpellbook', faction: 'CC' }); });
});
