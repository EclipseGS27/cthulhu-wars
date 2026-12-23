import { expect, test } from 'vitest';
import { wakings } from '../client/awaken';
import { ok, put, table, us } from './rules-helpers';
import { UNIT_DEFS, type FactionId } from '../src/engine/data';
import type { GameState } from '../src/engine/types';
const agree = (s: GameState, f: FactionId) => { s.queue = [{ kind: 'action', faction: f }]; s.current = f; for (const w of wakings(s, f)) { const sacrifice = w.unit === 'ShubNiggurath' ? us(s, f).filter((u) => UNIT_DEFS[u.type].kind === 'cultist' && u.loc !== 'pool').slice(0, 2).map((u) => u.id) : undefined, can = !!w.area && ok(s, f, { type: 'awaken', unit: w.unit, area: w.area, sacrifice }); expect([f, w.unit, w.ready]).toEqual([f, w.unit, can]); } };
test('the awakening marker agrees with the rules', () => {
  for (const seats of [['GC', 'CC', 'BG', 'YS'], ['OW', 'SL', 'WW', 'GC']] as FactionId[][]) for (const power of [20, 5, 3]) {
    const s = table(seats, seats[0]); for (const f of seats) s.f[f].power = power; for (const f of seats) agree(s, f);
    if (seats[0] === 'OW') { put(s, 'OW', 'SpawnOfYog', 'Europe'); put(s, 'SL', 'FormlessSpawn', 'Europe'); s.f.WW.awakened.RhanTegoth = true; } else { const g = s.gates.find((x) => x.controller && s.units[x.controller].faction === 'YS')!; put(s, 'YS', 'KingInYellow', g.area); us(s, 'BG', 'Acolyte').slice(1).forEach((u) => { u.loc = 'pool'; }); }
    for (const f of seats) agree(s, f);
    s.gates = []; for (const f of seats) agree(s, f);
  }
});
