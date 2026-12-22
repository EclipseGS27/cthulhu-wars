import { describe, expect, it } from 'vitest';
import { moveTargets, activePrompt, apply, createGame, preOptions, type Command } from '../src/engine/engine';
import { FACTIONS, ritualTrack, UNIT_DEFS, type FactionId } from '../src/engine/data';
import { MAPS, type AreaId } from '../src/engine/map';
const ADJ = MAPS['4p'].adj; const AREA_IDS = MAPS['4p'].areas; // most tests use 2/4-faction games
import type { GameState } from '../src/engine/types';

function act(s: GameState, f: FactionId, c: Command): GameState {
  const r = apply(s, f, c);
  if (!r.ok) throw new Error(`${f} ${JSON.stringify(c)}: ${r.error}`);
  return r.state;
}
const units = (s: GameState, f: FactionId, type?: string, loc?: string) =>
  Object.values(s.units).filter((u) => u.faction === f && (!type || u.type === type) && (!loc || u.loc === loc));
const put = (s: GameState, f: FactionId, type: string, loc: AreaId, n = 1) => {
  for (const u of units(s, f, type, 'pool').slice(0, n)) u.loc = loc;
};

/** 2-faction game (GC vs CC), turn 1, GC to act. */
function duel(seed = 1) { return createGame(['GC', 'CC'], seed); }

it('a lone Nightgaunt can capture a Yellow Sign Cultist but needs combat support to attack', () => {
  const s = createGame(['CC', 'YS'], 3);
  put(s, 'CC', 'Nightgaunt', 'Europe');
  s.f.CC.spellbooks.push('SeekAndDestroy');
  const battle = { type: 'battle', area: 'Europe', enemy: 'YS' } as const;
  expect(apply(s, 'CC', battle)).toMatchObject({ ok: false, error: expect.stringContaining('1 Combat die') });
  expect(apply(s, 'CC', { ...battle, type: 'capture' }).ok).toBe(true);
  put(s, 'CC', 'FlyingPolyp', 'Europe');
  expect(apply(s, 'CC', battle).ok).toBe(true);
});

it('records the failed Desecrate roll before placing the bonus Unit', () => {
  const s = createGame(['YS', 'CC'], 3);
  put(s, 'YS', 'KingInYellow', 'Asia');
  s.diceQueue = [2];
  expect(apply(s, 'YS', { type: 'desecrate', gain: 'Acolyte' }).ok).toBe(false);
  const next = act(s, 'YS', { type: 'desecrate', gain: 'Undead' });
  expect(next.lastDesecrate).toEqual({ area: 'Asia', roll: 2, target: 1, success: false });
  expect(next.desecrated).not.toContain('Asia');
});

describe('map', () => {
  it('has 17 areas, symmetric adjacency, connected', () => {
    expect(AREA_IDS.length).toBe(17);
    for (const a of AREA_IDS) for (const b of ADJ[a]) expect(ADJ[b]).toContain(a);
    const seen = new Set<AreaId>(['Europe']); const q: AreaId[] = ['Europe'];
    while (q.length) for (const b of ADJ[q.shift()!]) if (!seen.has(b)) { seen.add(b); q.push(b); }
    expect(seen.size).toBe(17);
  });
});

describe('setup and power', () => {
  it('ritual tracks', () => {
    expect(ritualTrack(3)).toEqual([5, 6, 7, 8, 9, 10]);
    expect(ritualTrack(4)).toEqual([5, 6, 7, 7, 8, 8, 9, 10]);
  });
  it('starts each faction with 6 Cultists and a Gate; 8 Power; GC first', () => {
    const s = createGame(['GC', 'CC', 'BG', 'YS']);
    for (const f of ['GC', 'CC', 'BG', 'YS'] as FactionId[]) {
      expect(units(s, f, 'Acolyte', FACTIONS[f].start['4p'] as string).length).toBe(6);
      expect(s.f[f].power).toBe(8);
    }
    expect(s.first).toBe('GC');
    expect(activePrompt(s)).toEqual({ kind: 'direction', faction: 'GC' });
  });
  it('minimum power rule and captive return', () => {
    let s = duel();
    s = act(s, 'GC', { type: 'pass' });
    s = act(s, 'CC', { type: 'pass' });
    expect(s.turn).toBe(2);
    expect(s.f.GC.power).toBe(8);
  });
});

describe('common actions', () => {
  it('recruit, summon, build gate, move, capture', () => {
    let s = duel();
    s = act(s, 'GC', { type: 'summon', unit: 'DeepOne', area: 'SouthPacific' });
    expect(s.f.GC.power).toBe(7);
    s = act(s, 'CC', { type: 'move', moves: [{ unit: 'CC-Acolyte-2', to: 'NorthPacific' }] });
    s = act(s, 'GC', { type: 'move', moves: [{ unit: 'GC-DeepOne-1', to: 'NorthPacific' }] });
    s = act(s, 'CC', { type: 'buildGate', area: 'NorthPacific' });
    expect(s.gates.find((g) => g.area === 'NorthPacific')?.controller).toBe('CC-Acolyte-2');
    s = act(s, 'GC', { type: 'capture', area: 'NorthPacific', enemy: 'CC' });
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseCaptive', faction: 'CC' });
    s = act(s, 'CC', { type: 'chooseCaptive', unit: 'CC-Acolyte-2' });
    expect(s.units['CC-Acolyte-2'].loc).toBe('captured');
    expect(s.gates.find((g) => g.area === 'NorthPacific')?.controller).toBeNull();
  });
  it('Crawling Chaos Flight moves 2 Areas; others only 1', () => {
    let s = duel();
    expect(apply(s, 'GC', { type: 'move', moves: [{ unit: 'GC-Acolyte-2', to: 'IndianOcean' }] }).ok).toBe(true);
    expect(apply(s, 'GC', { type: 'move', moves: [{ unit: 'GC-Acolyte-2', to: 'Arabia' }] }).ok).toBe(false);
    s = act(s, 'GC', { type: 'pass' });
    expect(apply(s, 'CC', { type: 'move', moves: [{ unit: 'CC-Acolyte-2', to: 'EastAfrica' }] }).ok).toBe(true);
  });
  it('CC pay 10 as sole Action earns two Spellbooks', () => {
    let s = duel();
    s.f.CC.power = 11; // 12 would itself meet 'Control 3 Gates or have 12 Power'
    s = act(s, 'GC', { type: 'summon', unit: 'DeepOne', area: 'SouthPacific' });
    s = act(s, 'CC', { type: 'payForSpellbook', amount: 10 });
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'CC' });
    s = act(s, 'CC', { type: 'chooseSpellbook', spellbook: 'Madness' });
    s = act(s, 'CC', { type: 'chooseSpellbook', spellbook: 'Abduct' });
    expect(s.f.CC.spellbooks).toEqual(['Madness', 'Abduct']);
    expect(s.f.CC.power).toBe(1);
  });
  it('awaken Cthulhu gives an Elder Sign and the requirement', () => {
    let s = duel();
    s.f.GC.power = 10;
    s = act(s, 'GC', { type: 'awaken', unit: 'Cthulhu', area: 'SouthPacific' });
    expect(s.f.GC.elderSigns.length).toBe(1);
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'GC', req: 'GC_Awaken' });
  });
});

describe('battle', () => {
  it('Cthulhu devours, kills, pains, retreats and earns Kill Spellbooks', () => {
    let s = duel();
    s.f.GC.power = 20;
    put(s, 'GC', 'Cthulhu', 'SouthAsia');
    put(s, 'CC', 'FlyingPolyp', 'SouthAsia', 2);
    s.diceQueue = [6, 4, 1, 1, 1, 1, /* CC: 2 polyps */ 1, 1];
    s = act(s, 'GC', { type: 'battle', area: 'SouthAsia', enemy: 'CC' });
    expect(activePrompt(s)).toEqual({ kind: 'preBattle', faction: 'GC' });
    s = act(s, 'GC', { type: 'devour' });
    s = act(s, 'CC', { type: 'chooseVictims', units: ['CC-Acolyte-6'] });
    expect(preOptions(s, 'GC')).toEqual([]);
    // CC has no pre-battle options -> dice rolled -> CC assigns 1 kill, 1 pain
    expect(activePrompt(s)).toMatchObject({ kind: 'assign', faction: 'CC' });
    expect(apply(s, 'CC', { type: 'assign', results: { 'CC-Acolyte-5': ['kill'] } }).ok).toBe(false); // must assign pain too
    s = act(s, 'CC', { type: 'assign', results: { 'CC-Acolyte-5': ['kill'], 'CC-FlyingPolyp-1': ['pain'] } });
    expect(activePrompt(s)).toMatchObject({ kind: 'retreat', faction: 'CC' });
    s = act(s, 'CC', { type: 'retreat', dest: { 'CC-FlyingPolyp-1': 'NorthAsia' } });
    expect(s.units['CC-FlyingPolyp-1'].loc).toBe('NorthAsia');
    // Devour + Kill = 2 enemy losses -> GC_Kill2
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'GC', req: 'GC_Kill2' });
  });

  it('Regenerate: Starspawn absorbs two results; Emissary converts Kills into Pain on Nyarlathotep', () => {
    let s = duel();
    s.f.GC.spellbooks = ['Regenerate']; s.f.GC.reqsMet = ['GC_Awaken'];
    s.f.CC.spellbooks = ['Emissary']; s.f.CC.reqsMet = ['CC_Awaken'];
    put(s, 'GC', 'Starspawn', 'Arabia');
    put(s, 'CC', 'Nyarlathotep', 'Arabia');
    // GC rolls 3 dice: kill, kill, miss. Nyarl combat 2 (1+1 spellbooks): pain, kill
    s.diceQueue = [6, 6, 1, 5, 6];
    s = act(s, 'GC', { type: 'battle', area: 'Arabia', enemy: 'CC' });
    // Nyarlathotep alone, Emissary, no enemy GOO -> assign one Kill, then retreat
    expect(activePrompt(s)).toMatchObject({ kind: 'assign', faction: 'GC' });
    s = act(s, 'GC', { type: 'assign', results: { 'GC-Starspawn-1': ['kill', 'pain'] } });
    expect(s.units['GC-Starspawn-1'].loc).toBe('Arabia'); // survives, pained
    s = act(s, 'CC', { type: 'assign', results: { 'CC-Nyarlathotep-1': ['kill'] } });
    expect(s.battle!.pained.D).toContain('CC-Nyarlathotep-1');
    s = act(s, 'GC', { type: 'retreat', dest: { 'GC-Starspawn-1': 'Europe' } });
    expect(s.units['GC-Starspawn-1'].loc).toBe('Europe');
  });

  it('surrounded units lose one and the rest stay', () => {
    let s = duel();
    put(s, 'GC', 'Shoggoth', 'SouthAsia');
    for (const a of ADJ.SouthAsia) { const u = units(s, 'GC', 'DeepOne', 'pool')[0]; if (u) u.loc = a; }
    // SouthAsia has 4 neighbours, GC has 4 Deep Ones: CC is surrounded
    s.diceQueue = [5, 5, 1, 1, 1, 1, 1, 1];
    s = act(s, 'GC', { type: 'battle', area: 'SouthAsia', enemy: 'CC' });
    s = act(s, 'CC', { type: 'assign', results: { 'CC-Acolyte-5': ['pain'], 'CC-Acolyte-6': ['pain'] } });
    expect(activePrompt(s)).toMatchObject({ kind: 'surrounded', faction: 'CC' });
    s = act(s, 'CC', { type: 'surrendered', unit: 'CC-Acolyte-6' });
    expect(s.units['CC-Acolyte-6'].loc).toBe('pool');
    expect(s.units['CC-Acolyte-5'].loc).toBe('SouthAsia');
  });

  it('Harbinger pays half of Cthulhu\'s re-awaken cost', () => {
    let s = duel();
    s.f.GC.awakened.Cthulhu = true;
    put(s, 'GC', 'Cthulhu', 'SouthAsia');
    put(s, 'CC', 'Nyarlathotep', 'SouthAsia');
    s.f.CC.spellbooks = ['Abduct', 'Madness']; s.f.CC.reqsMet = ['CC_Pay4', 'CC_Pay6'];
    s.diceQueue = [1, 1, 1, 1, 1, 1, /* CC 2 dice */ 6, 1];
    s = act(s, 'GC', { type: 'battle', area: 'SouthAsia', enemy: 'CC' });
    s = act(s, 'GC', { type: 'preDone' });
    s = act(s, 'GC', { type: 'assign', results: { 'GC-Cthulhu-1': ['kill'] } });
    expect(activePrompt(s)).toMatchObject({ kind: 'harbinger', power: 2 });
    const before = s.f.CC.power;
    s = act(s, 'CC', { type: 'harbinger', choice: 'power' });
    expect(s.f.CC.power).toBe(before + 2);
  });
});

describe('doom phase', () => {
  it('gates add doom, rituals cost along the track, GC gets first-Doom Spellbook', () => {
    let s = duel();
    s = act(s, 'GC', { type: 'pass' });
    s = act(s, 'CC', { type: 'pass' });
    expect(activePrompt(s)).toMatchObject({ kind: 'firstPlayerTie', faction: 'GC' }); // 8 vs 8
    s = act(s, 'GC', { type: 'chooseFirst', faction: 'GC' });
    expect(s.phase).toBe('doom');
    expect(s.f.GC.doom).toBe(1);
    expect(activePrompt(s)).toEqual({ kind: 'ritual', faction: 'GC' });
    s = act(s, 'GC', { type: 'ritual', perform: true });
    expect(s.f.GC.power).toBe(3); expect(s.f.GC.doom).toBe(2);
    s = act(s, 'CC', { type: 'ritual', perform: true }); // costs 6 (2-faction track 5,7,8,10 -> next 7)
    expect(s.f.CC.power).toBe(1);
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'GC', req: 'GC_FirstDoom' });
  });
});

// ------------------------------------------------------------ fuzz: random legal play to game end

function randomPlay(seed: number, seats: FactionId[], maxSteps = 20000) {
  let s = createGame(seats, seed);
  let r = seed;
  const rnd = (n: number) => { r = (r * 1103515245 + 12345) >>> 0; return r % n; };
  const pick = <T,>(xs: T[]) => xs[rnd(xs.length)];
  for (let step = 0; step < maxSteps && s.phase !== 'over'; step++) {
    const p = activePrompt(s)!;
    const f = p.faction as FactionId;
    const my = (type?: string) => Object.values(s.units).filter((u) => u.faction === f && (!type || u.type === type));
    const onmap = (us: ReturnType<typeof my>) => us.filter((u) => (AREA_IDS as string[]).includes(u.loc));
    const tries: Command[] = [];
    switch (p.kind) {
      case 'action': {
        const areas = [...new Set(onmap(my()).map((u) => u.loc as AreaId))];
        for (let i = 0; i < 12; i++) {
          const a = pick(areas.length ? areas : AREA_IDS);
          const mons = FACTIONS[f].units.filter((t) => UNIT_DEFS[t].kind === 'monster');
          const enemy = pick(s.seats.filter((x) => x !== f));
          const mover = pick(onmap(my()));
          tries.push(pick<Command>([
            { type: 'battle', area: a, enemy }, { type: 'capture', area: a, enemy },
            { type: 'summon', unit: pick(mons), area: a }, { type: 'recruit', area: a }, { type: 'buildGate', area: a },
            { type: 'awaken', unit: pick(FACTIONS[f].units.filter((t) => UNIT_DEFS[t].kind === 'goo')), area: f === 'GC' ? 'SouthPacific' : a,
              sacrifice: onmap(my('Acolyte')).slice(0, 2).map((u) => u.id) },
            { type: 'summon', unit: pick(mons), area: a, more: f === 'BG' ? [{ unit: pick(mons), area: a }] : undefined },
            { type: 'avatar', area: a, faction: enemy }, { type: 'ghroth' },
            { type: 'sacrificeTwo', units: onmap(my('Acolyte')).slice(0, 2).map((u) => u.id) },
            { type: 'desecrate', gain: pick(['Acolyte', 'Undead', 'Byakhee']) as 'Undead' }, { type: 'zingaya', area: a, enemy },
            { type: 'shriek', byakhee: onmap(my('Byakhee')).map((u) => u.id), to: a },
            { type: 'screamingDead', to: pick(ADJ[(onmap(my('KingInYellow'))[0]?.loc as AreaId) ?? 'Europe']), undead: onmap(my('Undead')).filter((u) => u.loc === onmap(my('KingInYellow'))[0]?.loc).map((u) => u.id) },
            { type: 'heWhoMustNotBeNamed', to: a }, { type: 'grantDoom', faction: enemy },
            ...(onmap(my('KingInYellow'))[0] ? [{ type: 'move', moves: [{ unit: onmap(my('KingInYellow'))[0].id, to: pick(ADJ[onmap(my('KingInYellow'))[0].loc as AreaId]) }] } as Command] : []),
            ...(mover ? [{ type: 'move', moves: [{ unit: mover.id, to: pick(ADJ[mover.loc as AreaId]) }] } as Command] : []),
            { type: 'payForSpellbook', amount: pick([4, 6, 10]) as 4 | 6 | 10 }, { type: 'dreams', area: a, enemy },
            { type: 'thousandForms' }, { type: 'controlGate', area: a },
            { type: 'submerge', units: [] }, { type: 'unsubmerge', area: a },
          ]));
        }
        tries.push({ type: 'endTurn' }, { type: 'pass' });
        break;
      }
      case 'chooseSpellbook': for (const b of FACTIONS[f].spellbooks) tries.push({ type: 'chooseSpellbook', spellbook: b }); break;
      case 'firstPlayerTie': tries.push({ type: 'chooseFirst', faction: pick(p.tied) }); break;
      case 'direction': tries.push({ type: 'direction', dir: pick([1, -1]) as 1 | -1 }); break;
      case 'ritual': tries.push({ type: 'ritual', perform: rnd(10) === 0 }); break;
      case 'pledge': tries.push({ type: 'pledge', amount: rnd(3) }, { type: 'pledge', amount: 0 }); break;
      case 'chooseCaptive': for (const u of my()) if (u.loc === p.area) tries.push({ type: 'chooseCaptive', unit: u.id }); break;
      case 'preBattle': {
        const b = s.battle!; const here = Object.values(s.units).filter((u) => u.loc === b.area);
        const mine = here.filter((u) => u.faction === f);
        const sh = mine.find((u) => u.type === 'Shoggoth');
        tries.push({ type: 'devour' }, { type: 'abduct', nightgaunts: mine.filter((u) => u.type === 'Nightgaunt').map((u) => u.id) },
          { type: 'invisibility', targets: here.filter((u) => UNIT_DEFS[u.type].kind !== 'goo').slice(0, 1).map((u) => u.id) },
          { type: 'seekAndDestroy', horrors: my('HuntingHorror').filter((u) => (AREA_IDS as string[]).includes(u.loc)).map((u) => u.id) },
          ...(sh ? [{ type: 'absorb', shoggoth: sh.id, eat: mine.filter((u) => u.id !== sh.id && u.type === 'Acolyte').slice(0, 1).map((u) => u.id) } as Command] : []));
        tries.sort(() => rnd(3) - 1); tries.push({ type: 'preDone' });
        break;
      }
      case 'chooseVictims': {
        const b = s.battle!; const cands = my().filter((u) => u.loc === b.area && UNIT_DEFS[u.type].kind !== 'goo' && !b.exempt.includes(u.id));
        tries.push({ type: 'chooseVictims', units: cands.slice(0, p.count).map((u) => u.id) });
        break;
      }
      case 'assign': {
        // greedy assignment: kills then pains on units in order, starspawn may take 2
        const b = s.battle!; const res = b.results[p.side]!; const owner = p.side === 'A' ? b.attacker : b.defender;
        for (let attempt = 0; attempt < 30; attempt++) {
          const us = Object.values(s.units).filter((u) => u.faction === owner).filter((u) => u.loc === b.area && !b.exempt.includes(u.id)).sort(() => rnd(3) - 1);
          const out: Record<string, ('kill' | 'pain')[]> = {};
          const caps = (u: { type: string }) => (u.type === 'Starspawn' && s.f[owner].spellbooks.includes('Regenerate') ? 2 : 1);
          let k = res.kills, pn = res.pains;
          for (const u of us) { const c = caps(u); const arr: ('kill' | 'pain')[] = []; while (arr.length < c && k > 0) { arr.push('kill'); k--; } if (arr.length) out[u.id] = arr; }
          for (const u of us) { const arr = out[u.id] ?? []; const dead = arr.filter((x) => x === 'kill').length >= caps(u); while (!dead && arr.length < caps(u) && pn > 0) { arr.push('pain'); pn--; } if (arr.length) out[u.id] = arr; }
          tries.push({ type: 'assign', results: out });
        }
        break;
      }
      case 'bloodSacrifice': tries.push({ type: 'bloodSacrifice', unit: onmap(my('Acolyte'))[0]?.id ?? null }, { type: 'bloodSacrifice', unit: null }); break;
      case 'ghrothPlace': for (const owner of seats) tries.push({ type: 'ghrothPlace', owner, area: pick(AREA_IDS) }); break;
      case 'ghrothPledge': tries.push({ type: 'ghrothPledge', amount: Math.min(p.need, onmap(my('Acolyte')).length, rnd(2)) }); break;
      case 'ghrothAssign': {
        const counts: Partial<Record<FactionId, number>> = {}; let left = p.need;
        for (const x of s.seats) if (x !== f && left > 0) {
          const avail = Object.values(s.units).filter((u) => u.faction === x && u.type === 'Acolyte' && (AREA_IDS as string[]).includes(u.loc)).length - (s.ghroth!.lose![x] ?? 0);
          const k = Math.min(left, avail); if (k > 0) { counts[x] = k; left -= k; }
        }
        tries.push({ type: 'ghrothAssign', counts }); break;
      }
      case 'loseAcolytes': tries.push({ type: 'loseAcolytes', units: onmap(my('Acolyte')).slice(0, p.count).map((u) => u.id) }); break;
      case 'necrophagy': {
        const b = s.battle!; const gh = onmap(my('Ghoul')).filter((u) => !(u.loc === b.area && [b.attacker, b.defender].includes('BG') && !b.exempt.includes(u.id)));
        tries.push({ type: 'necrophagy', ghouls: rnd(2) ? gh.map((u) => u.id) : [] }); break;
      }
      case 'extraPain': {
        const b = s.battle!; const owner = p.faction;
        const c = Object.values(s.units).filter((u) => u.faction === owner && u.loc === b.area && !b.exempt.includes(u.id) && !(b.pained[p.side] ?? []).includes(u.id) && !b.necroGhouls.includes(u.id));
        tries.push({ type: 'extraPain', units: c.slice(0, p.count).map((u) => u.id) }); break;
      }
      case 'harbinger': tries.push({ type: 'harbinger', choice: pick(['power', 'elder']) as 'power' | 'elder' }); break;
      case 'retreatOrder': tries.push({ type: 'retreatOrder', first: pick(['A', 'D']) as 'A' | 'D' }); break;
      case 'retreat': {
        const b = s.battle!; const enemy = p.side === 'A' ? b.defender : b.attacker;
        const ok = ADJ[b.area].filter((a) => !Object.values(s.units).some((u) => u.faction === enemy && u.loc === a));
        const dest: Record<string, AreaId> = {};
        for (const id of b.pained[p.side] ?? []) dest[id] = pick(ok);
        tries.push({ type: 'retreat', dest });
        break;
      }
      case 'surrounded': for (const id of s.battle!.pained[p.side] ?? []) tries.push({ type: 'surrendered', unit: id }); break;
      default: throw new Error(`unhandled prompt ${p.kind}`);
    }
    let moved = false;
    for (const c of tries) { const res = apply(s, f, c); if (res.ok) { s = res.state; moved = true; break; } }
    if (!moved) throw new Error(`stuck on ${JSON.stringify(p)} (turn ${s.turn})\n${s.log.slice(-8).join('\n')}`);
    checkInvariants(s);
  }
  return s;
}

function checkInvariants(s: GameState) {
  for (const g of s.gates) if (g.controller) {
    const u = s.units[g.controller];
    expect(u.loc).toBe(g.area);
    expect(UNIT_DEFS[u.type].kind === 'cultist' || u.type === 'DarkYoung').toBe(true);
  }
  expect(new Set(s.gates.map((g) => g.area)).size).toBe(s.gates.length);
  for (const f of Object.values(s.f)) { expect(f.power).toBeGreaterThanOrEqual(0); expect(f.spellbooks.length).toBeLessThanOrEqual(f.reqsMet.length); }
}

describe('fuzz 4 factions', () => {
  for (let seed = 1; seed <= 40; seed++) {
    it(`random 4-faction game #${seed}`, () => {
      const s = randomPlay(seed, ['GC', 'CC', 'BG', 'YS'], 60000);
      expect(s.phase).toBe('over');
    });
  }
});

describe('fuzz', () => {
  for (let seed = 1; seed <= 25; seed++) {
    it(`random GC vs CC game #${seed} reaches the end without breaking`, () => {
      const s = randomPlay(seed, ['GC', 'CC']);
      expect(s.phase).toBe('over');
    });
  }
});

describe('Black Goat', () => {
  const bg = () => createGame(['BG', 'YS'], 3); // BG acts first (no GC)
  it('Fertility Cult summons several; Thousand Young discounts; Shub awakens with 2 sacrifices', () => {
    let s = bg();
    s.f.BG.power = 20;
    s = act(s, 'BG', { type: 'awaken', unit: 'ShubNiggurath', area: 'WestAfrica', sacrifice: ['BG-Acolyte-5', 'BG-Acolyte-6'] });
    expect(s.f.BG.power).toBe(12);
    s = act(s, 'BG', { type: 'chooseSpellbook', spellbook: 'ThousandYoung' });
    s = act(s, 'BG', { type: 'endTurn' });
    s = act(s, 'YS', { type: 'pass' });
    s = act(s, 'BG', { type: 'summon', unit: 'Ghoul', area: 'WestAfrica', more: [{ unit: 'Fungi', area: 'WestAfrica' }, { unit: 'DarkYoung', area: 'WestAfrica' }] });
    expect(s.f.BG.power).toBe(12 - 0 - 1 - 2);
  });
  it('Red Sign: Dark Young controls a Gate and gives Power', () => {
    let s = bg();
    s.f.BG.spellbooks = ['RedSign']; s.f.BG.reqsMet = ['BG_Areas4'];
    put(s, 'BG', 'DarkYoung', 'WestAfrica');
    s = act(s, 'BG', { type: 'abandonGate', area: 'WestAfrica' });
    expect(apply(s, 'BG', { type: 'controlGate', area: 'WestAfrica' }).ok).toBe(true);
  });
  it('Avatar swaps Shub-Niggurath with a unit the owner picks', () => {
    let s = bg();
    put(s, 'BG', 'ShubNiggurath', 'WestAfrica');
    s = act(s, 'BG', { type: 'avatar', area: 'Europe', faction: 'YS' });
    s = act(s, 'YS', { type: 'chooseCaptive', unit: 'YS-Acolyte-3' });
    expect(s.units['BG-ShubNiggurath-1'].loc).toBe('Europe');
    expect(s.units['YS-Acolyte-3'].loc).toBe('WestAfrica');
  });
  it('Ghroth: enemies pledge, Black Goat assigns the rest', () => {
    let s = createGame(['BG', 'YS', 'CC'], 3);
    s = act(s, 'BG', { type: 'direction', dir: 1 });
    s.f.BG.spellbooks = ['Ghroth']; s.f.BG.reqsMet = ['BG_ShareAll'];
    put(s, 'BG', 'Fungi', 'Africa'); put(s, 'BG', 'Fungi', 'Asia'); put(s, 'BG', 'Fungi', 'Europe'); // 3 factions: 3-player map
    s.diceQueue = [3];
    s = act(s, 'BG', { type: 'ghroth' });
    expect(activePrompt(s)).toMatchObject({ kind: 'ghrothPledge', faction: 'YS', need: 3 });
    s = act(s, 'YS', { type: 'ghrothPledge', amount: 1 });
    s = act(s, 'CC', { type: 'ghrothPledge', amount: 0 });
    expect(activePrompt(s)).toMatchObject({ kind: 'ghrothAssign', faction: 'BG', need: 2 });
    s = act(s, 'BG', { type: 'ghrothAssign', counts: { CC: 2 } });
    s = act(s, 'YS', { type: 'loseAcolytes', units: ['YS-Acolyte-6'] });
    s = act(s, 'CC', { type: 'loseAcolytes', units: ['CC-Acolyte-5', 'CC-Acolyte-6'] });
    expect(units(s, 'CC', 'Acolyte', 'Asia').length).toBe(4);
  });
  it('Necrophagy adds a Pain to both sides from a Ghoul elsewhere', () => {
    let s = createGame(['GC', 'BG'], 2);
    s.f.BG.spellbooks = ['Necrophagy']; s.f.BG.reqsMet = ['BG_Areas4'];
    put(s, 'GC', 'Starspawn', 'WestAfrica');
    put(s, 'BG', 'Ghoul', 'Arabia');
    s.diceQueue = [1, 1, 1]; // all misses
    s = act(s, 'GC', { type: 'battle', area: 'WestAfrica', enemy: 'BG' });
    expect(activePrompt(s)).toMatchObject({ kind: 'necrophagy', faction: 'BG' });
    s = act(s, 'BG', { type: 'necrophagy', ghouls: ['BG-Ghoul-1'] });
    s = act(s, 'GC', { type: 'extraPain', units: ['GC-Starspawn-1'] });
    s = act(s, 'BG', { type: 'extraPain', units: ['BG-Acolyte-1'] });
    expect(activePrompt(s)).toMatchObject({ kind: 'retreat' });
  });
});

describe('Yellow Sign', () => {
  const ys = () => createGame(['YS', 'BG'], 3);
  it('King awakens off-Gate, desecrates Europe, earns the Spellbook and gains a Unit', () => {
    let s = ys();
    s = act(s, 'YS', { type: 'move', moves: [{ unit: 'YS-Acolyte-1', to: 'Scandinavia' }] });
    expect(s.gates[0].controller).toBeNull(); // the Gate controller walked away
    // turn stays open: the abandoned Gate can be re-controlled as an Unlimited Action
    s = act(s, 'YS', { type: 'controlGate', area: 'Europe' }); // nothing else to do: turn ends
    s = act(s, 'BG', { type: 'pass' });
    s = act(s, 'YS', { type: 'awaken', unit: 'KingInYellow', area: 'Scandinavia' });
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', req: 'YS_AwakenKing' });
    s = act(s, 'YS', { type: 'chooseSpellbook', spellbook: 'ScreamingDead' });
    s.diceQueue = [];
    s = act(s, 'YS', { type: 'screamingDead', to: 'Europe', undead: [] });
    // chained second Action
    expect(activePrompt(s)).toMatchObject({ kind: 'action', faction: 'YS' });
    expect(apply(s, 'YS', { type: 'screamingDead', to: 'Scandinavia', undead: [] }).ok).toBe(false);
    s.diceQueue = [5];
    s = act(s, 'YS', { type: 'desecrate', gain: 'Undead' });
    expect(s.desecrated).toEqual(['Europe']);
    expect(s.lastDesecrate).toEqual({ area: 'Europe', roll: 5, target: 6, success: true });
    expect(units(s, 'YS', 'Undead', 'Europe').length).toBe(1);
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', req: 'YS_DesecrateEurasia' });
  });
  it('Hastur Vengeance: Yellow Sign assigns the enemy losses', () => {
    let s = ys();
    s.f.YS.power = 20;
    put(s, 'YS', 'KingInYellow', 'Europe');
    s = act(s, 'YS', { type: 'awaken', unit: 'Hastur', area: 'Europe' });
    s = act(s, 'YS', { type: 'chooseSpellbook', spellbook: 'HeWhoMustNotBeNamed' });
    s = act(s, 'BG', { type: 'pass' });
    s = act(s, 'YS', { type: 'heWhoMustNotBeNamed', to: 'WestAfrica' });
    // Hastur now shares an Area with Black Goat: BG meets 'Share Areas with all enemies' on YS's turn
    expect(activePrompt(s)).toMatchObject({ kind: 'chooseSpellbook', faction: 'BG', req: 'BG_ShareAll' });
    s = act(s, 'BG', { type: 'chooseSpellbook', spellbook: 'Frenzy' });
    s.diceQueue = [6, 6, 1, 1, 1, /* BG: 6 Frenzied Cultists */ 1, 1, 1, 1, 1, 1];
    s = act(s, 'YS', { type: 'battle', area: 'WestAfrica', enemy: 'BG' });
    expect(activePrompt(s)).toMatchObject({ kind: 'assign', faction: 'YS', side: 'D' });
    s = act(s, 'YS', { type: 'assign', results: { 'BG-Acolyte-1': ['kill'], 'BG-Acolyte-2': ['kill'] } });
    expect(s.units['BG-Acolyte-1'].loc).toBe('pool');
    expect(s.gates.find((g) => g.area === 'WestAfrica')!.controller).toBeNull();
  });
  it('Feast and Passion give Power', () => {
    let s = createGame(['GC', 'YS'], 4);
    s.desecrated = ['Europe'];
    s.f.YS.spellbooks = ['Passion']; s.f.YS.reqsMet = ['YS_AwakenKing'];
    put(s, 'GC', 'DeepOne', 'Europe');
    const before = s.f.YS.power;
    s = act(s, 'GC', { type: 'capture', area: 'Europe', enemy: 'YS' });
    s = act(s, 'YS', { type: 'chooseCaptive', unit: 'YS-Acolyte-6' });
    expect(s.f.YS.power).toBe(before + 1);
    s = act(s, 'YS', { type: 'pass' });
    s = act(s, 'GC', { type: 'pass' });
    // YS: 5 Cultists + 2 Gate + 1 Feast = 8; GC 6 + 2 + captive 1 = 9
    expect(s.f.YS.power).toBe(8);
    expect(s.f.GC.power).toBe(9);
  });
});


it('checks every unit from every origin on both boards, allowing only CC a second edge', () => {
  for (const seats of [['GC','YS','CC'], ['BG','YS','CC'], ['GC','CC','YS','BG']] as FactionId[][]) {
    const s = createGame(seats), map = MAPS[s.map];
    for (const u of Object.values(s.units)) for (const origin of map.areas) {
      u.loc = origin;
      const next = map.adj[origin];
      const expected = new Set(next);
      if (u.faction === 'CC') for (const a of next) for (const b of map.adj[a]) expected.add(b);
      expected.delete(origin);
      expect(moveTargets(s, u)).toEqual(expected);
    }
  }
});

it('rejects a third edge, duplicate moves and unpaid moves without changing the board', () => {
  const s = createGame(['CC','YS']);
  const unit = 'CC-Acolyte-2', to = 'NorthPacific';
  for (const dest of MAPS[s.map].areas.filter(a => !moveTargets(s,s.units[unit]).has(a)))
    expect(apply(s,'CC',{type:'move',moves:[{unit,to:dest}]}).ok).toBe(false);
  expect(apply(s,'CC',{type:'move',moves:[{unit,to},{unit,to:'EastAfrica'}]}).ok).toBe(false);
  s.f.CC.power = 1;
  expect(apply(s,'CC',{type:'move',moves:[{unit,to},{unit:'CC-Acolyte-3',to}]}).ok).toBe(false);
  expect(s.units[unit].loc).toBe('SouthAsia');
});

describe('Capture (rulebook: Monsters take unguarded Cultists, Great Old Ones ignore Monsters)', () => {
  const all = ['GC', 'CC', 'BG', 'YS'] as FactionId[];
  const board = (captor: FactionId, piece: string, prey: FactionId, guard?: string) => {
    const s = createGame(all, 5);
    if (activePrompt(s)?.kind === 'direction') s.queue = [];
    for (const u of Object.values(s.units)) u.loc = 'pool';
    s.gates = []; s.phase = 'action'; s.current = captor;
    s.queue = [{ kind: 'action', faction: captor }];
    for (const f of all) { s.f[f].power = 5; s.f[f].reqsMet = FACTIONS[f].reqs.map((r) => r.id); }
    put(s, captor, piece, 'Arabia'); put(s, prey, 'Acolyte', 'Arabia');
    if (guard) put(s, prey, guard, 'Arabia');
    return apply(s, captor, { type: 'capture', area: 'Arabia', enemy: prey });
  };
  const pieces = (f: FactionId, k: string) => FACTIONS[f].units.filter((t) => UNIT_DEFS[t].kind === k);
  for (const a of all) for (const b of all.filter((x) => x !== a)) it(`${a} from ${b}`, () => {
    for (const m of pieces(a, 'monster')) {
      expect(board(a, m, b).ok, m).toBe(true);
      for (const g of [...pieces(b, 'monster'), ...pieces(b, 'goo')]) expect(board(a, m, b, g).ok, `${m} vs ${g}`).toBe(false);
    }
    for (const m of pieces(a, 'goo')) {
      expect(board(a, m, b).ok, m).toBe(true);
      for (const g of pieces(b, 'monster')) expect(board(a, m, b, g).ok, `${m} vs ${g}`).toBe(true);
      for (const g of pieces(b, 'goo')) expect(board(a, m, b, g).ok, `${m} vs ${g}`).toBe(false);
    }
    expect(board(a, 'Acolyte', b).ok).toBe(false);
  });
});

it('Scandinavia carries the Eurasian Desecration glyph', () => {
  const s = createGame(['YS', 'CC'], 3);
  put(s, 'YS', 'KingInYellow', 'Scandinavia');
  s.diceQueue = [1];
  expect(activePrompt(act(s, 'YS', { type: 'desecrate', gain: 'Undead' }))).toMatchObject({ kind: 'chooseSpellbook', req: 'YS_DesecrateEurasia' });
});

it('Black Goat can still Summon after her Action, and can end a turn of Summons only', () => {
  let s = createGame(['BG', 'YS'], 3);
  s.f.BG.power = 9; s.f.BG.reqsMet = FACTIONS.BG.reqs.map((r) => r.id);
  s.units['BG-Acolyte-6'].loc = 'pool';
  s = act(s, 'BG', { type: 'recruit', area: 'WestAfrica' });
  expect(s.current).toBe('BG');
  s = act(s, 'BG', { type: 'summon', unit: 'Ghoul', area: 'WestAfrica' });
  s = act(s, 'BG', { type: 'endTurn' });
  expect(s.current).toBe('YS');
});
