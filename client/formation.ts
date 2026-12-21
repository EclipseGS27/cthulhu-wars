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
 Acolyte:1.02,Ghoul:1.31,Undead:1.36,DeepOne:1.45,Nightgaunt:1.54,
 Byakhee:1.61,Fungi:1.65,FlyingPolyp:1.76,Shoggoth:1.93,HuntingHorror:2.04,
 DarkYoung:2.15,Starspawn:2.27,KingInYellow:2.66,Hastur:3.23,
 Nyarlathotep:3.48,ShubNiggurath:3.51,Cthulhu:3.72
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
