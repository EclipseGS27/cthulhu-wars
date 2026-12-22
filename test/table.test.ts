import {describe,it,expect} from 'vitest';
import {formation,areaAt,zone,height} from '../client/formation';
import {MAPS} from '../src/engine/map';
import {die,result} from '../client/dice';
describe('table geometry',()=>{
 for(const map of ['3p','4p'] as const) for(const a of MAPS[map].areas) it(map+' '+a,()=>{
  const [x,y]=zone(map,a);
  expect(areaAt(map,x,y)).toBe(a);
  for(const count of [1,5,13,32,64]){
   const group=formation(map,a,count,true);
   expect(new Set(group.map(p=>p.join(','))).size).toBe(count);
   for(const [u,v] of group)expect(areaAt(map,u,v)).toBe(a);
  }
 });
 it('distinguishes each silhouette height',()=>expect(new Set(Object.values(height)).size).toBe(18));
 it('renders the six engine outcomes',()=>{
  expect([1,2,3,4,5,6].map(result)).toEqual(['miss','miss','miss','pain','pain','kill']);
  for(let i=1;i<=6;i++)expect(die(i,0)).toContain('Rolled '+i);
 });
});
