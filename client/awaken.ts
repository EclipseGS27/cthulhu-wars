// How close each Great Old One is to waking: the conditions of its card, checked against the table as it stands.
import { UNIT_DEFS, FACTIONS, type FactionId, type UnitType } from '../src/engine/data';
import { AREAS, isArea, type AreaId } from '../src/engine/map';
import { hasAbility, iceTax } from '../src/engine/engine';
import type { GameState } from '../src/engine/types';

export interface Waking { unit: UnitType; cost: number; steps: { text: string; ok: boolean; now: string }[]; ready: boolean; area: AreaId | null }
export function wakings(s: GameState, f: FactionId): Waking[] {
  const st = s.f[f], mine = Object.values(s.units).filter((u) => u.faction === f), map = mine.filter((u) => isArea(u.loc)), at = (t: UnitType) => map.filter((u) => u.type === t).map((u) => u.loc as AreaId);
  const yog = Object.values(s.units).find((u) => u.type === 'YogSothoth' && isArea(u.loc)), own = [...s.gates.filter((g) => g.controller && s.units[g.controller].faction === f).map((g) => g.area), ...(yog?.faction === f ? [yog.loc as AreaId] : [])], gate = (a: AreaId) => s.gates.some((g) => g.area === a) || yog?.loc === a, name = (a?: AreaId | null) => a ? AREAS[a].name : '';
  const poles: AreaId[] = ['ArcticOcean', 'Antarctica'];
  return FACTIONS[f].units.filter((t) => UNIT_DEFS[t].kind === 'goo' && mine.some((u) => u.type === t && u.loc === 'pool')).map((unit) => {
    const steps: Waking['steps'] = []; let spots: AreaId[] = []; const step = (text: string, ok: boolean, now: string) => { steps.push({ text, ok, now }); };
    const held = () => { spots = own; step('A Gate you control', own.length > 0, own.length ? name(own[0]) + (own.length > 1 ? ` and ${own.length - 1} more` : '') : 'none yet'); };
    if (unit === 'Cthulhu') { const ok = gate('SouthPacific'); if (ok) spots = ['SouthPacific']; step('A Gate in the South Pacific, anyone\'s', ok, ok ? 'it stands' : 'no Gate there'); }
    if (unit === 'Nyarlathotep') held();
    if (unit === 'ShubNiggurath') { held(); const n = map.filter((u) => UNIT_DEFS[u.type].kind === 'cultist').length; step('2 Cultists on the map to give up', n >= 2, `${n} on the map`); }
    if (unit === 'KingInYellow') { spots = [...new Set(map.map((u) => u.loc as AreaId))].filter((a) => !gate(a)); step('One of your Units in an Area with no Gate', spots.length > 0, spots.length ? name(spots[0]) : 'none yet'); }
    if (unit === 'Hastur') { const king = at('KingInYellow'); spots = king.filter((a) => own.includes(a)); step('The King in Yellow on the map', king.length > 0, king.length ? name(king[0]) : 'not awake'); step('A Gate you control in his Area', spots.length > 0, spots.length ? name(spots[0]) : 'not yet'); }
    if (unit === 'YogSothoth') { spots = at('SpawnOfYog'); step('A Spawn of Yog-Sothoth on the map', spots.length > 0, spots.length ? name(spots[0]) : 'none yet'); }
    if (unit === 'Tsathoggua') { spots = at('FormlessSpawn'); step('A Formless Spawn on the map', spots.length > 0, spots.length ? name(spots[0]) : 'none yet'); }
    if (unit === 'RhanTegoth') spots = poles;
    if (unit === 'Ithaqua') { step('Rhan Tegoth Awakened before', !!st.awakened.RhanTegoth, st.awakened.RhanTegoth ? 'done' : 'not yet'); spots = poles.filter(gate); step('A Gate in the Arctic Ocean or Antarctica', spots.length > 0, spots.length ? name(spots[0]) : 'none yet'); }
    const base = st.awakened[unit] && (unit === 'Cthulhu' || (unit === 'Tsathoggua' && hasAbility(s, f, 'GC'))) ? 4 : UNIT_DEFS[unit].cost; let area: AreaId | null = null, ice = 0;
    for (const a of spots) { const n = iceTax(s, f, [a]); if (!area || n < ice) { area = a; ice = n; } }
    const cost = base + ice; step(`${cost} Power${ice ? ', 1 of it for the Ice Age' : ''}`, st.power >= cost, `you have ${st.power}`);
    return { unit, cost, steps, ready: steps.every((x) => x.ok), area };
  });
}
