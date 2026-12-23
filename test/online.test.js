import {DatabaseSync} from 'node:sqlite';
import {it,expect} from 'vitest';
import {table,SCHEMA} from '../server/index.js';
import {activePrompt} from '../src/engine/engine.ts';
import {MAPS} from '../src/engine/map.ts';
function database(){
 const sql=new DatabaseSync(':memory:');
 sql.exec(SCHEMA);
 return {sql,prepare:q=>({bind:(...args)=>({
  first:()=>sql.prepare(q).get(...args),run:()=>({meta:sql.prepare(q).run(...args)})
 })})};
}
const a='a'.repeat(32),b='b'.repeat(32),c='c'.repeat(32);
const payload=db=>JSON.parse(db.sql.prepare('SELECT payload FROM tables_v1').get().payload);
/** A table with the host at seats[0] and, for each other seat, a ready friend. ask(who, action, extra) uses the latest revision unless given one. */
async function open(seats,{start=true,size=seats.length}={}){
 const db=database(), first=await (await table(db,{action:'create',token:a,size,seat:seats[0],name:' Ann \n'})).json();
 let revision=0;
 const ask=async(token,action,extra={},here)=>{const r=await table(db,{token,room:first.room,action,revision,...extra},undefined,here), j=await r.json(); if(r.ok&&j.revision!==undefined)revision=j.revision; return {ok:r.ok,status:r.status,...j}};
 for(const [i,f] of seats.slice(1).entries()){await ask([b,c][i],'join',{seat:f,name:['Bob','Cat'][i]});await ask([b,c][i],'ready',{on:true});}
 return {db,first,ask,game:start?await ask(a,'start'):undefined};
}
it('separates seat authority and resumes a redacted game',async()=>{
 const {db,first,ask}=await open(['GC','CC']);
 expect(first.room).toMatch(/^[A-HJ-NP-Z2-9]{6}$/); expect(first.names).toEqual({GC:'Ann'});
 expect((await ask(c,'poll',{revision:-1})).state).toBeUndefined();
 const start=payload(db).state, rev=(await ask(a,'poll',{revision:-1})).revision;
 expect(start.opts).toEqual({highPriests:false,duel:true,manual:true,openPicks:true});
 const u=start.units['GC-Acolyte-2'], march={type:'move',moves:[{unit:u.id,to:MAPS[start.map].adj[u.loc][0]}]};
 expect((await ask(b,'play',{cmd:march})).ok).toBe(false);
 expect((await ask(c,'play',{cmd:march})).status).toBe(403);
 expect((await ask(a,'play',{cmd:march})).ok).toBe(true);
 expect((await ask(b,'play',{cmd:{type:'pass'},revision:rev})).status).toBe(409);
 if(payload(db).state.queue[0].faction==='GC') expect((await ask(a,'play',{cmd:{type:'endTurn'}})).ok).toBe(true);
 const d=payload(db); d.state.f.CC.elderSigns=[3];
 db.sql.prepare('UPDATE tables_v1 SET payload=?').run(JSON.stringify(d));
 const guest=await ask(b,'poll',{revision:-1}), owner=await ask(a,'poll',{revision:-1});
 expect(guest.me).toBe('CC'); expect(guest.state.queue[0].faction).toBe('CC');
 expect(guest.state.f.CC.elderSigns).toEqual([3]); expect(owner.state.f.CC.elderSigns).toEqual([0]);
 expect(owner.state.rng).toBe(0); expect(JSON.stringify([owner,guest])).not.toMatch(/([abc])\1{31}/);
});
it('seats people in the lobby: one per faction, host in charge, everyone ready before the start',async()=>{
 const {ask}=await open(['GC'],{start:false,size:3});
 const [one,two]=await Promise.all([ask(b,'join',{seat:'CC'}),ask(c,'join',{seat:'CC'})]);
 expect([one,two].filter(r=>r.ok).length).toBe(1);
 const late=one.ok?c:b, early=one.ok?b:c;
 expect((await ask(late,'say',{text:'hi'})).ok).toBe(false);
 expect((await ask(early,'join',{seat:'YS'})).seats).toEqual(['GC','YS']); // changing seat frees the old one
 expect((await ask(early,'bot',{seat:'BG',bot:'hard'})).ok).toBe(false);
 expect((await ask(a,'bot',{seat:'BG',bot:'hard'})).bots).toEqual({BG:'hard'});
 expect((await ask(late,'join',{seat:'CC'})).error).toBe('The table is full');
 expect((await ask(a,'start')).error).toBe('Somebody is not ready');
 expect((await ask(early,'ready',{on:true})).ready).toEqual(['YS']);
 expect((await ask(a,'rules',{options:{highPriests:true}})).ready).toEqual([]);
 expect((await ask(a,'rules',{size:2})).ok).toBe(false);
 await ask(early,'ready',{on:true});
 expect((await ask(early,'start')).ok).toBe(false);
 expect((await ask(a,'leave')).host).toBe('YS'); // the host's chair passes on
 expect((await ask(a,'start')).ok).toBe(false);
 expect((await ask(early,'join',{seat:'GC'})).ok).toBe(true); await ask(early,'bot',{seat:'CC',bot:'easy'});
 const game=await ask(early,'start'); expect(game.stage).toBe('play'); expect(game.seats).toEqual(['GC','CC','BG']); expect(game.state.opts.highPriests).toBe(true);
 expect((await ask(late,'join',{seat:'YS'})).ok).toBe(false);
});
it('talk never gets in the way of a move, and is kept short',async()=>{
 const {db,ask,game}=await open(['GC','CC']);
 const said=await ask(b,'say',{text:'  good\n luck '+'x'.repeat(400)});
 expect(said.game).toBe(game.game); expect(said.chat[0]).toMatchObject({f:'CC',name:'Bob'}); expect(said.chat[0].text.length).toBe(160);
 const u=payload(db).state.units['GC-Acolyte-2'], to=MAPS[game.state.map].adj[u.loc][0];
 const move=await ask(a,'play',{revision:game.revision,cmd:{type:'move',moves:[{unit:u.id,to}]}}); // sent before the message arrived
 expect(move.ok).toBe(true); expect(move.was).toBe(game.game);
 for(let i=0;i<5;i++) await ask(b,'say',{text:'x'}); expect((await ask(b,'say',{text:'x'})).ok).toBe(false);
});
it('plays bot seats, covers for a player who is gone and gives the seat back',async()=>{
 const {db,ask}=await open(['CC'],{start:false,size:2});
 await ask(a,'bot',{seat:'GC',bot:'easy'}); expect((await ask(a,'start')).waiting).toBe('GC');
 for(let i=0;i<40&&activePrompt(payload(db).state)?.faction==='GC';i++) expect((await ask(a,'step')).event.f).toBe('GC');
 expect((await ask(a,'step')).ok).toBe(false);
 const t=await open(['GC','CC']);
 expect((await t.ask(b,'stand',{seat:'GC'},new Set([a,b]))).ok).toBe(false); // still here
 expect((await t.ask(b,'stand',{seat:'GC'},new Set([b]))).bots).toEqual({GC:'normal'});
 expect((await t.ask(b,'step')).ok).toBe(true);
 expect((await t.ask(a,'play',{cmd:{type:'pass'}})).error).toBe('A bot is playing your seat');
 expect((await t.ask(a,'sit')).bots).toEqual({});
});
it('returns to the lobby for another game and keeps count of the wins',async()=>{
 const {db,ask}=await open(['GC','CC']);
 expect((await ask(a,'again')).ok).toBe(false);
 const d=payload(db); d.state.phase='over'; d.state.winners=['GC']; d.wins={[a]:1}; db.sql.prepare('UPDATE tables_v1 SET payload=?').run(JSON.stringify(d));
 const back=await ask(b,'again'); expect(back.stage).toBe('lobby'); expect(back.wins).toEqual({GC:1,CC:0}); expect(back.state).toBeUndefined();
 await ask(b,'ready',{on:true}); expect((await ask(a,'start')).stage).toBe('play');
});
it('still opens a table and an invite link from before lobbies',async()=>{
 const db=database(), id='d'.repeat(32);
 db.sql.prepare('INSERT INTO tables_v1 VALUES (?,0,?,0)').run(id,JSON.stringify({seats:['GC','CC'],players:{GC:a},options:{highPriests:false,duel:true,manual:true}}));
 const r=await (await table(db,{action:'join',room:id,token:b,seat:'CC',revision:0})).json();
 expect(r).toMatchObject({room:id,size:2,seats:['GC','CC'],host:'GC',stage:'lobby'});
});
it('seats the newer factions online and lets each pick its starting Area in turn',async()=>{
 const {ask,game}=await open(['OW','WW']);
 expect((await ask(b,'poll',{revision:-1})).state.queue[0]).toMatchObject({kind:'setup',faction:'WW',areas:['ArcticOcean','Antarctica']}); expect(game.ok).toBe(true);
 expect((await ask(a,'play',{cmd:{type:'setup',area:'Asia'}})).ok).toBe(false);
 expect((await ask(b,'play',{cmd:{type:'setup',area:'Antarctica'}})).ok).toBe(true);
 expect((await ask(a,'play',{cmd:{type:'setup',area:'Asia'}})).ok).toBe(true);
 expect((await ask(a,'poll',{revision:-1})).state.gates.map(g=>g.area)).toEqual(['Antarctica','Asia']);
});
it('takes back your own open move, never the end of a turn or somebody else\'s move',async()=>{
 const {ask}=await open(['GC','CC']);
 const built=await ask(a,'play',{cmd:{type:'summon',unit:'DeepOne',area:'SouthPacific'}});
 expect(built.ok).toBe(true); expect(built.undo).toBe(1); expect(built.state.queue[0].faction).toBe('GC');
 expect((await ask(b,'undo')).ok).toBe(false);
 const back=await ask(a,'undo'); expect(back.ok).toBe(true); expect(back.undo).toBe(0); expect(back.state.f.GC.power).toBe(8);
 await ask(a,'play',{cmd:{type:'summon',unit:'DeepOne',area:'SouthPacific'}}); const ended=await ask(a,'play',{cmd:{type:'endTurn'}});
 expect(ended.state.queue[0].faction).toBe('CC'); expect(ended.undo).toBe(0); expect((await ask(a,'undo')).ok).toBe(false);
});
it('hands a finished turn back only if the next player allows it, and only before they move',async()=>{
 const {ask}=await open(['GC','CC']), summon={cmd:{type:'summon',unit:'DeepOne',area:'SouthPacific'}}, end={cmd:{type:'endTurn'}};
 expect((await ask(a,'ask')).ok).toBe(false);
 await ask(a,'play',summon); const ended=await ask(a,'play',end); expect(ended.appeal).toEqual({f:'GC',by:'CC',stage:'open'});
 expect((await ask(b,'ask')).ok).toBe(false); expect((await ask(b,'answer',{on:true})).ok).toBe(false);
 const game=ended.game, asked=await ask(a,'ask'); expect(asked.appeal.stage).toBe('asked'); expect(asked.game).toBe(game); // the next player's move is not cancelled by the question
 expect((await ask(a,'answer',{on:true})).ok).toBe(false);
 const given=await ask(b,'answer',{on:true}); expect(given.state.queue[0].faction).toBe('GC'); expect(given.state.f.GC.power).toBe(8); expect(given.rewound).toBe(true); expect(given.appeal).toBeUndefined();
 await ask(a,'play',summon); await ask(a,'play',end); await ask(a,'ask'); const no=await ask(b,'answer',{on:false}); expect(no.appeal.stage).toBe('refused'); expect(no.state.queue[0].faction).toBe('CC'); expect((await ask(a,'ask')).ok).toBe(false);
 const u=Object.values(no.state.units).find(x=>x.faction==='CC'&&x.type==='Acolyte'); await ask(b,'play',{cmd:{type:'summon',unit:'Nightgaunt',area:u.loc}});
 expect((await ask(b,'poll',{revision:-1})).appeal).toBeUndefined(); expect((await ask(b,'answer',{on:true})).ok).toBe(false);
});
it('a bot that is up next hands the turn back at once',async()=>{
 const {ask}=await open(['GC'],{size:2,start:false}); await ask(a,'bot',{seat:'CC',bot:'easy'}); await ask(a,'start');
 let s=(await ask(a,'poll',{revision:-1})).state; for(let i=0;i<9&&s.queue[0].faction!=='GC';i++) s=(await ask(a,'step')).state;
 if(s.queue[0].kind==='direction') s=(await ask(a,'play',{cmd:{type:'direction',dir:1}})).state;
 const power=s.f.GC.power; await ask(a,'play',{cmd:{type:'summon',unit:'DeepOne',area:'SouthPacific'}}); await ask(a,'play',{cmd:{type:'endTurn'}});
 const back=await ask(a,'ask'); expect(back.ok).toBe(true); expect(back.state.queue[0].faction).toBe('GC'); expect(back.state.f.GC.power).toBe(power);
});
/** Two armies side by side, with Great Cthulhu to act and the dice known. */
async function war(dice){
 const t=await open(['GC','CC']), d=payload(t.db), s=d.state, at='SouthPacific', bring=(f,type,n)=>Object.values(s.units).filter(u=>u.faction===f&&u.type===type).slice(0,n).forEach(u=>{u.loc=at});
 bring('GC','Shoggoth',1); bring('CC','FlyingPolyp',2); s.phase='action'; s.current='GC'; s.queue=[{kind:'action',faction:'GC'}]; s.f.GC.power=9; s.diceQueue=dice; d.back=[];
 t.db.sql.prepare('UPDATE tables_v1 SET payload=?').run(JSON.stringify(d)); return {...t,at};
}
it('takes back steps inside a Battle, but never the dice',async()=>{
 const {db,ask,at}=await war([5,5,5,5]);
 const start=await ask(a,'play',{cmd:{type:'battle',area:at,enemy:'CC'}}); expect(start.ok).toBe(true); expect(start.undo).toBe(0); // the dice are down
 let s=payload(db).state; const p=activePrompt(s); expect(p.kind).toBe('assign');
 const who=f=>f==='GC'?a:b, own=(f,n)=>Object.fromEntries(Object.values(payload(db).state.units).filter(u=>u.faction===f&&u.loc===at).slice(0,n).map(u=>[u.id,['pain']]));
 const n=k=>payload(db).state.battle.results[k].pains, first=p.faction, second=first==='GC'?'CC':'GC';
 const one=await ask(who(first),'play',{cmd:{type:'assign',results:own(first,n(p.side))}}); expect(one.ok).toBe(true); expect(one.undo).toBe(1);
 expect((await ask(who(second),'undo')).ok).toBe(false);
 const back=await ask(who(first),'undo'); expect(back.ok).toBe(true); expect(activePrompt(back.state)).toMatchObject({kind:'assign',faction:first}); expect(back.state.battle.rolls.A).toEqual(start.state.battle.rolls.A); expect(back.undo).toBe(0);
 await ask(who(first),'play',{cmd:{type:'assign',results:own(first,n(p.side))}});
 const q=activePrompt(payload(db).state), two=await ask(who(second),'play',{cmd:{type:'assign',results:own(second,n(q.side))}}); expect(two.ok).toBe(true);
 expect((await ask(who(first),'undo')).ok).toBe(false); // the other side has answered
});
it('lets the others play on while someone chooses a Spellbook, and the choice does not disturb them',async()=>{
 const {db,ask}=await open(['GC','CC','BG']), d=payload(db); let s=d.state; s.phase='action'; s.current='GC'; s.queue=[{kind:'action',faction:'GC'}]; s.f.GC.power=9; s.events.push({faction:'CC',req:'CC_Capture'}); s.f.CC.reqsMet=['CC_Pay4'];
 db.sql.prepare('UPDATE tables_v1 SET payload=?').run(JSON.stringify(d));
 const deep={cmd:{type:'summon',unit:'DeepOne',area:'SouthPacific'}}, one=await ask(a,'play',deep); expect(one.state.picks).toHaveLength(1); expect(one.waiting).toBe('GC'); expect(one.undo).toBe(1);
 const took=await ask(b,'play',{cmd:{type:'chooseSpellbook',spellbook:'Madness'}}); expect(took.ok).toBe(true); expect(took.event.pick).toBe(true); expect(took.undo).toBe(1);
 const again=await ask(b,'undo'); expect(again.state.f.CC.spellbooks).toEqual([]); expect(again.state.picks).toHaveLength(1);
 const last=await ask(b,'play',{cmd:{type:'chooseSpellbook',spellbook:'Abduct'}});
 const end=await ask(a,'play',{revision:one.revision,cmd:{type:'endTurn'}}); expect(end.ok).toBe(true); expect(end.state.f.CC.spellbooks).toEqual(['Abduct']); // sent before the choice arrived
 expect(last.ok).toBe(true); expect((await ask(b,'undo')).ok).toBe(false);
});
