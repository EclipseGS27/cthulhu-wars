import {DatabaseSync} from 'node:sqlite';
import {it,expect} from 'vitest';
import {table,SCHEMA} from '../server/index.js';
import {MAPS} from '../src/engine/map.ts';
function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(SCHEMA);
 return {sql,prepare:q=>({bind:(...args)=>({
  first:()=>sql.prepare(q).get(...args),run:()=>({meta:sql.prepare(q).run(...args)})
 })})};
}
it('separates seat authority, resolves simultaneous claims and resumes a redacted game',async()=>{
 const db=database(), a='a'.repeat(32),b='b'.repeat(32),c='c'.repeat(32);
 const host=await (await table(db,{action:'create',token:a,seats:['GC','CC'],seat:'GC'})).json();
 const room=host.room;
 const request=(token,action,revision,cmd)=>table(db,{token,room,action,revision,cmd,seat:'CC'});
 const [one,two]=await Promise.all([request(b,'join',0),request(c,'join',0)]);
 expect([one.status,two.status]).toEqual([200,409]);
 expect((await one.json()).state.queue[0].faction).toBe('GC');
 expect((await (await request(c,'poll',-1)).json()).state).toBeUndefined();
 const start=JSON.parse(db.sql.prepare('SELECT payload FROM tables_v1').get().payload).state;
 expect(start.opts).toEqual({highPriests:false,duel:true,manual:true});
 const u=start.units['GC-Acolyte-2'], march={type:'move',moves:[{unit:u.id,to:MAPS[start.map].adj[u.loc][0]}]};
 expect((await request(b,'play',1,march)).ok).toBe(false);
 expect((await request(a,'play',1,march)).ok).toBe(true);
 expect((await request(b,'play',1,{type:'pass'})).status).toBe(409);
 const now=JSON.parse(db.sql.prepare('SELECT payload FROM tables_v1').get().payload).state;
 if(now.queue[0].faction==='GC') expect((await request(a,'play',2,{type:'endTurn'})).ok).toBe(true);
 const d=JSON.parse(db.sql.prepare('SELECT payload FROM tables_v1').get().payload);
 d.state.f.CC.elderSigns=[3];
 db.sql.prepare('UPDATE tables_v1 SET payload=?').run(JSON.stringify(d));
 const guest=await (await request(b,'poll',-1)).json(), owner=await (await request(a,'poll',-1)).json();
 expect(guest.me).toBe('CC');
 expect(guest.state.queue[0].faction).toBe('CC');
 expect(guest.state.f.CC.elderSigns).toEqual([3]);
 expect(owner.state.f.CC.elderSigns).toEqual([0]);
 expect(owner.state.rng).toBe(0);
 expect(JSON.stringify(owner)).not.toContain(b);
});
it('seats the newer factions online and lets each pick its starting Area in turn',async()=>{
 const db=database(), a='a'.repeat(32),b='b'.repeat(32);
 const {room}=await (await table(db,{action:'create',token:a,seats:['OW','WW'],seat:'OW'})).json();
 const ask=(token,action,revision,cmd)=>table(db,{token,room,action,revision,cmd,seat:'WW'});
 expect((await (await ask(b,'join',0)).json()).state.queue[0]).toMatchObject({kind:'setup',faction:'WW',areas:['ArcticOcean','Antarctica']});
 expect((await ask(a,'play',1,{type:'setup',area:'Asia'})).ok).toBe(false);
 expect((await ask(b,'play',1,{type:'setup',area:'Antarctica'})).ok).toBe(true);
 expect((await ask(a,'play',2,{type:'setup',area:'Asia'})).ok).toBe(true);
 const s=(await (await ask(a,'poll',-1)).json()).state;
 expect(s.gates.map(g=>g.area)).toEqual(['Antarctica','Asia']);
});

it('takes back your own open move, never the end of a turn or somebody else\'s move',async()=>{
 const db=database(), a='a'.repeat(32),b='b'.repeat(32);
 const {room}=await (await table(db,{action:'create',token:a,seats:['GC','CC'],seat:'GC'})).json();
 const ask=async(token,action,revision,cmd)=>{const r=await table(db,{token,room,action,revision,cmd,seat:'CC'});return {ok:r.ok,...await r.json()}};
 await ask(b,'join',0);
 const one=await ask(a,'play',1,{type:'recruit',area:'SouthPacific'}), built=one.ok?one:await ask(a,'play',1,{type:'summon',unit:'DeepOne',area:'SouthPacific'});
 expect(built.ok).toBe(true); expect(built.undo).toBe(1); expect(built.state.queue[0].faction).toBe('GC');
 expect((await ask(b,'undo',2)).ok).toBe(false);
 const back=await ask(a,'undo',2); expect(back.ok).toBe(true); expect(back.undo).toBe(0); expect(back.state.f.GC.power).toBe(8);
 await ask(a,'play',3,{type:'summon',unit:'DeepOne',area:'SouthPacific'}); const ended=await ask(a,'play',4,{type:'endTurn'});
 expect(ended.state.queue[0].faction).toBe('CC'); expect(ended.undo).toBe(0); expect((await ask(a,'undo',5)).ok).toBe(false);
});
