import {MAPS,type MapId,type AreaId} from '../src/engine/map';
import type {UnitType} from '../src/engine/data';

// Coordinates on an 800 × 400 reference grid. Radius bounds apply to bases.
type Zone=[number,number,number,number];
const zones:Record<AreaId,Zone>={
 NorthAmerica:[170,128,50,33],SouthAmerica:[276,284,39,22],
 NorthPacific:[48,140,30,47],SouthPacific:[241,368,52,14],
 ArcticOcean:[416,40,49,15],NorthAtlantic:[347,193,55,34],
 SouthAtlantic:[416,296,43,24],Antarctica:[425,365,53,16],
 Australia:[83,309,44,21],IndianOcean:[725,311,43,37],
 Europe:[498,112,59,13],Scandinavia:[543,67,41,14],
 NorthAsia:[691,84,47,18],SouthAsia:[724,161,25,33],
 Arabia:[642,173,26,23],WestAfrica:[498,234,36,21],EastAfrica:[575,283,32,24],
 Africa:[558,261,59,33],Asia:[672,158,62,42]
};
const three:Partial<Record<AreaId,Zone>>={
 Europe:[509,101,61,25],Antarctica:[433,365,55,16],IndianOcean:[718,306,40,40]
};
export function zone(map:MapId,a:AreaId):Zone{return (map==='3p'&&three[a])||zones[a]}
export const height:Record<UnitType,number>={
 Acolyte:1.02,HighPriest:1.24,Ghoul:1.31,Undead:1.36,DeepOne:1.45,Nightgaunt:1.54,
 Byakhee:1.61,Fungi:1.65,FlyingPolyp:1.76,Shoggoth:1.93,HuntingHorror:2.04,
 DarkYoung:2.15,Starspawn:2.27,KingInYellow:2.66,Hastur:3.23,
 Nyarlathotep:3.48,ShubNiggurath:3.51,Cthulhu:3.72,
 Mutant:1.33,Abomination:1.83,SpawnOfYog:2.24,YogSothoth:3.6,
 Wizard:1.42,SerpentMan:1.5,FormlessSpawn:1.98,Tsathoggua:3.05,
 Wendigo:1.58,GnophKeh:2.08,RhanTegoth:2.72,Ithaqua:3.66
};
// Keep the controller on its Gate and reserve the center even for an empty Gate.
// Fill staggered ranks from back to front, keeping larger silhouettes behind small ones.
export function formation(map:MapId,a:AreaId,count:number,gate:boolean){
 const [x,y,w,h]=zone(map,a);
 const slots:[number,number][]=[];
 if(!count)return slots;
 let cols=Math.min(count,Math.max(1,Math.ceil(Math.sqrt(count*w/h))));
 if(count>1 && gate && cols===1)cols=2;
 const rows=Math.ceil(count/cols);
 for(let row=0;row<rows;row++){
  const n=Math.min(count-row*cols,cols);
  const dy=rows===1?0:(row-(rows-1)/2)*Math.min(25,2*h/(rows-1));
  const stride=Math.min(25,2*w/Math.max(1,n-1));
  for(let i=0;i<n;i++){
   let dx=(i-(n-1)/2)*stride;
   if(gate && Math.abs(dy)<12){
    const sign=i<n/2?-1:1;
    dx=sign*(Math.min(w,18)+Math.abs(dx)*(w-Math.min(w,18))/w);
   }
   slots.push([x+dx,y+dy]);
  }
 }
 return slots;
}
// Supplement the territory centers with landmarks along long coasts and wrap edges.
const landmarks:Partial<Record<AreaId,number[][]>>={
 SouthPacific:[[180,341],[367,376],[159,382]],NorthPacific:[[784,103],[52,199]],
 IndianOcean:[[37,247],[787,275],[760,365]],ArcticOcean:[[349,44],[464,28]],
 NorthAmerica:[[263,82],[142,188],[208,80],[76,51]],SouthAmerica:[[230,262],[252,324]],
 Australia:[[115,331]],Antarctica:[[506,380],[559,395]],
 NorthAtlantic:[[272,165],[315,115],[413,164],[517,174],[145,237]],
 SouthAtlantic:[[375,312],[476,305],[380,271]],Europe:[[410,120],[557,135]],
 Scandinavia:[[488,76]],Asia:[[674,65],[623,196]],Africa:[[488,242],[570,317]],
 NorthAsia:[[637,87]],SouthAsia:[[752,198]],Arabia:[[635,217]],EastAfrica:[[599,297]]
};
export function areaAt(map:MapId,x:number,y:number){
 let best=Infinity,found:AreaId|null=null;
 for(const a of MAPS[map].areas){
  const [cx,cy,w,h]=zone(map,a);
  if(Math.abs(x-cx)<=w && Math.abs(y-cy)<=h)return a;
  for(const [u,v] of [[cx,cy],...landmarks[a]??[]]){
   const d=(x-u)**2+(y-v)**2;
   if(d<best){best=d;found=a}
  }
 }
 return best<=90**2?found:null;
}

// How far a model reaches from its centre, as a share of its height.
const girth:Record<UnitType,number>={
 Acolyte:.24,HighPriest:.32,Ghoul:.29,Undead:.25,DeepOne:.27,Nightgaunt:.3,Byakhee:.36,Fungi:.34,FlyingPolyp:.34,Shoggoth:.3,HuntingHorror:.32,
 DarkYoung:.28,Starspawn:.3,KingInYellow:.27,Hastur:.28,Nyarlathotep:.26,ShubNiggurath:.31,Cthulhu:.31,
 Mutant:.3,Abomination:.33,SpawnOfYog:.34,YogSothoth:.3,Wizard:.34,SerpentMan:.24,FormlessSpawn:.33,Tsathoggua:.4,
 Wendigo:.28,GnophKeh:.33,RhanTegoth:.42,Ithaqua:.27
};
export interface Stand {id:string;type:UnitType;area:AreaId;x:number;y:number;pinned?:boolean;side?:-1|1}
export const GATE=19.5,UNIT=800/30; // grid units: the rock of a Gate, which nobody but its keeper stands on, and one unit of the 3D board
/** How close to the middle of a Gate a model of this reach may stand. */
export const clearOf=(reach:number)=>GATE+reach*.85;
/** A free place beside the Gate for each newcomer: near it, on its own land, clear of the others, and the tall ones behind. */
function beside(map:MapId,a:AreaId,gx:number,gy:number,reach:number,tall:number,taken:{x:number;y:number;r:number}[]):[number,number]{
 let best=Infinity,at:[number,number]=[gx,gy-clearOf(reach)];
 for(let ring=0;ring<6;ring++)for(let i=0;i<36;i++){
  const t=(i+ring*.5)/36*Math.PI*2,d=clearOf(reach)+.5+ring*7,x=gx+Math.cos(t)*d,y=gy+Math.sin(t)*d;
  if(x<8||x>792||y<9||y>391)continue;
  let cost=ring*5+Math.max(0,Math.sin(t))*tall*5+(areaAt(map,x,y)===a?0:70);
  for(const o of taken){const gap=reach+o.r-Math.hypot(o.x-x,o.y-y);if(gap>0)cost+=gap*7}
  if(cost<best){best=cost;at=[x,y]}
 }
 return at;
}
/** Push models apart until none stands inside another, wherever on the board they are. A packed Area also shrinks its models a little. */
export function spread(map:MapId,list:Stand[],gates:AreaId[]):Map<string,{x:number;y:number;scale:number}>{
 const shrink=new Map<AreaId,number>(),at=list.map(s=>({...s}));
 const stones=gates.map(a=>{const [x,y]=zone(map,a);return {x,y,a}});
 const reach=(s:Stand)=>height[s.type]*girth[s.type]*UNIT*(shrink.get(s.area)??1);
 for(let round=0;round<7;round++){
  list.forEach((s,i)=>{at[i].x=s.x+((i*37)%7-3)*.2;at[i].y=s.y+((i*53)%7-3)*.2});
  const r=list.map(reach);
  for(const g of stones){const taken:{x:number;y:number;r:number}[]=[];
   list.forEach((s,i)=>{if(s.area!==g.a||s.pinned||s.side)return;const [x,y]=beside(map,g.a,g.x,g.y,r[i],height[s.type],taken);at[i].x=x;at[i].y=y;taken.push({x,y,r:r[i]})});}
  for(let step=0;step<90;step++){
   for(let i=0;i<at.length;i++){
    const a=at[i];
    for(let j=i+1;j<at.length;j++){
     const b=at[j];let dx=b.x-a.x,dy=b.y-a.y;const need=r[i]+r[j];
     if(Math.abs(dx)>=need||Math.abs(dy)>=need)continue;
     const d=Math.hypot(dx,dy)||.01;if(d>=need)continue;
     const push=(need-d)*.5;dx/=d;dy/=d;
     // the big ones give way less
     const wa=a.pinned?0:b.pinned?1:r[j]/need,wb=b.pinned?0:a.pinned?1:r[i]/need;
     a.x-=dx*push*wa;a.y-=dy*push*wa;b.x+=dx*push*wb;b.y+=dy*push*wb;
    }
    if(a.pinned)continue;
    const [cx,cy,w,h]=zone(map,a.area),roomy=a.side?2:1.35,by=stones.some(g=>g.a===a.area)?clearOf(r[i])+14:0,mx=Math.max(by,w*roomy+4),my=Math.max(by,h*(a.side?1.3:1.2)+4);
    a.x=Math.max(cx-mx,Math.min(cx+mx,a.x));a.y=Math.max(cy-my,Math.min(cy+my,a.y));
    if(a.side)a.x=a.side>0?Math.max(cx+3+r[i]*.6,a.x):Math.min(cx-3-r[i]*.6,a.x);
    a.x=Math.max(8,Math.min(792,a.x));a.y=Math.max(9,Math.min(391,a.y));
    // never drift onto a neighbour's land: that would misread as a move
    if(!a.side&&areaAt(map,a.x,a.y)!==a.area){a.x+=(cx-a.x)*.12;a.y+=(cy-a.y)*.22}
    // last word: a Gate is solid rock
    for(const g of stones){const dx=a.x-g.x,dy=a.y-g.y,d=Math.hypot(dx,dy)||.01,need=clearOf(r[i]);if(d<need){a.x=g.x+dx/d*need;a.y=g.y+dy/d*need}}
    a.x=Math.max(8,Math.min(792,a.x));a.y=Math.max(9,Math.min(391,a.y));
   }
  }
  const tight=new Set<AreaId>();
  for(let i=0;i<at.length;i++)for(let j=i+1;j<at.length;j++){
   const need=r[i]+r[j];if(Math.hypot(at[i].x-at[j].x,at[i].y-at[j].y)<need*.86){tight.add(at[i].area);tight.add(at[j].area)}
  }
  const more=[...tight].filter(a=>(shrink.get(a)??1)>.62);
  if(!more.length)break;
  for(const a of more)shrink.set(a,(shrink.get(a)??1)*.92);
 }
 return new Map(at.map(s=>[s.id,{x:s.x,y:s.y,scale:shrink.get(s.area)??1}]));
}
