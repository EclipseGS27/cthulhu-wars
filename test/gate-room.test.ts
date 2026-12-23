import { describe, expect, it } from 'vitest';
import { GATE, UNIT, areaAt, formation, height, spread, zone, type Stand } from '../client/formation';
import { MAPS } from '../src/engine/map';
import type { UnitType } from '../src/engine/data';

// A Gate is solid rock: its keeper stands inside, everyone else around it.
const crowds: UnitType[][] = [
  ['Acolyte', 'Acolyte'], ['Acolyte', 'Acolyte', 'Acolyte', 'Acolyte', 'Acolyte', 'Acolyte'], ['Starspawn', 'Shoggoth', 'DeepOne', 'DeepOne', 'Acolyte', 'Acolyte', 'Acolyte'],
  ['Cthulhu', 'Starspawn', 'Acolyte', 'Acolyte'], ['Hastur', 'KingInYellow', 'Byakhee', 'Undead', 'Undead', 'Acolyte'],
];
describe('room around a Gate', () => {
  it('keeps every other unit off the rock, in every Area of every map', () => {
    let strayed = 0, all = 0;
    for (const map of Object.keys(MAPS) as (keyof typeof MAPS)[]) for (const a of MAPS[map].areas) for (const crowd of crowds) {
      const [gx, gy] = zone(map, a), slots = formation(map, a, crowd.length - 1, true), sorted = [...crowd].sort((x, y) => height[y] - height[x]);
      const list: Stand[] = sorted.map((type, i) => ({ id: `${i}`, type, area: a, ...(i === sorted.length - 1 ? { x: gx, y: gy, pinned: true } : { x: slots[i][0], y: slots[i][1] }) }));
      const at = spread(map, list, [a]);
      list.forEach((s) => { const p = at.get(s.id)!; if (s.pinned) { expect(Math.hypot(p.x - gx, p.y - gy)).toBeLessThan(2); return; }
        all++; expect(Math.hypot(p.x - gx, p.y - gy), `${map} ${a} ${s.type}`).toBeGreaterThan(GATE + height[s.type] * .2 * UNIT * p.scale * .9); if (areaAt(map, p.x, p.y) !== a) strayed++; });
    }
    expect(strayed / all).toBeLessThan(.02);
  });
});
