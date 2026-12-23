// Every lesson is scripted on the real rules, so each step must stay reachable when the rules or the script change.
import { expect, it } from 'vitest';
import { activePrompt, apply, type Command } from '../src/engine/engine';
import { botMove } from '../src/engine/bot';
import { LESSONS, PRIEST_LESSON, Tutorial, type Course, type View } from '../client/tutorial';

function run(course: Course, moves: (s: View['s']) => Command[]) {
  let s = Tutorial.start(course); const t = new Tutorial(course), v = (): View => ({ s, sel: null, picked: new Set(), moves: [] }), said: string[] = [];
  const settle = () => { for (let i = 0; i < 9; i++) { t.check(v()); const c = t.card(v()); if (c?.say) said.push(c.say); if (t.over || !c?.next) return; t.next(); } };
  const play = (f: 'GC' | 'CC', cmd: Command) => { const r = apply(s, f, cmd); if (!r.ok) throw new Error(`${course} ${t.index}: ${f} ${cmd.type}: ${r.error}`); s = r.state; settle(); };
  settle(); const queue = moves(s);
  for (let i = 0; i < 80 && !t.over && s.phase !== 'over'; i++) {
    const p = activePrompt(s)!;
    if (p.faction === 'CC' && !t.reading) { const c = Tutorial.rival(s, course); t.note(s, c); play('CC', c); continue; }
    const cmd: Command = p.faction === 'GC' && s.turnState.mainDone && p.kind === 'action' ? { type: 'endTurn' } : queue.shift()!;
    expect([course, t.index, !!t.card(v())?.goal]).toEqual([course, t.index, true]); // there is always something on the panel to do
    expect([course, t.index, cmd?.type, t.allows(v(), cmd)]).toEqual([course, t.index, cmd?.type, true]); play('GC', cmd);
  }
  t.check(v()); expect([course, t.over, queue.length]).toEqual([course, true, 0]);
  return { s, said };
}
const spare = (s: View['s']) => Object.values(s.units).filter((u) => u.faction === 'GC' && u.type === 'Acolyte' && u.loc === 'SouthPacific' && !s.gates.some((g) => g.controller === u.id)).at(-1)!.id;
const book = (spellbook: string) => ({ type: 'chooseSpellbook', spellbook }) as Command;

it('The First Gate', () => {
  const { s, said } = run('gate', (s) => [{ type: 'move', moves: [{ unit: spare(s), to: 'IndianOcean' }] }, { type: 'buildGate', area: 'IndianOcean' }, { type: 'summon', unit: 'Starspawn', area: 'SouthPacific' }, { type: 'capture', enemy: 'CC', area: 'SouthPacific' }]);
  expect(s.turn).toBe(2); expect(s.f.GC.power).toBe(11); expect(said.join()).toContain('into your waters');
});
it('The Sleeper Wakes', () => {
  const { s } = run('awaken', () => [book('Submerge'), { type: 'awaken', unit: 'Cthulhu', area: 'SouthPacific' }, book('Devolve')]);
  expect(s.f.GC.awakened.Cthulhu).toBe(true);
});
it('Blood in the Water', () => {
  const { s } = run('battle', (s) => [{ type: 'battle', enemy: 'CC', area: 'SouthPacific' }, { type: 'devour' }, { type: 'assign', results: { [spare(s)]: ['pain'] } }, { type: 'retreat', dest: { [spare(s)]: 'SouthAmerica' } } as Command, book('Devolve'), book('Submerge')]);
  expect(s.f.GC.spellbooks).toHaveLength(4);
});
it('Annihilation, and refuses a march that leaves too little for the Gate', () => {
  const { s } = run('ritual', (s) => [{ type: 'ritual', perform: true }, { type: 'move', moves: [{ unit: spare(s), to: 'NorthPacific' }, { unit: 'GC-Starspawn-1', to: 'IndianOcean' }] }, { type: 'buildGate', area: 'NorthPacific' }, book('Devolve')]);
  expect(s.f.GC.spellbooks).toHaveLength(5);
  let g = Tutorial.start('ritual'); const t = new Tutorial('ritual'), v = () => ({ s: g, sel: null, picked: new Set<string>(), moves: [] }), go = (f: 'GC' | 'CC', c: Command) => { const r = apply(g, f, c); if (!r.ok) throw new Error(r.error); g = r.state; t.check(v()); };
  t.check(v()); t.next(); t.check(v()); go('GC', { type: 'ritual', perform: true }); while (activePrompt(g)!.faction === 'CC') go('CC', Tutorial.rival(g, 'ritual'));
  const ids = Object.values(g.units).filter((u) => u.faction === 'GC' && u.loc === 'SouthPacific' && !g.gates.some((x) => x.controller === u.id)).slice(0, 3);
  expect(t.allows(v(), { type: 'move', moves: ids.map((u) => ({ unit: u.id, to: 'NorthPacific' })) })).toContain('Keep 3 Power');
});
it('The Last Night is lost without the Gate and won with it', () => {
  const { s } = run('end', () => [{ type: 'capture', enemy: 'CC', area: 'SouthAtlantic' }, { type: 'controlGate', area: 'SouthAtlantic' }, { type: 'recruit', area: 'SouthPacific' }, { type: 'ritual', perform: true }, book('Submerge')]);
  expect(s.winners).toEqual(['GC']);
  let t = Tutorial.start('end'); // the same night, but the Power is wasted
  const go = (f: 'GC' | 'CC', c: Command) => { const r = apply(t, f, c); if (!r.ok) throw new Error(r.error); t = r.state; };
  go('GC', { type: 'pass' }); for (let i = 0; i < 9 && t.phase !== 'over'; i++) { const p = activePrompt(t)!; if (t.turn === 8 && t.phase === 'action') break; go(p.faction as 'GC', p.kind === 'ritual' ? { type: 'ritual', perform: p.faction === 'GC' } : p.kind === 'chooseSpellbook' ? book('Submerge') : Tutorial.rival(t, 'end')); }
  expect(t.f.CC.doom).toBeGreaterThan(t.f.GC.doom - 1);
});
it('The High Priest', () => {
  run('priests', () => [{ type: 'recruit', area: 'SouthPacific', unit: 'HighPriest' }, { type: 'move', moves: [{ unit: 'GC-HighPriest-1', to: 'IndianOcean' }, { unit: 'GC-Acolyte-3', to: 'IndianOcean' }] }, { type: 'buildGate', area: 'IndianOcean' }, { type: 'oath' }, { type: 'summon', unit: 'Shoggoth', area: 'IndianOcean' }]);
});
it('The Test Round lets the player do anything, and ends with the turn', () => {
  let s = Tutorial.start('free'); const t = new Tutorial('free'), v = (): View => ({ s, sel: null, picked: new Set(), moves: [] }); t.check(v()); t.next(); t.check(v());
  for (let i = 0; i < 90 && s.turn < 2; i++) {
    const f = activePrompt(s)!.faction as 'GC' | 'CC', cmd = f === 'CC' ? Tutorial.rival(s, 'free') : botMove(s, 'hard', () => 0); if (f === 'CC') t.note(s, cmd); else expect(t.allows(v(), cmd)).toBe(true);
    const r = apply(s, f, cmd); if (!r.ok) throw new Error(r.error); s = r.state; t.check(v());
  }
  expect(s.turn).toBe(2); expect(t.card(v())?.next).toBeTruthy(); t.next(); expect(t.over).toBe(true);
});
it('the first lesson says who you are, how you win and why it is fun before any rule', () => { const [a, b] = LESSONS[0].steps; expect(a.intro?.win).toContain('Spellbooks'); expect(a.goal ?? b.goal).toBeUndefined(); });
it('speaks briefly', () => {
  const words = (x: string) => x.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
  for (const l of [...LESSONS, PRIEST_LESSON]) for (const st of l.steps) { expect([st.say, words(st.say) <= 36]).toEqual([st.say, true]); for (const [q, a] of st.ask ?? []) expect([q, words(a) <= 36]).toEqual([q, true]); }
});
