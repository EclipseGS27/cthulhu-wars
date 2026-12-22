import {FACTIONS,UNIT_DEFS,type FactionId,type UnitType,type SpellbookId} from '../src/engine/data';
import {AREAS,isArea} from '../src/engine/map';
import type {GameState} from '../src/engine/types';
import {glyph,medal} from './insignia';
import {FACTION_TEXT,OATH_TEXT,face} from './cards';
import {gateCount,hasAbility,unitTypes} from '../src/engine/engine';
const fmt=(t:string)=>{const i=t.indexOf(': ');return i>0?`<b>${t.slice(0,i)}:</b> ${t.slice(i+2)}`:t;};

export const portrait=(f:FactionId,t:UnitType)=>`<img class="portrait" alt="" src="./units/${face(f,t)}.webp">`;
export const patron:Record<FactionId,UnitType>={GC:'Cthulhu',BG:'ShubNiggurath',CC:'Nyarlathotep',YS:'Hastur',OW:'YogSothoth',SL:'Tsathoggua',WW:'Ithaqua'};
export const held=(s:GameState,f:FactionId)=>s.gates.filter(g=>g.controller&&s.units[g.controller].faction===f);
const art:Record<FactionId,string>={GC:'wave',CC:'wing',BG:'claw',YS:'flower',OW:'BeyondOne',SL:'Lethargy',WW:'Hibernate'};
// Full card text: faction ability, then each Great Old One's Awaken, Combat and abilities. Never shortened.
const awaken=Object.fromEntries((Object.keys(FACTION_TEXT) as FactionId[]).map(f=>[f,[FACTION_TEXT[f].ability,...FACTION_TEXT[f].goos.flatMap(g=>[g.awaken,g.combat,...g.abilities])].map(fmt).join('<br>')])) as Record<FactionId,string>;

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

export function ledger(s:GameState,f:FactionId,book:Record<SpellbookId,string>){
 const def=FACTIONS[f],st=s.f[f],units=Object.values(s.units).filter(u=>u.faction===f);
 const {parts,total}=income(s,f);
 const floor=Math.ceil(Math.max(...s.seats.map(x=>income(s,x).total))/2);
 const gates=held(s,f);
 const special=f==='OW'&&units.some(u=>u.type==='YogSothoth'&&isArea(u.loc))?['Yog-Sothoth himself']:f==='SL'&&s.slumber?['one asleep on the Faction Card']:[];
 const count=st.spellbooks.length;
 return `<div class="ledger">
 <div class="banner">${portrait(f,patron[f])}<div><h2>${def.name}</h2>
 <strong>${st.doom} Doom · ${count}/6 Spellbooks</strong>
 <p>${count===6?'Eligible to win · Unlimited Battle still costs 1 Power.':'Needs all six Spellbooks to win. Reaching 30 Doom can end the game.'}</p></div></div>
 <div class="columns"><section>
 <h3>${glyph('power')} Gather Power · ${Math.max(total,floor)}</h3>
 <small>Estimate if the board stays as it is</small>
 ${Object.entries(parts).map(([k,n])=>`<div class="entry">${k}<b>+${n}</b></div>`).join('')}
 <div class="entry">Minimum Power adjustment<b>+${Math.max(0,floor-total)}</b></div>
 <h3>${glyph('gate')} Gates · ${gateCount(s,f)}</h3>
 ${[...gates.map(g=>AREAS[g.area].name),...special].join(' · ')||'No controlled Gates'}
 <h3>${glyph('cult')} Pool · available pieces</h3>
 ${unitTypes(s,f).map(t=>`<div class="entry"><span>${portrait(f,t)}${UNIT_DEFS[t].name}</span><b>${units.filter(u=>u.type===t&&u.loc==='pool').length}</b></div>`).join('')}
 <h3>${medal(art[f])} Awakening</h3>${awaken[f]}${s.opts?.highPriests?`<h3>${glyph('cult')} High Priest</h3>${fmt(OATH_TEXT)}`:''}</section><section>
 <h3>${medal('archive')} Requirements · ${st.reqsMet.length}/6</h3>
 ${def.reqs.map(r=>`<div class="requirement ${st.reqsMet.includes(r.id)?'met':''}"><b>${st.reqsMet.includes(r.id)?'✓':'◇'}</b>${r.text}</div>`).join('')}
 <h3>${glyph('book')} Spellbooks</h3>
 ${def.spellbooks.map(b=>`<details open><summary>${medal(b)}${b.replace(/([a-z])([A-Z])/g,'$1 $2')} ${st.spent?.includes(b)?' · Used':st.spellbooks.includes(b)?' · Learned':''}</summary>${book[b]}</details>`).join('')}
 </section></div></div>`;
}

export function guide(s:GameState) {
 const r=s.ritual;
 const price=r.instantDeath?10:r.track[r.pos];
 return `<section class="guide"><h2>Turn ${s.turn} · Player aid</h2>
 <p>Select a faction at the top of the table to see its Power breakdown, available pieces and Spellbooks.</p>
 <h3>${glyph('power')} Gather Power</h3>
 One per Cultist on the map, two per controlled Gate, one per abandoned Gate and one per captive returned. Add faction bonuses. Each faction gets at least half the highest total, rounded up.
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
