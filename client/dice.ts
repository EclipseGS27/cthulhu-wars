import {FACTIONS,type FactionId} from '../src/engine/data';
import {AREAS} from '../src/engine/map';
import type {GameState} from '../src/engine/types';
import {medal} from './insignia';

type Roll=NonNullable<GameState['lastRoll']>;
export const result=(n:number)=>n===6?'kill':n>=4?'pain':'miss';
// Opposite faces sum to seven. Rotate the resolved face toward the player.
const axes=[[0,0],[0,90],[90,0],[-90,0],[0,-90],[0,180]];
export function die(value:number,index:number){
 const [x,y]=axes[value-1];
 return `<span class="well" role="img" aria-label="Rolled ${value}, ${result(value)}">
 <span class="cube" aria-hidden="true" style="--rx:${-x}deg;--ry:${-y}deg;--delay:${Math.min(index,9)*38}ms">
 ${axes.map(([a,b],i)=>`<span class="face ${result(i+1)}" style="transform:rotateY(${b}deg) rotateX(${a}deg) translateZ(calc(var(--size)/2))">${medal(result(i+1))}<b>${i+1}</b></span>`).join('')}
 </span></span>`;
}
function rank(f:FactionId,dice:number[],side:string){
 const total=(kind:string)=>dice.filter(n=>result(n)===kind).length;
 return `<section style="--team:${FACTIONS[f].color}"><h3>${medal(f)}${FACTIONS[f].name}</h3>
 <small>${side} · ${dice.length} dice</small>
 <div class="pool">${dice.map(die).join('')||'No combat dice'}</div>
 <div class="rollsum">${total('kill')} Kill · ${total('pain')} Pain · ${total('miss')} Miss</div></section>`;
}
export function showRoll(r:Roll){
 const tray=document.createElement('dialog');
 tray.className='folio tray';
 tray.setAttribute('aria-label','Combat rolls in '+AREAS[r.area].name);
 tray.innerHTML=`<header>Battle · ${AREAS[r.area].name}<button autofocus class="main">Continue</button></header>
 <div class="ranks">${rank(r.attacker,r.attack,'Attacker')}${rank(r.defender,r.defense,'Defender')}</div>
 <footer>1–3 Miss · 4–5 Pain · 6 Kill<br>These are raw rolls. Abilities can change the losses.</footer>`;
 tray.querySelector('button')!.onclick=()=>tray.close();
 tray.onclose=()=>tray.remove();
 document.body.append(tray);
 tray.showModal();
}
