import { describe, expect, it } from 'vitest';
import { activePrompt, apply, combatOf, createGame, gateCount, preOptions, promotable, ritualCostFor, summonCost, type Command } from '../src/engine/engine';
import { FACTIONS, UNIT_DEFS, type FactionId, type SpellbookId, type UnitType } from '../src/engine/data';
import { isArea, MAPS, type AreaId } from '../src/engine/map';
import type { GameState, Unit } from '../src/engine/types';

const act = (s: GameState, f: FactionId, c: Command): GameState => { const r = apply(s, f, c); if (!r.ok) throw new Error(`${f} ${JSON.stringify(c)}: ${r.error}`); return r.state; };
const err = (s: GameState, f: FactionId, c: Command) => { const r = apply(s, f, c); return r.ok ? '' : r.error; };
const units = (s: GameState, f: FactionId, type?: string, loc?: string) => Object.values(s.units).filter((u) => u.faction === f && (!type || u.type === type) && (!loc || u.loc === loc));
const put = (s: GameState, f: FactionId, type: UnitType, loc: AreaId, n = 1) => { const us = units(s, f, type, 'pool').slice(0, n); expect(us.length).toBe(n); for (const u of us) u.loc = loc; return us[0]; };
const learn = (s: GameState, f: FactionId, ...b: SpellbookId[]) => { s.f[f].spellbooks.push(...b); };
/** Requirements out of the way, so that only the ability under test asks questions. */
const quiet = (s: GameState) => { for (const f of s.seats) s.f[f].reqsMet = FACTIONS[f].reqs.map((r) => r.id); return s; };
/** Seat the factions, choose the starts, and give `turn` the Action. */
function table(seats: FactionId[], turn: FactionId, starts: Partial<Record<FactionId, AreaId>> = {}, opts = {}) {
  let s = createGame(seats, 3, opts);
  for (let p = activePrompt(s); p?.kind === 'setup'; p = activePrompt(s)) s = act(s, p.faction, { type: 'setup', area: starts[p.faction] ?? p.areas[0] });
  if (activePrompt(s)?.kind === 'direction') s = act(s, s.first, { type: 'direction', dir: 1 });
  quiet(s); s.current = turn; s.queue = [{ kind: 'action', faction: turn }]; for (const f of seats) s.f[f].power = 20;
  return s;
}
const kindOf = (s: GameState) => activePrompt(s)?.kind;

describe('starting places', () => {
  it('Windwalker picks a pole, then Opener any empty Area; Sleeper is at home in North America', () => {
    let s = createGame(['OW', 'WW', 'SL', 'GC'], 1);
    expect(activePrompt(s)).toMatchObject({ kind: 'setup', faction: 'WW', areas: ['ArcticOcean', 'Antarctica'] });
    s = act(s, 'WW', { type: 'setup', area: 'Antarctica' });
    const p = activePrompt(s)!; if (p.kind !== 'setup') throw Error();
    expect(p.faction).toBe('OW'); expect(p.areas).not.toContain('Antarctica'); expect(p.areas).not.toContain('NorthAmerica'); expect(p.areas).toContain('ArcticOcean');
    s = act(s, 'OW', { type: 'setup', area: 'Europe' });
    for (const f of s.seats) { expect(s.f[f].power).toBe(8); expect(gateCount(s, f)).toBe(1); }
    expect(units(s, 'SL', 'Acolyte', 'NorthAmerica')).toHaveLength(6);
  });
  it('Windwalker is never the first First Player', () => { expect(createGame(['WW', 'YS'], 1).first).toBe('YS'); });
});

describe('Opener of the Way', () => {
  it('The Beyond One carries the Gate and its controller, unless an enemy Great Old One is there', () => {
    const s = table(['OW', 'YS'], 'OW', { OW: 'Australia' });
    const a = put(s, 'OW', 'Abomination', 'Europe');
    const n = act(s, 'OW', { type: 'beyondOne', unit: a.id, to: 'SouthAmerica' });
    expect(n.gates.find((g) => g.area === 'SouthAmerica')?.controller).toBe('YS-Acolyte-1');
    expect(n.units['YS-Acolyte-1'].loc).toBe('SouthAmerica'); expect(n.units['YS-Acolyte-2'].loc).toBe('Europe');
    expect(err(s, 'OW', { type: 'beyondOne', unit: a.id, to: 'Australia' })).toMatch(/without a Gate/);
    const m = put(s, 'OW', 'Mutant', 'Europe'); expect(err(s, 'OW', { type: 'beyondOne', unit: m.id, to: 'SouthAmerica' })).toMatch(/Cost of 3/);
    put(s, 'YS', 'KingInYellow', 'Europe'); expect(err(s, 'OW', { type: 'beyondOne', unit: a.id, to: 'SouthAmerica' })).toMatch(/enemy Great Old One/);
  });
  it('Yog-Sothoth replaces a Spawn, is a Gate for Power, Doom and Summoning, and shares an Area with another Gate', () => {
    const s = table(['OW', 'GC'], 'OW', { OW: 'Europe' }); put(s, 'OW', 'SpawnOfYog', 'IndianOcean');
    const n = act(s, 'OW', { type: 'awaken', unit: 'YogSothoth', area: 'IndianOcean' });
    expect(n.f.OW.power).toBe(14); expect(units(n, 'OW', 'SpawnOfYog', 'pool')).toHaveLength(2); expect(gateCount(n, 'OW')).toBe(2);
    expect(combatOf(n, 'OW', 'IndianOcean', 'GC')).toBe(0); put(n, 'GC', 'Cthulhu', 'SouthPacific'); expect(combatOf(n, 'OW', 'IndianOcean', 'GC')).toBe(2);
    n.current = 'OW'; n.queue = [{ kind: 'action', faction: 'OW' }]; n.turnState.mainDone = false; n.turnState.ended = false;
    expect(act(n, 'OW', { type: 'summon', unit: 'Mutant', area: 'IndianOcean' }).f.OW.power).toBe(12);
    const c = units(n, 'OW', 'Acolyte', 'Europe')[1]; c.loc = 'IndianOcean'; expect(act(n, 'OW', { type: 'buildGate', area: 'IndianOcean' }).gates.some((g) => g.area === 'IndianOcean')).toBe(true);
  });
  it('They Break Through: Summon at enemy and abandoned Gates', () => {
    const s = table(['OW', 'GC'], 'OW'); expect(apply(s, 'OW', { type: 'summon', unit: 'Mutant', area: 'SouthPacific' }).ok).toBe(false);
    learn(s, 'OW', 'TheyBreakThrough'); expect(apply(s, 'OW', { type: 'summon', unit: 'Mutant', area: 'SouthPacific' }).ok).toBe(true);
    expect(apply(s, 'OW', { type: 'summon', unit: 'Mutant', area: 'Asia' as AreaId }).ok).toBe(false);
  });
  it('Dread Curse: Opener shares out results, victims choose who, Opener chooses where', () => {
    let s = table(['OW', 'GC', 'CC'], 'OW', { OW: 'Europe' }); learn(s, 'OW', 'DreadCurse'); put(s, 'OW', 'Abomination', 'Europe', 3);
    for (const u of units(s, 'CC', 'Acolyte').slice(1, 3)) u.loc = 'SouthPacific';
    s.diceQueue = [6, 4, 5]; s = act(s, 'OW', { type: 'dreadCurse', area: 'SouthPacific' });
    expect(kindOf(s)).toBe('curseSplit'); expect(s.f.OW.power).toBe(18);
    expect(err(s, 'OW', { type: 'curseSplit', split: { GC: { kills: 1, pains: 0 } } })).toMatch(/share out/);
    s = act(s, 'OW', { type: 'curseSplit', split: { GC: { kills: 0, pains: 1 }, CC: { kills: 1, pains: 1 } } });
    s = act(s, 'GC', { type: 'suffer', kills: [], pains: ['GC-Acolyte-6'] });
    const [a, b] = units(s, 'CC', 'Acolyte', 'SouthPacific'); s = act(s, 'CC', { type: 'suffer', kills: [a.id], pains: [b.id] });
    expect(activePrompt(s)).toMatchObject({ kind: 'curseRetreat', faction: 'OW' });
    s = act(s, 'OW', { type: 'retreat', dest: { 'GC-Acolyte-6': 'Antarctica', [b.id]: 'Australia' } });
    expect(s.units[a.id].loc).toBe('pool'); expect(s.units[b.id].loc).toBe('Australia'); expect(s.curse).toBeNull();
  });
  it('Channel Power rerolls every miss, again and again', () => {
    let s = table(['OW', 'GC'], 'OW', { OW: 'Europe' }); learn(s, 'OW', 'ChannelPower'); put(s, 'OW', 'Abomination', 'SouthPacific');
    s.diceQueue = [1, 6, 2, 3]; s = act(s, 'OW', { type: 'battle', area: 'SouthPacific', enemy: 'GC' });
    expect(activePrompt(s)).toMatchObject({ kind: 'channel', misses: 1 });
    s = act(s, 'OW', { type: 'channel', use: true }); expect(s.battle!.rolls.A).toEqual([2, 6]); s = act(s, 'OW', { type: 'channel', use: true });
    expect(s.f.OW.power).toBe(17); s = act(s, 'OW', { type: 'channel', use: false }); expect(s.battle!.results.D).toEqual({ kills: 1, pains: 0 });
  });
  it('Million Favored Ones promotes survivors once each, and a Spawn shatters into every Mutant in the Pool', () => {
    let s = table(['OW', 'GC'], 'OW', { OW: 'Europe' }); learn(s, 'OW', 'MillionFavoredOnes');
    const m = put(s, 'OW', 'Mutant', 'SouthPacific'), sp = put(s, 'OW', 'SpawnOfYog', 'SouthPacific'), ab = put(s, 'OW', 'Abomination', 'Antarctica');
    s.diceQueue = [1, 1, 1, 1]; s = act(s, 'OW', { type: 'battle', area: 'SouthPacific', enemy: 'GC' });
    expect(promotable(s).map((u) => u.id).sort()).toEqual([m.id, sp.id].sort()); // the Abomination elsewhere did not fight
    s = act(s, 'OW', { type: 'promote', unit: m.id }); expect(units(s, 'OW', 'Abomination', 'SouthPacific')).toHaveLength(1);
    s = act(s, 'OW', { type: 'promote', unit: sp.id }); expect(units(s, 'OW', 'Mutant', 'SouthPacific')).toHaveLength(4);
    expect(s.battle).toBeNull(); expect(s.units[ab.id].loc).toBe('Antarctica');
  });
  it('Dragon Ascending works once, even at 0 Power on another turn; Dragon Descending doubles a Ritual', () => {
    const s = table(['OW', 'GC'], 'GC'); learn(s, 'OW', 'DragonAscending', 'DragonDescending'); s.f.OW.power = 0; s.f.GC.power = 13;
    const n = act(s, 'OW', { type: 'dragonAscending', faction: 'GC' }); expect(n.f.OW.power).toBe(13); expect(err(n, 'OW', { type: 'dragonAscending', faction: 'GC' })).toMatch(/unused/);
    s.phase = 'doom'; s.f.OW.power = 9; s.queue = [{ kind: 'ritual', faction: 'OW' }]; const d = s.f.OW.doom;
    expect(act(s, 'OW', { type: 'ritual', perform: true, descend: true }).f.OW.doom).toBe(d + 2);
  });
  it('losing a Unit in Battle earns a Spellbook; ten Gates are enough with three players', () => {
    let s = table(['OW', 'GC'], 'GC', { OW: 'Europe' }); s.f.OW.reqsMet = s.f.OW.reqsMet.filter((r) => r !== 'OW_LoseUnit'); put(s, 'GC', 'Starspawn', 'Europe');
    s.diceQueue = [6, 1, 1]; s = act(s, 'GC', { type: 'battle', area: 'Europe', enemy: 'OW' }); s = act(s, 'OW', { type: 'assign', results: { 'OW-Acolyte-6': ['kill'] } });
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'OW', req: 'OW_LoseUnit' });
  });
});

it('Dragon Ascending down to 0 Power on your own turn ends the turn', () => {
  const s = table(['OW', 'GC', 'CC'], 'OW'); learn(s, 'OW', 'DragonAscending'); s.f.GC.power = 0;
  expect(activePrompt(act(s, 'OW', { type: 'dragonAscending', faction: 'GC' }))).toMatchObject({ kind: 'action', faction: 'CC' });
});

describe('Sleeper', () => {
  it('Formless Spawn and Tsathoggua count each other; Tsathoggua matches the enemy\'s Power, at least 2', () => {
    const s = table(['SL', 'GC'], 'SL'); put(s, 'SL', 'FormlessSpawn', 'Europe', 2); expect(combatOf(s, 'SL', 'Europe', 'GC')).toBe(4);
    put(s, 'SL', 'Tsathoggua', 'SouthAmerica'); expect(combatOf(s, 'SL', 'Europe', 'GC')).toBe(6); expect(combatOf(s, 'SL', 'SouthAmerica', 'GC')).toBe(20);
    s.f.GC.power = 0; expect(combatOf(s, 'SL', 'SouthAmerica', 'GC')).toBe(2);
  });
  it('bargains cost 3 and each earns its own Spellbook', () => {
    const s = table(['SL', 'GC', 'CC'], 'SL'); s.f.SL.reqsMet = []; s.f.CC.power = 0;
    const a = act(s, 'SL', { type: 'bargain', which: 'drain1' }); expect([a.f.SL.power, a.f.GC.power, a.f.CC.power]).toEqual([17, 19, 0]); expect(activePrompt(a)).toMatchObject({ req: 'SL_Drain1' });
    expect(act(s, 'SL', { type: 'bargain', which: 'give3', faction: 'CC' }).f.CC.power).toBe(3); expect(act(s, 'SL', { type: 'bargain', which: 'give1' }).f.CC.power).toBe(1);
  });
  it('Burrow refunds 1 Power when 2 or more were spent moving', () => {
    const s = table(['SL', 'GC'], 'SL'); learn(s, 'SL', 'Burrow'); const mv = (n: number): Command => ({ type: 'move', moves: units(s, 'SL', 'Acolyte').slice(0, n).map((u) => ({ unit: u.id, to: 'SouthAmerica' as AreaId })) });
    expect(act(s, 'SL', mv(1)).f.SL.power).toBe(19); expect(act(s, 'SL', mv(3)).f.SL.power).toBe(18);
  });
  it('Cursed Slumber: the Gate leaves the map, still counts, and comes back anywhere without a Gate', () => {
    let s = table(['SL', 'GC'], 'SL'); learn(s, 'SL', 'CursedSlumber'); s = act(s, 'SL', { type: 'cursedSlumber', area: 'NorthAmerica' });
    expect(s.gates.some((g) => g.area === 'NorthAmerica')).toBe(false); expect(gateCount(s, 'SL')).toBe(1); expect(s.units['SL-Acolyte-1'].loc).toBe('slumber');
    s.current = 'SL'; s.queue = [{ kind: 'action', faction: 'SL' }]; s.turnState.mainDone = false; s.turnState.ended = false;
    expect(err(s, 'SL', { type: 'wakeSlumber', area: 'SouthPacific' })).toMatch(/without a Gate/); s = act(s, 'SL', { type: 'wakeSlumber', area: 'Arabia' });
    expect(s.gates.find((g) => g.area === 'Arabia')?.controller).toBe('SL-Acolyte-1'); expect(s.units['SL-Acolyte-1'].loc).toBe('Arabia');
  });
  it('Capture Monster takes a Monster from a side without a Great Old One', () => {
    let s = table(['SL', 'GC'], 'SL'); learn(s, 'SL', 'CaptureMonster'); put(s, 'SL', 'Tsathoggua', 'SouthPacific'); const d = put(s, 'GC', 'DeepOne', 'SouthPacific');
    const g = structuredClone(s); put(g, 'GC', 'Cthulhu', 'SouthPacific'); expect(err(g, 'SL', { type: 'captureMonster', area: 'SouthPacific', enemy: 'GC' })).toMatch(/protects/);
    s = act(s, 'SL', { type: 'captureMonster', area: 'SouthPacific', enemy: 'GC' }); s = act(s, 'GC', { type: 'chooseCaptive', unit: d.id }); expect(s.units[d.id]).toMatchObject({ loc: 'captured', capturedBy: 'SL' });
  });
  it('Demand Sacrifice: the enemy pays an Elder Sign or its Kills become Pains, wherever Tsathoggua is', () => {
    let s = table(['SL', 'GC'], 'GC'); learn(s, 'SL', 'DemandSacrifice'); put(s, 'SL', 'Tsathoggua', 'Europe'); put(s, 'GC', 'Starspawn', 'NorthAmerica');
    s = act(s, 'GC', { type: 'battle', area: 'NorthAmerica', enemy: 'SL' }); expect(activePrompt(s)).toMatchObject({ kind: 'demand', faction: 'GC' });
    expect(act(s, 'GC', { type: 'demand', choice: 'elder' }).f.SL.elderSigns).toHaveLength(1);
    s.diceQueue = [6, 6, 1]; expect(act(s, 'GC', { type: 'demand', choice: 'mercy' }).battle!.results.D).toEqual({ kills: 0, pains: 2 });
  });
  it('Energy Nexus: one Action from the Area first, even in someone else\'s Battle', () => {
    let s = table(['SL', 'GC', 'CC'], 'GC'); learn(s, 'SL', 'EnergyNexus'); put(s, 'SL', 'Wizard', 'Asia'); put(s, 'GC', 'Starspawn', 'Asia'); s.f.SL.power = 1;
    s = act(s, 'GC', { type: 'battle', area: 'Asia', enemy: 'CC' }); expect(activePrompt(s)).toMatchObject({ kind: 'nexus', faction: 'SL', area: 'Asia' });
    expect(err(s, 'SL', { type: 'recruit', area: 'NorthAmerica' })).toMatch(/must begin in Asia/);
    units(s, 'SL', 'Acolyte')[5].loc = 'pool'; s = act(s, 'SL', { type: 'recruit', area: 'Asia' });
    expect(s.f.SL.power).toBe(0); expect(s.battle).toMatchObject({ attacker: 'GC', defender: 'CC', area: 'Asia' }); expect(s.nexus).toBeNull();
  });
  it('Energy Nexus: walking away cancels the Battle, and a Battle fought that way does not chain', () => {
    const s = table(['SL', 'GC'], 'GC'); learn(s, 'SL', 'EnergyNexus'); const w = put(s, 'SL', 'Wizard', 'Europe'), t = put(s, 'SL', 'SerpentMan', 'Europe'); put(s, 'GC', 'Starspawn', 'Europe');
    const n = act(s, 'GC', { type: 'battle', area: 'Europe', enemy: 'SL' });
    const away = act(n, 'SL', { type: 'move', moves: [w, t].map((u) => ({ unit: u.id, to: 'Arabia' as AreaId })) }); expect(away.battle).toBeNull(); expect(away.log.at(-1)).toMatch(/No Battle/);
    n.diceQueue = [1, 1, 1, 1]; const back = act(n, 'SL', { type: 'battle', area: 'Europe', enemy: 'GC' }); // their Battle, then the declared one
    expect(back.log.filter((l) => l.startsWith('BATTLE'))).toEqual(['BATTLE in Europe: Sleeper attacks Great Cthulhu', 'BATTLE in Europe: Great Cthulhu attacks Sleeper']);
  });
  it('Ancient Sorcery lends Flight, Immortal and Hibernate, and the Serpent Man returns with 1 Power', () => {
    let s = table(['SL', 'CC', 'GC', 'WW'], 'SL', { WW: 'ArcticOcean' }); learn(s, 'SL', 'AncientSorcery'); const m = put(s, 'SL', 'SerpentMan', 'Europe');
    const far: Command = { type: 'move', moves: [{ unit: 'SL-Acolyte-2', to: 'SouthAtlantic' }] }; expect(apply(s, 'SL', far).ok).toBe(false);
    s = act(s, 'SL', { type: 'ancientSorcery', unit: m.id, faction: 'CC' }); expect(s.units[m.id].loc).toBe('sorcery');
    s.current = 'SL'; s.queue = [{ kind: 'action', faction: 'SL' }]; s.turnState.mainDone = false; s.turnState.ended = false; expect(apply(s, 'SL', far).ok).toBe(true);
    const g = structuredClone(s); g.sorcery![m.id] = 'GC'; g.f.SL.awakened.Tsathoggua = true; put(g, 'SL', 'FormlessSpawn', 'Europe');
    const a = act(g, 'SL', { type: 'awaken', unit: 'Tsathoggua', area: 'Europe' }); expect(a.f.SL.power).toBe(g.f.SL.power - 4); expect(a.f.SL.elderSigns).toHaveLength(1);
    s.phase = 'doom'; s.queue = []; s.doomRitualQueue = ['SL']; s.queue = [{ kind: 'ritual', faction: 'CC' }]; const p = s.f.SL.power; s = act(s, 'CC', { type: 'ritual', perform: false });
    expect(activePrompt(s)).toMatchObject({ kind: 'serpentReturn', faction: 'SL' }); expect(s.f.SL.power).toBe(p + 1); s = act(s, 'SL', { type: 'placeFree', area: 'Antarctica' }); expect(s.units[m.id].loc).toBe('Antarctica');
  });
  it('Death From Below places the cheapest Monster with your Units', () => {
    let s = table(['SL', 'GC'], 'SL'); s.phase = 'doom'; s.queue = [{ kind: 'ritual', faction: 'GC' }]; s = act(s, 'GC', { type: 'ritual', perform: false });
    expect(activePrompt(s)).toMatchObject({ kind: 'deathBelow', unit: 'Wizard' }); expect(err(s, 'SL', { type: 'placeFree', area: 'Europe' })).toMatch(/your Units/);
    expect(units(act(s, 'SL', { type: 'placeFree', area: 'NorthAmerica' }), 'SL', 'Wizard', 'NorthAmerica')).toHaveLength(1);
  });
});

describe('Windwalker', () => {
  const ww = (turn: FactionId = 'WW', foe: FactionId = 'GC') => table(['WW', foe], turn, { WW: 'ArcticOcean' });
  it('Gnoph-Keh cost 4, 3, 2, 1, counting only those in the Pool', () => {
    const s = ww(); for (const c of [4, 3, 2, 1]) { expect(summonCost(s, 'WW', 'GnophKeh')).toBe(c); put(s, 'WW', 'GnophKeh', 'Europe'); }
    s.units['WW-GnophKeh-1'].loc = 'captured'; s.units['WW-GnophKeh-2'].loc = 'pool'; expect(summonCost(s, 'WW', 'GnophKeh')).toBe(1);
  });
  it('Hibernate adds up to your own Power, stops you acting, and the Power is kept', () => {
    let s = ww(); s.f.WW.power = 3; put(s, 'GC', 'Cthulhu', 'SouthPacific'); s = act(s, 'WW', { type: 'hibernate' }); expect(s.f.WW.power).toBe(4); expect(s.current).toBe('GC');
    s = act(s, 'GC', { type: 'pass' }); expect(s.turn).toBe(2); expect(s.f.WW.power).toBe(8 + 4); expect(s.f.WW.hibernating).toBe(false);
  });
  it('Rhan Tegoth needs no Gate; Ithaqua replaces one, whoever holds it', () => {
    let s = ww(); expect(err(s, 'WW', { type: 'awaken', unit: 'Ithaqua', area: 'ArcticOcean' })).toMatch(/Rhan Tegoth/); s = act(s, 'WW', { type: 'awaken', unit: 'RhanTegoth', area: 'Antarctica' });
    s.current = 'WW'; s.queue = [{ kind: 'action', faction: 'WW' }]; s.turnState.mainDone = false; s.turnState.ended = false; s.f.GC.doom = 7;
    s = act(s, 'WW', { type: 'awaken', unit: 'Ithaqua', area: 'ArcticOcean' }); expect(s.gates.some((g) => g.area === 'ArcticOcean')).toBe(false); expect(combatOf(s, 'WW', 'ArcticOcean', 'GC')).toBe(4);
  });
  it('Eternal cancels a Kill for 1 Power, and Great Cthulhu still earns the Kill', () => {
    const s = ww('GC'); const r = put(s, 'WW', 'RhanTegoth', 'Europe'); put(s, 'GC', 'Starspawn', 'Europe', 2); s.f.GC.reqsMet = s.f.GC.reqsMet.filter((x) => x !== 'GC_Kill1');
    s.diceQueue = [6, 1, 1, 1, 1, 1, 1, 1, 1]; let n = act(s, 'GC', { type: 'battle', area: 'Europe', enemy: 'WW' }); n = act(n, 'WW', { type: 'assign', results: { [r.id]: ['kill'] } });
    expect(activePrompt(n)).toMatchObject({ kind: 'eternal', result: 'kill' }); const paid = act(n, 'WW', { type: 'eternal', pay: true });
    expect(paid.units[r.id].loc).toBe('Europe'); expect(paid.f.WW.power).toBe(19); expect(activePrompt(paid)).toMatchObject({ kind: 'chooseSpellbook', faction: 'GC' });
    expect(act(n, 'WW', { type: 'eternal', pay: false }).units[r.id].loc).toBe('pool');
  });
  it('Howl: the victim picks who leaves and where, even next to Windwalker\'s Units', () => {
    let s = ww(); learn(s, 'WW', 'Howl'); put(s, 'WW', 'Wendigo', 'SouthPacific'); put(s, 'WW', 'Wendigo', 'Antarctica'); s = act(s, 'WW', { type: 'battle', area: 'SouthPacific', enemy: 'GC' });
    expect(preOptions(s, 'WW')).toEqual(['howl']); s = act(s, 'WW', { type: 'howl' }); expect(activePrompt(s)).toMatchObject({ kind: 'howl', faction: 'GC' });
    s = act(s, 'GC', { type: 'howl', unit: 'GC-Acolyte-3', to: 'Antarctica' }); expect(s.units['GC-Acolyte-3'].loc).toBe('Antarctica');
  });
  it('Berserkergang answers a killed Gnoph-Keh; Cannibalism feeds on anyone\'s Battle', () => {
    let s = ww('GC'); learn(s, 'WW', 'Berserkergang', 'Cannibalism'); const k = put(s, 'WW', 'GnophKeh', 'SouthPacific'); put(s, 'GC', 'Starspawn', 'SouthPacific');
    s.diceQueue = [6, 1, 1, 1, 1, 1]; s = act(s, 'GC', { type: 'battle', area: 'SouthPacific', enemy: 'WW' }); s = act(s, 'WW', { type: 'assign', results: { [k.id]: ['kill'] } });
    expect(activePrompt(s)).toMatchObject({ kind: 'berserk', faction: 'GC', count: 1 }); s = act(s, 'GC', { type: 'berserk', units: ['GC-Acolyte-4'] }); expect(s.battle).toBeNull(); // nobody but Windwalker was Killed
    let t = table(['WW', 'GC', 'CC'], 'GC', { WW: 'ArcticOcean' }); learn(t, 'WW', 'Cannibalism'); put(t, 'GC', 'Starspawn', 'Asia'); t.diceQueue = [6, 1, 1];
    t = act(t, 'GC', { type: 'battle', area: 'Asia', enemy: 'CC' }); t = act(t, 'CC', { type: 'assign', results: { 'CC-Acolyte-6': ['kill'] } });
    expect(activePrompt(t)).toMatchObject({ kind: 'cannibalism', faction: 'WW' }); t = act(t, 'WW', { type: 'cannibalism', unit: 'Wendigo' }); expect(units(t, 'WW', 'Wendigo', 'Asia')).toHaveLength(1);
  });
  it('Ice Age taxes enemy Actions that end there, once per Action, never Gate control', () => {
    let s = ww(); learn(s, 'WW', 'IceAge'); s = act(s, 'WW', { type: 'iceAge', area: 'Antarctica' }); s.current = 'GC'; s.queue = [{ kind: 'action', faction: 'GC' }];
    const mv: Command = { type: 'move', moves: [2, 3].map((i) => ({ unit: `GC-Acolyte-${i}`, to: 'Antarctica' as AreaId })) }; expect(act(s, 'GC', mv).f.GC.power).toBe(17);
    s.iceAge = 'SouthPacific'; expect(act(s, 'GC', mv).f.GC.power).toBe(18); expect(act(s, 'GC', { type: 'summon', unit: 'DeepOne', area: 'SouthPacific' }).f.GC.power).toBe(18);
    expect(act(s, 'GC', { type: 'abandonGate', area: 'SouthPacific' }).f.GC.power).toBe(20);
  });
  it('Arctic Wind carries Units free, Ferox shields Cultists from Monsters, Herald fixes the Ritual at 5', () => {
    const s = ww(); learn(s, 'WW', 'ArcticWind', 'HeraldOfTheOuterGods'); const i = put(s, 'WW', 'Ithaqua', 'ArcticOcean');
    expect(act(s, 'WW', { type: 'move', moves: [i.id, 'WW-Acolyte-2', 'WW-Acolyte-3'].map((unit) => ({ unit, to: 'NorthAtlantic' as AreaId })) }).f.WW.power).toBe(19);
    s.ritual.pos = 3; expect(ritualCostFor(s, 'WW')).toBe(5); expect(ritualCostFor(s, 'GC')).toBeGreaterThan(5);
    s.current = 'GC'; s.queue = [{ kind: 'action', faction: 'GC' }]; s.units[i.id].loc = 'Antarctica'; put(s, 'GC', 'Shoggoth', 'ArcticOcean'); expect(err(s, 'GC', { type: 'capture', area: 'ArcticOcean', enemy: 'WW' })).toMatch(/Ferox/);
    put(s, 'GC', 'Cthulhu', 'ArcticOcean'); expect(apply(s, 'GC', { type: 'capture', area: 'ArcticOcean', enemy: 'WW' }).ok).toBe(true);
  });
  it('takes its free Spellbook at any time, or at the last moment', () => {
    const s = ww('GC'); s.f.WW.reqsMet = s.f.WW.reqsMet.filter((r) => r !== 'WW_AnyTime'); s.f.GC.spellbooks = [...FACTIONS.GC.spellbooks];
    const n = act(s, 'WW', { type: 'takeSpellbook' }); expect(n.f.WW.elderSigns).toHaveLength(1); expect(activePrompt(n)).toMatchObject({ kind: 'chooseSpellbook', faction: 'WW' });
    s.f.GC.doom = 30; let e = act(s, 'GC', { type: 'pass' }); expect(e.phase).not.toBe('over'); expect(activePrompt(e)).toMatchObject({ kind: 'chooseSpellbook', req: 'WW_AnyTime' });
    e = act(e, 'WW', { type: 'chooseSpellbook', spellbook: 'Howl' }); expect(e.phase).toBe('over'); expect(e.winners).toEqual(['GC']);
  });
});

// ------------------------------------------------------------ random legal play with every faction, to find dead ends
function play(seed: number, seats: FactionId[], gifted: boolean) {
  let s = createGame(seats, seed, { highPriests: seed % 2 === 0, duel: seats.length === 2 && seed % 3 === 0 }), r = seed * 7919 + 1;
  const rnd = (n: number) => { r = (Math.imul(r, 1103515245) + 12345) >>> 0; return (r >>> 8) % n; }, pick = <T,>(xs: T[]) => xs[rnd(xs.length)], mix = <T,>(xs: T[]) => xs.map((x) => [rnd(1e6), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  if (gifted) for (const f of seats) if (['OW', 'SL', 'WW'].includes(f)) { s.f[f].spellbooks = [...FACTIONS[f].spellbooks.slice(0, 5)]; s.f[f].reqsMet = FACTIONS[f].reqs.slice(0, 5).map((x) => x.id); }
  const used: Record<string, number> = {}, adj = MAPS[s.map].adj, all = MAPS[s.map].areas;
  for (let step = 0; step < 9000 && s.phase !== 'over'; step++) {
    const p = activePrompt(s)!, f = p.faction as FactionId, us = Object.values(s.units), mine = us.filter((u) => u.faction === f), on = mine.filter((u) => isArea(u.loc)), t: Command[] = [];
    if (gifted && p.kind === 'action' && s.turnState.acted === false && s.f[f].power < 6 && rnd(3) === 0) s.f[f].power += 6;
    const near = (a: string) => pick(adj[a]), some = (xs: Unit[], n: number) => mix(xs).slice(0, n).map((u) => u.id), b = s.battle;
    if (s.seats.includes('OW') && rnd(40) === 0) { const c: Command = { type: 'dragonAscending', faction: pick(s.seats.filter((x) => x !== 'OW')) }, q = apply(s, 'OW', c); if (q.ok) { s = q.state; used.dragonAscending = 1; continue; } }
    if (s.seats.includes('WW') && rnd(60) === 0) { const q = apply(s, 'WW', { type: 'takeSpellbook' }); if (q.ok) { s = q.state; used.takeSpellbook = 1; continue; } }
    switch (p.kind) {
      case 'action': case 'nexus': {
        for (let i = 0; i < 40; i++) {
          const a = p.kind === 'nexus' ? p.area : rnd(3) ? (on.length ? (pick(on).loc as AreaId) : pick(all)) : pick(all), enemy = pick(s.seats.filter((x) => x !== f)), m = on.length ? pick(on) : null, ty = FACTIONS[f].units;
          const mon = pick(ty.filter((x) => UNIT_DEFS[x].kind === 'monster')), goo = pick(ty.filter((x) => UNIT_DEFS[x].kind === 'goo'));
          t.push(pick<Command>([{ type: 'battle', area: a, enemy }, { type: 'battle', area: a, enemy }, { type: 'capture', area: a, enemy }, { type: 'summon', unit: mon, area: a }, { type: 'summon', unit: mon, area: a }, { type: 'recruit', area: a, unit: rnd(4) ? 'Acolyte' : 'HighPriest' }, { type: 'buildGate', area: a },
            { type: 'awaken', unit: goo, area: a, sacrifice: some(on.filter((u) => u.type === 'Acolyte'), 2) }, { type: 'awaken', unit: goo, area: pick(['ArcticOcean', 'Antarctica', 'SouthPacific']) as AreaId }, { type: 'controlGate', area: a }, { type: 'dreams', area: a, enemy }, { type: 'desecrate', gain: 'Undead' }, { type: 'thousandForms' }, { type: 'submerge', units: [] }, { type: 'unsubmerge', area: a }, { type: 'zingaya', area: a, enemy }, { type: 'avatar', area: a, faction: enemy }, { type: 'ghroth' },
            { type: 'beyondOne', unit: m?.id ?? '', to: pick(all) }, { type: 'dreadCurse', area: a }, { type: 'bargain', which: pick(['give1', 'give3', 'drain1']) as 'give1', faction: enemy }, { type: 'lethargy' }, { type: 'ancientSorcery', unit: m?.id ?? '', faction: enemy }, { type: 'captureMonster', area: a, enemy }, { type: 'cursedSlumber', area: a }, { type: 'wakeSlumber', area: a }, { type: 'hibernate' }, { type: 'iceAge', area: a }, { type: 'sacrificeIthaqua' },
            ...(m ? [0, 1, 2].map(() => { const to = near(m.loc); return { type: 'move', moves: on.filter((u) => u.loc === m.loc).slice(0, 1 + rnd(3)).map((u) => ({ unit: u.id, to })) } as Command; }) : [])]));
        }
        for (const u of mix(on)) if (u.loc !== s.iceAge) t.push({ type: 'move', moves: [{ unit: u.id, to: near(u.loc) }] }); t.push({ type: 'recruit', area: pick(all) });
        t.push(p.kind === 'nexus' ? { type: 'skip' } : { type: 'endTurn' }, { type: 'pass' }); break;
      }
      case 'setup': t.push({ type: 'setup', area: pick(p.areas) }); break;
      case 'ascend': t.push({ type: 'skip' }); break;
      case 'oath': t.push({ type: 'oath', use: !!rnd(2) }); break;
      case 'chooseSpellbook': t.push(...mix(FACTIONS[f].spellbooks).map((spellbook) => ({ type: 'chooseSpellbook', spellbook }) as Command)); break;
      case 'firstPlayerTie': t.push({ type: 'chooseFirst', faction: pick(p.tied) }); break;
      case 'direction': t.push({ type: 'direction', dir: rnd(2) ? 1 : -1 }); break;
      case 'ritual': t.push({ type: 'ritual', perform: rnd(5) === 0, descend: !rnd(2) }, { type: 'ritual', perform: false }); break;
      case 'pledge': t.push({ type: 'pledge', amount: rnd(3) }, { type: 'pledge', amount: 0 }); break;
      case 'chooseCaptive': t.push(...mix(mine.filter((u) => u.loc === p.area)).map((u) => ({ type: 'chooseCaptive', unit: u.id }) as Command)); break;
      case 'bloodSacrifice': t.push({ type: 'bloodSacrifice', unit: null }); break;
      case 'ghrothPledge': t.push({ type: 'ghrothPledge', amount: 0 }); break;
      case 'ghrothAssign': { const counts: Partial<Record<FactionId, number>> = {}; let n = p.need; for (const x of s.seats) if (x !== 'BG') { const have = us.filter((u) => u.faction === x && isArea(u.loc) && UNIT_DEFS[u.type].kind === 'cultist').length, k = Math.min(n, have); counts[x] = k; n -= k; } t.push({ type: 'ghrothAssign', counts }); break; }
      case 'ghrothPlace': t.push(...s.seats.map((owner) => ({ type: 'ghrothPlace', owner, area: pick(all) }) as Command)); break;
      case 'loseAcolytes': t.push({ type: 'loseAcolytes', units: some(on.filter((u) => UNIT_DEFS[u.type].kind === 'cultist'), p.count) }); break;
      case 'preBattle': { const here = on.filter((u) => u.loc === b!.area), sh = here.find((u) => u.type === 'Shoggoth')?.id ?? '';
        t.push(...mix<Command>([{ type: 'devour' }, { type: 'howl' }, { type: 'abduct', nightgaunts: here.filter((u) => u.type === 'Nightgaunt').map((u) => u.id) }, { type: 'invisibility', targets: some(us.filter((u) => u.loc === b!.area && UNIT_DEFS[u.type].kind !== 'goo'), 1) }, { type: 'seekAndDestroy', horrors: on.filter((u) => u.type === 'HuntingHorror').map((u) => u.id) }, { type: 'absorb', shoggoth: sh, eat: some(here.filter((u) => u.type === 'Acolyte'), 1) }]), { type: 'preDone' }); break; }
      case 'chooseVictims': t.push({ type: 'chooseVictims', units: some(mine.filter((u) => u.loc === b!.area && UNIT_DEFS[u.type].kind !== 'goo' && !b!.exempt.includes(u.id)), p.count) }); break;
      case 'assign': { const own = p.side === 'A' ? b!.attacker : b!.defender, cap = (u: Unit) => (u.type === 'Starspawn' && s.f[own].spellbooks.includes('Regenerate') ? 2 : 1);
        for (let i = 0; i < 20; i++) { const res: Record<string, ('kill' | 'pain')[]> = {}, line = mix(us.filter((u) => u.faction === own && u.loc === b!.area && !b!.exempt.includes(u.id))); let { kills: k, pains: n } = b!.results[p.side]!;
          for (const u of line) { const a: ('kill' | 'pain')[] = []; while (a.length < cap(u) && k > 0) { a.push('kill'); k--; } if (a.length) res[u.id] = a; }
          for (const u of line) { const a = res[u.id] ?? []; if (a.filter((x) => x === 'kill').length >= cap(u)) continue; while (a.length < cap(u) && n > 0) { a.push('pain'); n--; } if (a.length) res[u.id] = a; } t.push({ type: 'assign', results: res }); } break; }
      case 'harbinger': t.push({ type: 'harbinger', choice: 'power' }); break;
      case 'retreatOrder': t.push({ type: 'retreatOrder', first: 'D' }); break;
      case 'retreat': { const foe = p.side === 'A' ? b!.defender : b!.attacker, ok = adj[b!.area].filter((a) => !us.some((u) => u.loc === a && u.faction === foe)); t.push({ type: 'retreat', dest: Object.fromEntries((b!.pained[p.side] ?? []).map((id) => [id, pick(ok)])) }); break; }
      case 'surrounded': t.push({ type: 'surrendered', unit: b!.pained[p.side]![0] }); break;
      case 'necrophagy': t.push({ type: 'necrophagy', ghouls: [] }); break;
      case 'extraPain': t.push(...Array.from({ length: 9 }, () => ({ type: 'extraPain', units: some(mine.filter((u) => u.loc === b!.area), p.count) }) as Command)); break;
      case 'channel': t.push({ type: 'channel', use: !rnd(3) }); break;
      case 'curseSplit': { let k = Math.min(s.curse!.kills, 99), n = s.curse!.pains; const split: Partial<Record<FactionId, { kills: number; pains: number }>> = {}, left: Record<string, number> = {}; for (const x of p.victims) { left[x] = us.filter((u) => u.faction === x && u.loc === s.curse!.area).length; const kk = Math.min(k, left[x]); k -= kk; left[x] -= kk; split[x] = { kills: kk, pains: 0 }; } for (const x of p.victims) { const q = Math.min(n, left[x]); n -= q; split[x]!.pains = q; } t.push({ type: 'curseSplit', split }); break; }
      case 'curseSuffer': { const ids = some(mine.filter((u) => u.loc === s.curse!.area), p.kills + p.pains); t.push({ type: 'suffer', kills: ids.slice(0, p.kills), pains: ids.slice(p.kills) }); break; }
      case 'curseRetreat': t.push({ type: 'retreat', dest: Object.fromEntries(p.units.map((id) => [id, near(s.curse!.area)])) }); break;
      case 'promote': t.push({ type: 'promote', unit: rnd(4) ? pick(promotable(s)).id : null }); break;
      case 'demand': t.push({ type: 'demand', choice: rnd(2) ? 'elder' : 'mercy' }); break;
      case 'deathBelow': case 'serpentReturn': t.push({ type: 'placeFree', area: on.length ? (pick(on).loc as AreaId) : pick(all) }); break;
      case 'howl': t.push({ type: 'howl', unit: pick(on.filter((u) => u.loc === b!.area && !b!.exempt.includes(u.id))).id, to: near(b!.area) }); break;
      case 'eternal': t.push({ type: 'eternal', pay: !!rnd(2) }); break;
      case 'berserk': t.push({ type: 'berserk', units: some(on.filter((u) => UNIT_DEFS[u.type].kind !== 'goo'), p.count) }); break;
      case 'cannibalism': t.push({ type: 'cannibalism', unit: 'Wendigo' }, { type: 'cannibalism', unit: 'Acolyte' }); break;
    }
    if (s.log.length > 60) s.log = s.log.slice(-20);
    let ok = false, last = '';
    for (const c of t) { const q = apply(s, f, c); if (q.ok) { s = q.state; ok = true; used[c.type] = (used[c.type] ?? 0) + 1; break; } last = q.error; }
    if (!ok) throw new Error(`stuck at ${JSON.stringify(p)}: ${last}\n${s.log.slice(-6).join('\n')}`);
    // nothing may be in an impossible state
    for (const g of s.gates) if (g.controller) expect(s.units[g.controller].loc).toBe(g.area);
    expect(new Set(s.gates.map((g) => g.area)).size).toBe(s.gates.length);
    if (s.slumber?.controller) expect(s.units[s.slumber.controller].loc).toBe('slumber');
    for (const x of s.seats) expect(s.f[x].power).toBeGreaterThanOrEqual(0);
  }
  return { s, used };
}
describe('random play with the new factions', () => {
  const tables: FactionId[][] = [['OW', 'SL', 'WW', 'GC'], ['CC', 'OW', 'BG', 'SL'], ['WW', 'YS', 'OW'], ['SL', 'WW', 'BG'], ['OW', 'WW'], ['SL', 'CC'], ['WW', 'CC', 'GC', 'YS'], ['OW', 'SL']], seen: Record<string, number> = {};
  tables.forEach((seats, i) => { for (const k of [1, 2, 3, 4]) it(`${seats.join(' ')} #${k}`, () => { const { s, used } = play(i * 10 + k, seats, k > 2); for (const [x, n] of Object.entries(used)) seen[x] = (seen[x] ?? 0) + n; expect(s.phase).toBe('over'); }, 60000); });
  it('used every new command somewhere', () => {
    for (const c of ['beyondOne', 'dreadCurse', 'suffer', 'curseSplit', 'dragonAscending', 'channel', 'promote', 'bargain', 'lethargy', 'ancientSorcery', 'captureMonster', 'cursedSlumber', 'wakeSlumber', 'demand', 'placeFree', 'hibernate', 'iceAge', 'takeSpellbook', 'howl', 'eternal', 'berserk', 'cannibalism']) expect(seen[c], c).toBeGreaterThan(0);
  });
});
