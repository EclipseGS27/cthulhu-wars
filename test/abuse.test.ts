// Ways to break the game that a tester found in December 2026. Every one must stay refused or resolved.
import { describe, expect, it } from 'vitest';
import { activePrompt, apply, createGame, promotable, type Command } from '../src/engine/engine';
import { botMove } from '../src/engine/bot';
import type { FactionId } from '../src/engine/data';
import type { GameState } from '../src/engine/types';

type Any = any; // the point is to send what the types forbid
const start = (seats: FactionId[], opts = {}): Any => { let s: GameState = createGame(seats, 7, opts); for (let i = 0; i < 20 && activePrompt(s)!.kind !== 'action'; i++) { const p: Any = activePrompt(s); const r = apply(s, p.faction, (p.kind === 'setup' ? { type: 'setup', area: p.areas[0] } : p.kind === 'direction' ? { type: 'direction', dir: 1 } : p.kind === 'oath' ? { type: 'oath', use: false } : { type: 'skip' }) as Command); if (!r.ok) throw Error(r.error); s = r.state; } return s; };
const turn = (s: Any, f: FactionId) => { s.current = f; s.queue = [{ kind: 'action', faction: f }]; s.turnState = { mainDone: false, battled: [], acted: false, ended: false, chained: false, passion: false }; return s; };
const go = (s: Any, f: string, c: Any): Any => { const r = apply(s, f as FactionId, c); if (!r.ok) throw Error(r.error); return r.state; }, ok = (s: Any, f: string, c: Any) => apply(s, f as FactionId, c).ok;

describe('malformed commands', () => {
  it('are refused without an exception and without a change', () => {
    const s = start(['GC', 'CC', 'BG']), f = activePrompt(s)!.faction!, before = JSON.stringify(s);
    for (const c of [null, 7, 'pass', [], {}, { type: null }, { type: 'move' }, { type: 'move', moves: 'x' }, { type: 'move', moves: [null] }, { type: 'move', moves: Array(5000).fill({ unit: 'GC-Acolyte-1', to: 'Europe' }) }, { type: 'battle', area: 'Europe' }, { type: 'battle', area: '__proto__', enemy: 'CC' }, { type: 'recruit', area: 'Atlantis' }, { type: 'dreams', area: 'Europe' }, { type: 'nonsense', x: { y: 1 } }, { type: '__proto__' }, { type: 'move', moves: undefined }, { type: 'beyondOne', unit: 'GC-Acolyte-1' }]) expect(ok(s, f, c), JSON.stringify(c)?.slice(0, 60)).toBe(false);
    expect(JSON.stringify(s)).toBe(before);
  });
  it('one Unit cannot be named twice', () => {
    let s = turn(start(['GC', 'CC', 'BG']), 'GC'); s.f.GC.spellbooks = ['Absorb']; const a = s.units['CC-Acolyte-1'].loc; s.units['GC-Shoggoth-1'].loc = a; s.units['GC-DeepOne-1'].loc = a; s = go(s, 'GC', { type: 'battle', area: a, enemy: 'CC' });
    expect(ok(s, 'GC', { type: 'absorb', shoggoth: 'GC-Shoggoth-1', eat: Array(5).fill('GC-DeepOne-1') })).toBe(false); expect(ok(s, 'GC', { type: 'absorb', shoggoth: 'GC-Shoggoth-1', eat: ['GC-DeepOne-1'] })).toBe(true);
  });
  it('Battle results are Kills and Pains, nothing else', () => {
    let s = turn(start(['GC', 'CC', 'BG']), 'GC'); const a = s.units['CC-Acolyte-1'].loc; s.units['GC-DeepOne-1'].loc = a; s.units['GC-DeepOne-2'].loc = a; s.diceQueue = [6, 1]; s = go(s, 'GC', { type: 'battle', area: a, enemy: 'CC' });
    expect(ok(s, 'CC', { type: 'assign', results: { 'CC-Acolyte-1': ['kill'], 'CC-Acolyte-2': ['x'] } })).toBe(false);
  });
  it('Dread Curse shares carry no smuggled prompt', () => {
    let s = turn(start(['OW', 'CC', 'BG']), 'OW'); s.f.OW.spellbooks = ['DreadCurse']; const a = s.units['CC-Acolyte-1'].loc; s.units['BG-Ghoul-1'].loc = a; s.units['OW-Abomination-1'].loc = s.units['OW-Acolyte-1'].loc; s.diceQueue = [6]; s = go(s, 'OW', { type: 'dreadCurse', area: a });
    expect(ok(s, 'OW', { type: 'curseSplit', split: { CC: { kills: 1, pains: 0, kind: 'chooseSpellbook', faction: 'OW' } } })).toBe(false); expect(activePrompt(go(s, 'OW', { type: 'curseSplit', split: { CC: { kills: 1, pains: 0 } } }))!.kind).toBe('curseSuffer');
  });
});

describe('states nobody could leave', () => {
  it('Dragon Ascending at 0 Power does not leave an Action nobody can take', () => {
    let s = turn(start(['OW', 'WW', 'BG']), 'OW'); s.f.OW.spellbooks = ['DragonAscending']; s.f.BG.power = 0;
    s = go(s, 'WW', { type: 'takeSpellbook' }); s = go(s, 'OW', { type: 'dragonAscending', faction: 'BG' }); s = go(s, 'WW', { type: 'chooseSpellbook', spellbook: 'Howl' }); expect(activePrompt(s)!.faction).toBe('WW');
  });
  it('Dragon Ascending waits while Power is being pledged or paid', () => {
    let s = turn(start(['CC', 'OW', 'GC', 'BG']), 'CC'); s.f.OW.spellbooks = ['DragonAscending']; s.f.CC.spellbooks = ['ThousandForms']; s.units['CC-Nyarlathotep-1'].loc = s.units['CC-Acolyte-1'].loc; s.f.CC.power = 9; s.f.OW.power = 8; s.f.GC.power = 5; s.f.BG.power = 0; s.first = 'CC'; s.direction = 1; s.diceQueue = [6];
    s = go(s, 'CC', { type: 'thousandForms' }); s = go(s, 'OW', { type: 'pledge', amount: 5 }); expect(ok(s, 'OW', { type: 'dragonAscending', faction: 'BG' })).toBe(false);
  });
  it('a hibernating faction takes no Action after a declined Oath', () => {
    let s = turn(start(['WW', 'CC', 'BG'], { highPriests: true }), 'WW'); s.f.CC.power = s.f.BG.power = 0; s.units['BG-HighPriest-1'].loc = s.units['BG-Acolyte-1'].loc; s.f.WW.power = 5; s = go(s, 'WW', { type: 'hibernate' }); s = go(s, 'BG', { type: 'oath', use: false }); expect(s.turn).toBe(2);
  });
  it('with two players a faction with nothing left may pass, and the bot does', () => {
    const s = turn(start(['GC', 'CC'], { duel: true }), 'GC'); expect(ok(s, 'GC', { type: 'pass' })).toBe(false);
    for (const u of Object.values(s.units) as Any[]) if (u.faction === 'GC' && u.type === 'Acolyte') { for (const g of s.gates) if (g.controller === u.id) g.controller = null; u.loc = 'captured'; u.capturedBy = 'CC'; }
    s.f.GC.power = 4; expect(ok(s, 'GC', botMove(s, 'hard', () => .5))).toBe(true);
  });
  it('a Windwalker bot chooses a Unit that may still retreat after Eternal', () => {
    let s = turn(start(['BG', 'WW', 'CC']), 'BG'); s.f.BG.spellbooks = ['Necrophagy']; s.f.WW.awakened = { RhanTegoth: true, Ithaqua: true }; const a = s.f.WW.start; for (const u of Object.values(s.units) as Any[]) if (u.faction === 'WW' && u.loc === a) u.loc = 'pool'; s.gates = s.gates.filter((g: Any) => g.area !== a);
    for (const id of ['WW-RhanTegoth-1', 'WW-Ithaqua-1', 'BG-DarkYoung-1']) s.units[id].loc = a; s.units['BG-Ghoul-1'].loc = 'Africa'; s.f.WW.power = 3; s.f.BG.power = 5; s.diceQueue = [4, ...Array(12).fill(1)]; s = go(s, 'BG', { type: 'battle', area: a, enemy: 'WW' });
    for (let i = 0; i < 14 && s.battle; i++) { const p: Any = activePrompt(s); s = go(s, p.faction, p.kind === 'necrophagy' ? { type: 'necrophagy', ghouls: ['BG-Ghoul-1'] } : p.kind === 'assign' ? { type: 'assign', results: { 'WW-RhanTegoth-1': ['pain'] } } : p.kind === 'eternal' ? { type: 'eternal', pay: true } : botMove(s, 'hard', () => .5)); } expect(s.battle).toBeFalsy();
  });
  it('a Mutant that died in the Battle is not promoted when it is born again', () => {
    let s = turn(start(['OW', 'CC', 'BG']), 'OW'); s.f.OW.spellbooks = ['MillionFavoredOnes']; const a = s.units['CC-Acolyte-1'].loc; for (const id of ['OW-Mutant-1', 'OW-Acolyte-2']) s.units[id].loc = a; s.units['CC-FlyingPolyp-1'].loc = a; s.diceQueue = [1, 6];
    s = go(s, 'OW', { type: 'battle', area: a, enemy: 'CC' }); s = go(s, 'OW', { type: 'assign', results: { 'OW-Mutant-1': ['kill'] } }); s = go(s, 'OW', { type: 'promote', unit: 'OW-Acolyte-2' }); expect(promotable(s)).toHaveLength(0);
  });
});
