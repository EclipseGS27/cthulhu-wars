import {describe,it,expect} from 'vitest';
import {createGame} from '../src/engine/engine';
import {ledger,guide} from '../client/ledger';
import type {SpellbookId} from '../src/engine/data';

describe('public player reference',()=>{
 const books={} as Record<SpellbookId,string>;
 it('accounts for the minimum after losing a Gate and Cultists',()=>{
  const s=createGame(['GC','CC'],1);
  s.gates=s.gates.filter(g=>g.area!=='SouthPacific');
  for(const u of Object.values(s.units)) if(u.faction==='GC')u.loc='pool';
  expect(ledger(s,'GC',books)).toContain('Gather Power · 4');
 });
 it('keeps private signs off public sheets',()=>{
  const s=createGame(['GC','CC'],1);
  const before=ledger(s,'GC',books)+guide(s);
  s.f.GC.elderSigns=[1,2,3];
  expect(ledger(s,'GC',books)+guide(s)).toBe(before);
 });
 it('counts Feast, abandoned Gates and captured enemies',()=>{
  const s=createGame(['YS','CC','GC'],2);
  s.desecrated=['Europe'];
  s.gates.find(g=>g.area==='Asia')!.controller=null;
  Object.assign(s.units['CC-Acolyte-2'],{loc:'captured',capturedBy:'YS'});
  expect(ledger(s,'YS',books)).toContain('Gather Power · 11');
 });
});
