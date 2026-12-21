// The Codex: complete in-game rules reference, faction pages and FAQ (written for this game, in our own words).
import { FACTIONS, UNIT_DEFS, type FactionId, type SpellbookId } from '../src/engine/data';
import type { GameState } from '../src/engine/types';

type Entry = { id: string; title: string; tags: string; body: string };

const COMBAT_NOTE: Partial<Record<string, string>> = {
  Undead: '1 less than the number of Undead in the battle', Byakhee: '1 more than the number of Byakhee in the battle',
  Cthulhu: '6', Nyarlathotep: 'his Spellbooks + his opponent\'s Spellbooks', ShubNiggurath: 'your Cultists on the map + your controlled Gates (+1 per Dark Young with Red Sign)',
  KingInYellow: '0', Hastur: 'the current Ritual cost',
};

const AWAKEN: Record<string, string> = {
  Cthulhu: '10 Power the first time, 4 after. Only in the South Pacific, at a Gate there (anyone\'s). Each Awakening gives an Elder Sign (Immortal).',
  Nyarlathotep: '10 Power, at a Gate you control.',
  ShubNiggurath: '8 Power, at a Gate you control, and you remove 2 of your Cultists from anywhere on the map.',
  KingInYellow: '4 Power, in an Area with any of your Units and no Gate.',
  Hastur: '10 Power, at a Gate you control where the King in Yellow stands.',
};

const ABILITY: Record<FactionId, string> = {
  GC: '<b>Immortal.</b> After the first Awakening, Cthulhu costs only 4 to Awaken again, and every Awakening gives you an Elder Sign. <b>Devour</b> (Cthulhu, Pre-Battle): the enemy removes one of their Monsters or Cultists in the battle.',
  CC: '<b>Flight.</b> All your Units, even Cultists, move up to 2 Areas for 1 Power, passing over anything. <b>Harbinger</b> (Nyarlathotep, Post-Battle): if an enemy Great Old One is Pained or Killed in his battle, take Power equal to half its Awaken cost, or 2 Elder Signs.',
  BG: '<b>Fertility Cult.</b> Summoning is an Unlimited Action for you: Summon as many times as you like in a turn, on top of your one normal Action. <b>Avatar</b> (Shub-Niggurath, 1 Power): swap Shub with a Monster or Cultist in another Area; that Unit\'s owner picks which.',
  YS: '<b>Feast.</b> Gather 1 extra Power per Area holding a Desecration token and one of your Units. <b>Desecrate</b> (King in Yellow, 2 Power): roll a die; if it is at most your Units in the Area, place a Desecration token. Either way, gain a Cultist or Monster there. <b>Vengeance</b> (Hastur): you choose which enemy Units take Hastur\'s side\'s Kills and Pains.',
};

export const BOOK_FULL: Record<SpellbookId, string> = {
  Devolve: 'At the end of any player\'s Action, you may turn any of your Acolytes on the map into Deep Ones from your pool. Keep a Deep One in reserve and you cannot be robbed of Cultists by Capture.',
  Absorb: 'Pre-Battle: if a Shoggoth fights, remove any of your other non-Great-Old-One Units there. The Shoggoth gains 3 dice per Unit removed.',
  Regenerate: 'A Starspawn may take up to 2 battle results. Only two Kills destroy it; any other pair just Pains it.',
  Submerge: '1 Power, Cthulhu in an Ocean: lift him and any of your Units with him off the board. On a later Action (free), place them all in any Area. Submerged Cthulhu still counts as in play.',
  Dreams: '2 Power: pick an Area with an enemy Acolyte. Its owner chooses one to replace with one of yours from your pool. If it was holding a Gate, your Acolyte now holds it.',
  YhaNthlei: 'While Cthulhu is in play, gain 1 Power at Gather Power for each Ocean Gate controlled by an enemy.',
  Abduct: 'Pre-Battle: sacrifice any of your Nightgaunts in the battle. For each, the enemy removes one of their Monsters or Cultists there.',
  Invisibility: 'Pre-Battle: each Flying Polyp may pick one Monster or Cultist (either side, itself included). Picked Units sit out the battle entirely.',
  SeekAndDestroy: 'Pre-Battle: in any battle you are part of, move any of your Hunting Horrors from anywhere on the map into it.',
  Madness: 'In every battle on the map, yours or not, you choose where Pained Units retreat and which side retreats first. Owners still pick which Units are Pained.',
  Emissary: 'While Nyarlathotep is in play he cannot be chosen for a Kill unless an enemy Great Old One is in the battle, and he is never lost to being surrounded.',
  ThousandForms: 'Once per Action phase, free, Nyarlathotep in play: roll a die. Your enemies may together give up that much Power. If they don\'t, you gain it.',
  Frenzy: 'Your Cultists roll 1 die each in battle.',
  Necrophagy: 'After any battle on the map, move any of your Ghouls that did not fight into it. Each Ghoul adds one extra Pain to both sides.',
  Ghroth: '2 Power: roll a die. If it is at most the number of Areas holding your Fungi, your enemies must together lose that many Acolytes.',
  RedSign: 'Dark Young each give 1 Power at Gather Power, can build and hold Gates, and add 1 die each to Shub-Niggurath.',
  BloodSacrifice: 'In each Doom phase, while Shub-Niggurath is in play, you may remove one of your Cultists to gain an Elder Sign.',
  ThousandYoung: 'While Shub-Niggurath is in play, Ghouls, Fungi and Dark Young cost 1 less to Summon.',
  Passion: 'When an enemy Action removes your Cultists (Capture, battle, Dreams and so on), gain 1 Power.',
  Zingaya: '1 Power: in an Area with your Undead and an enemy Acolyte, that Acolyte becomes one of your Undead.',
  Shriek: '1 Power: move any of your Byakhee from anywhere to one Area.',
  ScreamingDead: '1 Power: the King and any Undead with him move to a neighbouring Area. Then take a second, different Action (paid as normal).',
  HeWhoMustNotBeNamed: '1 Power: Hastur jumps to any Area with a Cultist (anyone\'s). Then take a second, different Action (paid as normal).',
  ThirdEye: 'While Hastur is in play, Desecrate costs 1 and every success also gives an Elder Sign.',
};

const pretty = (b: string) => b.replace(/([a-z])([A-Z])/g, '$1 $2').replace('Yha Nthlei', "Y'ha Nthlei");

const RULES: Entry[] = [
  { id: 'goal', title: 'How to win', tags: 'win victory doom spellbooks 30 instant death elder signs lose', body: `
    <p>Each faction is a Great Old One trying to end the world first. You score <b>Doom</b>. The game ends at the end of a Doom phase when someone reaches <b>30 Doom</b>, or when a Ritual is performed on the last step of the Ritual track (<b>Instant Death</b>).</p>
    <p>You can only win with <b>all 6 Spellbooks</b>. The faction with the most Doom that has 6 Spellbooks wins. If nobody has 6, everyone loses and humanity survives.</p>
    <p><b>Elder Signs</b> are hidden Doom (worth 1, 2 or 3). Reveal them at any time; revealing during the Action phase can end the game on the spot if it takes you to 30.</p>` },
  { id: 'turn', title: 'The turn', tags: 'phases order gather first player doom action round', body: `
    <ol><li><b>Gather Power.</b> 1 per Cultist on the map, 2 per Gate you control, 1 per abandoned Gate on the map (everyone gets this), 1 per enemy Cultist you captured (they go home). Faction bonuses apply. Anyone below half the top total is raised to half (rounded up).</li>
    <li><b>First Player.</b> Most Power goes first (Great Cthulhu on turn 1). The previous First Player breaks ties. The First Player picks the direction of play.</li>
    <li><b>Doom phase</b> (not on turn 1). Each faction gains 1 Doom per Gate it controls. Then, in order, each may perform one Ritual of Annihilation. Then special Doom effects. Then check for the end.</li>
    <li><b>Action phase.</b> In order, each faction takes one Action, round and round, until everyone is out of Power. With 0 Power you are skipped.</li></ol>` },
  { id: 'power', title: 'Power', tags: 'power currency spend pass zero', body: `<p>Power is spent on every Action. You keep acting while you have Power; at 0 you sit out the rest of the Action phase. Leftover Power is lost at the next Gather Power. <b>Pass</b> drops you to 0 on purpose.</p>` },
  { id: 'ritual', title: 'Ritual of Annihilation', tags: 'ritual doom elder sign cost track instant death', body: `
    <p>Once per Doom phase, pay the cost shown on the Ritual track. Gain Doom equal to your controlled Gates again (doubling this phase's Gate Doom) and 1 Elder Sign per Great Old One you have in play. The marker then moves up, so every Ritual makes the next one dearer. A Ritual on the last step triggers Instant Death: the game ends after this Doom phase, and later players may still Ritual for 10.</p>` },
  { id: 'actions', title: 'Actions and costs', tags: 'recruit summon awaken build gate move battle capture pass cost', body: `
    <table class="costs"><tr><td>Recruit Cultist</td><td>1</td><td>Needs one of your Units in the Area (or none on the map at all).</td></tr>
    <tr><td>Summon Monster</td><td>its cost</td><td>At a Gate you control. One per Action (Black Goat: any number).</td></tr>
    <tr><td>Awaken Great Old One</td><td>varies</td><td>Each has its own conditions (see Factions).</td></tr>
    <tr><td>Build Gate</td><td>3</td><td>Your Cultist in an Area with no Gate; it takes control.</td></tr>
    <tr><td>Move</td><td>1 per Unit</td><td>Each Unit steps to a neighbouring Area, once per Action. Enemies don't block movement.</td></tr>
    <tr><td>Battle</td><td>1</td><td>In an Area with an enemy, if your Units there roll at least 1 die.</td></tr>
    <tr><td>Capture Cultist</td><td>1</td><td>Your Monster beats Cultists with no Monster or Great Old One; your Great Old One beats Cultists with no Great Old One. The victim picks which. Captives return home at Gather Power and give you 1 Power.</td></tr>
    <tr><td>Control / abandon Gate</td><td>free</td><td>Unlimited: put your Cultist on an empty Gate, or step off one.</td></tr></table>
    <p>You take <b>one</b> main Action per turn, plus any free Unlimited Actions. With all 6 Spellbooks, Battle becomes Unlimited too (still 1 Power; once per Area per turn).</p>` },
  { id: 'units', title: 'Cultists, Monsters, Great Old Ones', tags: 'unit hierarchy cultist monster goo great old one pool limit', body: `
    <p><b>Cultists</b> produce Power and hold Gates. <b>Monsters</b> fight and protect Cultists from Capture. <b>Great Old Ones</b> are huge, have special powers, and each gives an Elder Sign whenever you perform a Ritual. A single Kill still removes a Great Old One; you can Awaken it again later.</p>
    <p>You can only have as many of a Unit as your faction owns (6 Acolytes and so on). Removed Units return to your pool.</p>` },
  { id: 'gates', title: 'Gates', tags: 'gate control abandoned build power doom', body: `<p>One Gate per Area. A Gate is <b>controlled</b> while one of your Cultists sits on it, and <b>abandoned</b> when nobody does. Controlled Gates give 2 Power and 1 Doom per Doom phase, let you Summon, and count for Rituals. Abandoned Gates give 1 Power to every faction. If the Cultist on a Gate dies, leaves or is captured, the Gate is abandoned.</p>` },
  { id: 'battle', title: 'Battle', tags: 'battle combat dice kill pain retreat surrounded pre post', body: `
    <ol><li><b>Pre-Battle.</b> Attacker uses Pre-Battle abilities, then defender.</li>
    <li><b>Roll.</b> Each side rolls dice equal to its total Combat. <b>6 = Kill, 4-5 = Pain, 1-3 = miss.</b></li>
    <li><b>Kills.</b> Each owner removes one of their Units per Kill.</li>
    <li><b>Pains.</b> Each owner picks Units to flee, one per Pain, to a neighbouring Area with no Units of the faction they fought. Attacker retreats first.</li>
    <li><b>Surrounded.</b> If Pained Units have nowhere to go, the owner loses one of them and the rest stay.</li>
    <li><b>Post-Battle</b> abilities, attacker first.</li></ol>
    <p>Only two factions ever fight; others in the Area just watch. Moving into an enemy Area does not start a battle.</p>` },
  { id: 'spellbooks', title: 'Spellbooks', tags: 'spellbook requirement earn objective six', body: `<p>Each faction has 6 Spellbooks and 6 requirements. Meet a requirement (like an achievement) and pick any Spellbook you don't have yet. You never lose it. Requirements that say "as your sole Action" use your whole Action. You need all 6 to win; at 6 your Battle becomes Unlimited.</p>` },
  { id: 'two', title: 'Two-player game', tags: '2 player two factions each', body: `<p>Officially, each player runs two factions on the 4-player map. Each faction acts separately and they are still enemies. You win if either of your factions qualifies; add both factions' Doom.</p>` },
];

const FAQ: [string, string][] = [
  ['Can I start a battle with Units that roll 0 dice, if I have battle Spellbooks?', 'No. Your Units in that Area must roll at least 1 die. A lone Nightgaunt cannot start a battle, even with Seek and Destroy.'],
  ['With Unlimited Battle, can I fight and then also Move?', 'Yes, in any order. You can still only start one battle per Area per turn.'],
  ['What if a whole side is removed or made Invisible before the roll?', 'No dice are rolled, the Power is still spent, and Post-Battle effects can still happen.'],
  ['Does Great Cthulhu get his first-Doom Spellbook before acting?', 'No. There is no Doom phase on turn 1, so it comes in the Doom phase of turn 2.'],
  ['When do Kill/Devour Spellbooks arrive?', 'After the whole battle, including Post-Battle effects, is over. Devour counts as happening during the battle.'],
  ['Can Dreams or Zingaya just delete a Cultist if I have no replacement?', 'No. Without a Unit in your pool to put in its place, the Action is not allowed.'],
  ['How is Nyarlathotep\'s Combat counted?', 'One die per Spellbook he has plus one per Spellbook of the faction he is fighting. Neutral Great Old One Spellbooks do not count.'],
  ['Can Avatar swap with my own Unit?', 'Yes.'],
  ['How much does Harbinger give for Cthulhu?', 'Half of his current Awaken cost: 2 Power once he has been Awakened before (or 2 Elder Signs instead).'],
  ['Who picks Invisibility targets?', 'Crawling Chaos picks, and may pick enemy Units or its own Polyp. Great Old Ones cannot be picked.'],
  ['Do Invisible Undead or Byakhee still count for the group\'s Combat?', 'No. An Invisible Unit is not present for that purpose.'],
  ['If the Polyp dies after using Invisibility, does it wear off?', 'No. Effects stay even if the Unit that caused them is removed.'],
  ['What if the enemies cannot pay all of Ghroth?', 'They lose what they can; the rest is ignored.'],
  ['Must Madness follow the retreat rules?', 'Yes. It only chooses destinations and the order of sides, never which Units are Pained.'],
  ['Do I have to share one Area with all enemies at once for "Share Areas with all enemies"?', 'No. One Area shared with each enemy is enough, even different Areas, and it can happen on an enemy\'s turn.'],
  ['Can a Ghoul already in the battle Area use Necrophagy?', 'Only if it was not fighting. An Invisible Ghoul counts as not fighting.'],
  ['Does Necrophagy hurt Black Goat too?', 'Yes, both sides take the extra Pains, and the Ghouls that just arrived cannot take them.'],
  ['Nyarlathotep is surrounded and Pained with Emissary: does he die?', 'No, he ignores it. If another Unit is with him and only one Pain was rolled, he may take it to spare that Unit.'],
  ['When is Shub-Niggurath\'s Combat worked out?', 'At the moment dice are rolled, after Pre-Battle effects. Losing Cultists to Devour first lowers it.'],
  ['Can a surrounded side lose more than one Unit for being surrounded?', 'No, only one per battle. Necrophagy cannot make it lose a second.'],
  ['Do Screaming Dead and He Who Must Not Be Named make the second Action free?', 'No. The second Action costs its normal Power.'],
  ['What if Thousand Forms rolls more than all enemies\' Power together?', 'Crawling Chaos simply gains the roll.'],
  ['Why does the North Atlantic touch the Pacific near Central America?', 'It marks that the North Atlantic and North Pacific are neighbours.'],
  ['How are negotiations (Thousand Forms, Ghroth) handled here?', 'Enemies make offers one at a time in turn order. For Ghroth, Black Goat assigns any shortfall and each owner picks which Acolytes they lose.'],
];

export function factionPage(s: GameState | null, f: FactionId): string {
  const d = FACTIONS[f];
  const st = s?.f[f];
  const units = d.units.map((t) => {
    const u = UNIT_DEFS[t];
    const combat = COMBAT_NOTE[t] ?? String(u.combat);
    const cost = u.kind === 'goo' ? AWAKEN[t] : `${u.cost} Power`;
    return `<tr><td><img src="./units/${t === 'Acolyte' ? `${f}-Acolyte` : t}.webp" alt=""></td><td><b>${u.name}</b> <span class="muted">×${u.count}</span></td><td>${cost}</td><td>${combat}</td></tr>`;
  }).join('');
  const reqs = d.reqs.map((r) => `<li class="${st?.reqsMet.includes(r.id) ? 'done' : ''}">${r.text}</li>`).join('');
  const books = d.spellbooks.map((b) => `<div class="cbook ${st?.spellbooks.includes(b) ? 'done' : ''}"><b>${pretty(b)}</b><p>${BOOK_FULL[b]}</p></div>`).join('');
  return `<h2 style="color:var(--c)">${d.name}</h2><p>${ABILITY[f]}</p>
    <h3>Units</h3><table class="unitsT"><tr><th></th><th>Unit</th><th>Cost</th><th>Combat</th></tr>${units}</table>
    <h3>Spellbook requirements</h3><ul class="reqs">${reqs}</ul>
    <h3>Spellbooks</h3><div class="cbooks">${books}</div>`;
}

export function codex(s: GameState | null, tab: string, query: string): string {
  const q = query.trim().toLowerCase();
  const tabs: [string, string][] = [['rules', 'Rules'], ['GC', 'Great Cthulhu'], ['CC', 'Crawling Chaos'], ['BG', 'Black Goat'], ['YS', 'Yellow Sign'], ['faq', 'FAQ']];
  let body = '';
  if (q) {
    const hit = (t: string) => t.toLowerCase().includes(q);
    const r = RULES.filter((e) => hit(e.title + e.tags + e.body)).map((e) => `<article><h3>${e.title}</h3>${e.body}</article>`);
    const fq = FAQ.filter(([a, b]) => hit(a + b)).map(([a, b]) => `<details open><summary>${a}</summary><p>${b}</p></details>`);
    const bk = (Object.keys(BOOK_FULL) as SpellbookId[]).filter((b) => hit(pretty(b) + BOOK_FULL[b])).map((b) => `<div class="cbook"><b>${pretty(b)}</b><p>${BOOK_FULL[b]}</p></div>`);
    body = r.join('') + (bk.length ? `<h3>Spellbooks</h3><div class="cbooks">${bk.join('')}</div>` : '') + (fq.length ? `<h3>FAQ</h3>${fq.join('')}` : '') || `<p class="muted">Nothing found for "${query.replace(/[<>&"]/g, '')}".</p>`;
  } else if (tab === 'faq') body = FAQ.map(([a, b]) => `<details><summary>${a}</summary><p>${b}</p></details>`).join('');
  else if (tab in FACTIONS) body = factionPage(s, tab as FactionId);
  else body = `<nav class="toc">${RULES.map((e) => `<a href="#cx-${e.id}">${e.title}</a>`).join('')}</nav>` + RULES.map((e) => `<article id="cx-${e.id}"><h3>${e.title}</h3>${e.body}</article>`).join('');
  return `<div class="cxtabs">${tabs.map(([k, l]) => `<button class="chip ${tab === k && !q ? 'on' : ''}" data-cx="${k}" style="--c:${k in FACTIONS ? FACTIONS[k as FactionId].color : 'var(--gold)'}">${l}</button>`).join('')}
    <input id="cxq" type="search" placeholder="Search rules, Spellbooks, FAQ" value="${query.replace(/"/g, '&quot;')}"></div><div class="cxbody" style="--c:${tab in FACTIONS ? FACTIONS[tab as FactionId].color : 'var(--gold)'}">${body}</div>`;
}
