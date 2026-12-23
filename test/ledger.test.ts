import {describe,it,expect} from 'vitest';
import {createGame} from '../src/engine/engine';
import {ledger,guide} from '../client/ledger';
import {BOOK_TEXT} from '../client/cards';
import type {FactionId} from '../src/engine/data';
import type {GameState} from '../src/engine/types';

describe('public player reference',()=>{
 const page=(s:GameState,f:FactionId)=>ledger(s,f,BOOK_TEXT,'Overview',()=>'Combat: 1',()=>'',()=>1);
 it('accounts for the minimum after losing a Gate and Cultists',()=>{
  const s=createGame(['GC','CC'],1);
  s.gates=s.gates.filter(g=>g.area!=='SouthPacific');
  for(const u of Object.values(s.units)) if(u.faction==='GC')u.loc='pool';
  expect(page(s,'GC')).toContain('Gather Power</span><em>+4</em>');
 });
 it('shows how many Elder Signs a faction holds, never their values',()=>{
  const s=createGame(['GC','CC'],1);
  s.f.GC.elderSigns=[0,0,0];
  const before=page(s,'GC')+guide(s);
  s.f.GC.elderSigns=[1,2,3];
  expect(page(s,'GC')+guide(s)).toBe(before);
 });
 it('counts Feast, abandoned Gates and captured enemies',()=>{
  const s=createGame(['YS','CC','GC'],2);
  s.desecrated=['Europe'];
  s.gates.find(g=>g.area==='Asia')!.controller=null;
  Object.assign(s.units['CC-Acolyte-2'],{loc:'captured',capturedBy:'YS'});
  expect(page(s,'YS')).toContain('Gather Power</span><em>+11</em>');
 });
});
