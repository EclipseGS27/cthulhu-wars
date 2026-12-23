import {bookName,FACTIONS,UNIT_DEFS,type FactionId,type UnitType,type SpellbookId} from '../src/engine/data';
import {AREAS,isArea} from '../src/engine/map';
import type {GameState} from '../src/engine/types';
import {glyph,medal} from './insignia';
import {FACTION_TEXT,OATH_TEXT,face} from './cards';
import {SHORT} from './short';
import {gateCount,hasAbility,unitTypes} from '../src/engine/engine';

export const portrait=(f:FactionId,t:UnitType)=>`<img class="portrait" alt="" src="./units/${face(f,t)}.webp">`;
export const patron:Record<FactionId,UnitType>={GC:'Cthulhu',BG:'ShubNiggurath',CC:'Nyarlathotep',YS:'Hastur',OW:'YogSothoth',SL:'Tsathoggua',WW:'Ithaqua'};
export const held=(s:GameState,f:FactionId)=>s.gates.filter(g=>g.controller&&s.units[g.controller].faction===f);
const art:Record<FactionId,string>={GC:'wave',CC:'wing',BG:'claw',YS:'flower',OW:'BeyondOne',SL:'Lethargy',WW:'Hibernate'};
function income(s:GameState,f:FactionId){
 const all=Object.values(s.units), field=all.filter(u=>u.faction===f&&isArea(u.loc));
 const books=s.f[f].spellbooks;
 const parts:Record<string,number>={
  Cultists:field.filter(u=>UNIT_DEFS[u.type].kind==='cultist').length+(f==='SL'&&s.slumber?.controller?1:0),
  'Controlled Gates':gateCount(s,f)*2,
  'Abandoned Gates':s.gates.filter(g=>!g.controller).length+(s.slumber&&!s.slumber.controller?1:0),
  Captives:all.filter(u=>u.loc==='captured'&&u.capturedBy===f).length
 };
 if(books.includes('RedSign')) parts['Red Sign']=field.filter(u=>u.type==='DarkYoung').length;
 if(s.f[f].hibernating) parts.Hibernate=s.f[f].power;
 if(hasAbility(s,f,'YS')) parts.Feast=s.desecrated.filter(a=>field.some(u=>u.loc===a)).length;
 if(books.includes('YhaNthlei')&&all.some(u=>u.type==='Cthulhu'&&(isArea(u.loc)||u.loc==='submerged')))
  parts["Y'ha Nthlei"]=s.gates.filter(g=>AREAS[g.area].ocean&&g.controller&&s.units[g.controller].faction!==f).length;
 return {parts,total:Object.values(parts).reduce((a,b)=>a+b,0)};
}

export const TABS=['Overview','Spellbooks','Units','Powers'] as const;
/** "Name (When): rule" split into its parts. */
export const rule=(t:string)=>{const m=t.match(/^([^:(]+?)(?: \(([^)]*)\))?: ([\s\S]*)$/);return m?{name:m[1],when:m[2]??'',text:m[3]}:{name:'',when:'',text:t};};
/** Everything about one faction, on four pages. combat: how a Unit fights, in words. */
export function ledger(s:GameState,f:FactionId,book:Record<SpellbookId,string>,tab:string,combat:(t:UnitType)=>string,progress:(id:string)=>string,cost:(t:UnitType)=>number){
 const def=FACTIONS[f],st=s.f[f],units=Object.values(s.units).filter(u=>u.faction===f);
 const {parts,total}=income(s,f),floor=Math.ceil(Math.max(...s.seats.map(x=>income(s,x).total))/2),gather=Math.max(total,floor);
 const gates=[...held(s,f).map(g=>AREAS[g.area].name),...(f==='OW'&&units.some(u=>u.type==='YogSothoth'&&isArea(u.loc))?['Yog-Sothoth himself']:f==='SL'&&s.slumber?['one asleep on the Faction Card']:[])];
 const count=st.spellbooks.length, sect=(icon:string,h:string,side='')=>`<h3>${icon}<span>${h}</span>${side?`<em>${side}</em>`:''}</h3>`;
 const row=(k:string,n:number)=>`<tr class="${n?'':'none'}"><td>${k}</td><td>${n?`+${n}`:'0'}</td></tr>`;
 const body=tab==='Spellbooks'?`<div class="fpBooks">${def.spellbooks.map(b=>{const r=rule(book[b]),has=st.spellbooks.includes(b),used=st.spent?.includes(b);return `<article class="${has?'has':''}">${medal(b)}<div><h4>${bookName(b)}</h4><small>${r.when}${r.when?' · ':''}${used?'Used up':has?'Active':'Not taken yet'}</small><p>${r.text}</p></div></article>`;}).join('')}</div>`
 :tab==='Units'?`<div class="fpUnits">${unitTypes(s,f).map(t=>{const all=units.filter(u=>u.type===t),n=(test:(u:typeof all[0])=>boolean)=>all.filter(test).length,d=UNIT_DEFS[t],r=rule(combat(t));return `<article><img alt="" src="./units/${face(f,t)}.webp"><div><h4>${d.name}</h4><small>${d.kind==='goo'?'Great Old One':d.kind==='monster'?'Monster':'Cultist'} · costs ${cost(t)} Power</small>
   <p class="fpNums"><b>${n(u=>isArea(u.loc))}</b> on the map<b>${n(u=>u.loc==='pool')}</b> left to bring in${n(u=>u.loc==='captured')?`<b>${n(u=>u.loc==='captured')}</b> captured`:''}</p><p><b>Combat</b> ${r.text}</p></div></article>`;}).join('')}</div>`
 :tab==='Powers'?`<div class="fpPowers">${[{h:'Faction power',icon:medal(art[f]),list:[FACTION_TEXT[f].ability]},...FACTION_TEXT[f].goos.map(g=>({h:g.name,icon:'',list:[g.awaken,g.combat,...g.abilities]})),...(s.opts?.highPriests?[{h:'High Priest',icon:glyph('cult'),list:[OATH_TEXT]}]:[])].map(x=>`<section>${sect(x.icon,x.h)}${x.list.map(l=>{const r=rule(l);return `<p>${r.name?`<b>${r.name}</b>${r.when?` <i>${r.when}</i>`:''}<br>`:''}${r.text}</p>`;}).join('')}</section>`).join('')}</div>`
 :`<div class="fpOver"><section>${sect(medal('archive'),'Tasks',`${st.reqsMet.length} of 6 done`)}<p class="fpNote">Each finished task earns one Spellbook.</p><ol class="fpTasks">${[...def.reqs].sort((a,b)=>Number(st.reqsMet.includes(a.id))-Number(st.reqsMet.includes(b.id))).map(r=>{const done=st.reqsMet.includes(r.id),p=done?'':progress(r.id);return `<li class="${done?'done':''}"><i>${done?'✓':''}</i><div><b>${SHORT[r.id]??''}</b>${done?'':`<p>${r.text}</p>`}${p?`<small>${p}</small>`:''}</div></li>`;}).join('')}</ol></section>
  <section>${sect(glyph('power'),'Gather Power',`+${gather}`)}<p class="fpNote">Next turn, if the board stays as it is.</p><table>${Object.entries(parts).map(([k,n])=>row(k,n)).join('')}${floor>total?row('Raised to half of the richest player',floor-total):''}</table>
  ${sect(glyph('gate'),'Gates',String(gateCount(s,f)))}<p class="fpGates">${gates.map(g=>`<span>${g}</span>`).join('')||'None. Gates give 2 Power and 1 Doom every turn.'}</p></section></div>`;
 return `<div class="fp"><nav class="fpSeats" aria-label="Factions">${s.seats.map(x=>`<button data-seat="${x}" class="${x===f?'on':''}" title="${FACTIONS[x].name}" aria-label="${FACTIONS[x].name}">${medal(x)}</button>`).join('')}</nav>
 <aside><img class="fpGod" alt="" src="./units/${patron[f]}.webp"><h2>${def.name}</h2><dl>${[['power','Power',st.power],['doom','Doom',st.doom],['gate','Gates',gateCount(s,f)],['sign','Elder Signs',st.elderSigns.length]].map(([g,k,n])=>`<div>${glyph(g as string)}<dd>${n}</dd><dt>${k}</dt></div>`).join('')}</dl>
 <p class="fpWin ${count===6?'ok':''}">${count===6?'<b>Can win.</b> All six Spellbooks, and any number of Battles in a turn.':`<b>${count} of 6 Spellbooks.</b> Cannot win before it has all six.`}</p></aside>
 <main><div class="fpTabs" role="tablist">${TABS.map(x=>`<button role="tab" aria-selected="${x===tab}" data-tab="${x}" class="${x===tab?'on':''}">${x}</button>`).join('')}</div><div class="fpBody">${body}</div></main></div>`;
}

export function guide(s:GameState) {
 const r=s.ritual;
 const price=r.instantDeath?10:r.track[r.pos];
 return `<section class="guide"><h2>Turn ${s.turn} · Player aid</h2>
 <p>Select a faction at the top of the table to see its Power breakdown, available pieces and Spellbooks.</p>
 <h3>${glyph('power')} Gather Power</h3>
 One per Cultist on the map, two per controlled Gate, one per abandoned Gate and one per captive sacrificed. Add faction bonuses. Each faction gets at least half the highest total, rounded up.
 <h3>${glyph('ritual')} First player and Doom</h3>
 Skip Doom on turn one. On later turns the player with most Power chooses direction. The previous first player breaks ties. Each controlled Gate scores 1 Doom. Each player may then perform one Ritual.
 <p class="hint">Current Ritual · ${price} Power for 1 more Doom per controlled Gate and 1 hidden Elder Sign per Great Old One in play. ${price===10?'Instant Death ends play after this Doom phase.':'The marker advances after each Ritual.'}</p>
 <h3>${glyph('move')} Action rounds</h3>
 Take one main Action on your turn. Move costs 1 Power per Unit. Select a source Area, choose Units, then a destination. Queue more moves before confirming. Escape backs out one step. Controlling or abandoning a Gate is free.
 <h3>${glyph('battle')} Battle · 1 Power</h3>
 Attacker resolves pre-battle abilities first, then defender. Roll simultaneously.
 <p class="tally">${glyph('kill')} 6 · Kill &nbsp; ${glyph('pain')} 4–5 · Pain &nbsp; ${glyph('miss')} 1–3 · Miss</p>
 Assign results, remove Kills and retreat Pained Units to adjacent Areas without the opposing faction. If surrounded, lose one Pained Unit and leave the rest. Spellbooks may change these steps.
 <h3>${glyph('doom')} Winning</h3>
 At 30 Doom or Instant Death, check the end condition. Highest Doom among factions with all six Spellbooks wins. If no faction qualifies, everyone loses.
 </section>`;
}
