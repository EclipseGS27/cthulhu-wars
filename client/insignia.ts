export const medal=(name:string)=>`<img class="medal" alt="" src="./hud/${name}.png">`;
export const glyph=medal;
export function actionMark(title:string) {
 const names:Record<string,string>={Hibernate:'Hibernate',Move:'move',Summon:'summon',Recruit:'cult',Capture:'capture',Battle:'battle',Awaken:'awaken',Desecrate:'ritual',Shriek:'Shriek',Dreams:'Dreams',Zingaya:'Zingaya',Submerge:'Submerge',Devolve:'Devolve',Ghroth:'Ghroth',Abduct:'Abduct',Absorb:'Absorb',Invisibility:'Invisibility',Seek:'SeekAndDestroy',Screaming:'ScreamingDead',He:'HeWhoMustNotBeNamed',Sacrifice:'BloodSacrifice',Devour:'claw',Avatar:'heart',The:'ThousandForms',Grant:'doom',Cthulhu:'wave'};
 return title.includes('Gate')?'gate':names[title.split(' ')[0]]||'book';
}
