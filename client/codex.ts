// The Codex: complete in-game rules reference, faction pages (full card text, see cards.ts) and FAQ.
import { FACTIONS, UNIT_DEFS, type FactionId, type SpellbookId } from '../src/engine/data';
import type { GameState } from '../src/engine/types';
import { AID } from './aid';
import { unitTypes } from '../src/engine/engine';
import { BOOK_TEXT, FACTION_TEXT, OATH_TEXT, UNIT_COMBAT_TEXT, UNIT_COST_TEXT, face } from './cards';

type Entry = { id: string; title: string; tags: string; body: string };

export const BOOK_FULL = BOOK_TEXT;
// Bold the card heading ("Name (Timing):") and keep every word of the text.
export const fmt = (t: string) => { const head = t.indexOf('): '), i = head > 0 && head < 70 ? head + 1 : t.search(/: (?![^()]*\))/); return i > 0 ? `<b>${t.slice(0, i)}:</b> ${t.slice(i + 2)}` : t; };

const pretty = (b: string) => b.replace(/([a-z])([A-Z])/g, '$1 $2').replace('Yha Nthlei', "Y'ha Nthlei");

const RULES: Entry[] = [
  { id: 'goal', title: 'How to win', tags: 'win victory doom spellbooks 30 instant death elder signs lose', body: `
    <p>Each faction is a Great Old One trying to end the world first. You score <b>Doom</b>. The game ends at the end of a Doom phase when someone reaches <b>30 Doom</b>, or when a Ritual is performed on the last step of the Ritual track (<b>Instant Death</b>).</p>
    <p>You can only win with <b>all 6 Spellbooks</b>. The faction with the most Doom that has 6 Spellbooks wins. If nobody has 6, everyone loses and humanity survives.</p>
    <p><b>Elder Signs</b> are hidden Doom (worth 1, 2 or 3). Reveal them at any time; if that takes you to 30 during the Action phase, the game ends when the current turn is over.</p>` },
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
  { id: 'gates', title: 'Gates', tags: 'gate control abandoned build power doom', body: `<p>One Gate per Area (Yog-Sothoth, a living Gate, may share one). A Gate is <b>controlled</b> while one of your Cultists sits on it, and <b>abandoned</b> when nobody does. Controlled Gates give 2 Power and 1 Doom per Doom phase, let you Summon, and count for Rituals. Abandoned Gates give 1 Power to every faction. If the Cultist on a Gate dies, leaves or is captured, the Gate is abandoned.</p>` },
  { id: 'battle', title: 'Battle', tags: 'battle combat dice kill pain retreat surrounded pre post', body: `
    <ol><li><b>Pre-Battle.</b> Attacker uses Pre-Battle abilities, then defender.</li>
    <li><b>Roll.</b> Each side rolls dice equal to its total Combat. <b>6 = Kill, 4-5 = Pain, 1-3 = miss.</b></li>
    <li><b>Kills.</b> Each owner removes one of their Units per Kill.</li>
    <li><b>Pains.</b> Each owner picks Units to flee, one per Pain, to a neighbouring Area with no Units of the faction they fought. Attacker retreats first.</li>
    <li><b>Surrounded.</b> If Pained Units have nowhere to go, the owner loses one of them and the rest stay.</li>
    <li><b>Post-Battle</b> abilities, attacker first.</li></ol>
    <p>Only two factions ever fight; others in the Area just watch. Moving into an enemy Area does not start a battle.</p>` },
  { id: 'spellbooks', title: 'Spellbooks', tags: 'spellbook requirement earn objective six', body: `<p>Each faction has 6 Spellbooks and 6 requirements. Meet a requirement (like an achievement) and pick any Spellbook you don't have yet. You never lose it. Requirements that say "as your sole Action" use your whole Action. You need all 6 to win; at 6 your Battle becomes Unlimited.</p>` },
  { id: 'priest', title: 'High Priests (optional)', tags: 'high priest unspeakable oath sacrifice cultist option', body: `<p>Turn these on in the main menu. Each faction gets one High Priest: a new type of Cultist, cost 3, Combat 0. Recruit him like an Acolyte. He makes 1 Power, can build and hold a Gate, and can be Captured.</p>
    <p>${fmt(OATH_TEXT)}</p><p>He counts for anything that says Cultist, but not for cards that say Acolyte (Devolve, Dreams, Zingaya, The Million Favored Ones, Cannibalism).</p>` },
  { id: 'two', title: 'Two-player game', tags: '2 player duel decay marker', body: `<p>Two factions play on the 3-player side of the map, with the 4-player Ritual track and these changes:</p>
    <ul><li><b>Doom from losses.</b> When a Unit is Eliminated or Killed, the other player gains Doom equal to its Power cost. A Unit that dodges death gives half, rounded up. Units that are replaced give none.</li>
    <li><b>No Doom for Gates.</b> Holding Gates scores nothing in the Doom phase. Rituals still count them.</li>
    <li><b>Decay.</b> When it is your turn and you have no Power, the Decay marker goes up by 1. Before each turn, pay Power equal to Decay. It returns to 0 at Gather Power.</li>
    <li><b>No passing.</b> While you have Power you must take an Action.</li>
    <li>Thousand Forms, Ghroth and Dread Curse rolls are halved, rounded up. Yog-Sothoth has a Combat of 4.</li>
    <li>With only one rival, Windwalker may instead Eliminate Ithaqua as an Action to meet the requirement about a rival with six Spellbooks. Once either player has 6 Spellbooks, both have Unlimited Battle.</li></ul>` },
  { id: 'expansions', title: 'The three newer factions', tags: 'opener of the way sleeper windwalker expansion start ice age slumber sorcery nexus hibernate', body: `
    <p><b>Setup.</b> Sleeper starts in North America. Windwalker then picks a pole (Arctic Ocean or Antarctica), and Opener of the Way picks any Area nobody holds. Windwalker is never the very first First Player.</p>
    <p><b>Opener of the Way.</b> Yog-Sothoth is himself a Gate: he makes 2 Power and 1 Doom, and you may Summon where he stands. The Beyond One carries a Gate, with whoever controls it, anywhere on the map.</p>
    <p><b>Sleeper.</b> A Gate in Cursed Slumber leaves the map but keeps earning. A Serpent Man sent out by Ancient Sorcery lends you one enemy Unique Ability until the next Doom phase.</p>
    <p><b>Windwalker.</b> Hibernate ends your Actions for the Phase but keeps your Power for the next turn. While the Ice Age token lies on an Area, every enemy Action that ends there costs 1 more.</p>` },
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
  ['May Berserkergang take a Unit from outside the battle?', 'Yes. The enemy picks any of their Monsters or Cultists on the map.'],
  ['Does Yog-Sothoth count toward the 8 and 12 Gates?', 'Yes. He is a Gate for every purpose except The Beyond One.'],
  ['Can Rhan Tegoth take two results?', 'No. He can only ever receive one Combat result per battle, whether or not you pay for Eternal.'],
  ['When may Energy Nexus be used?', 'Before any battle in an Area with a Wizard, even one between two other factions. The Action must begin in that Area.'],
  ['May I use Channel Power more than once?', 'Yes, as long as you can pay 1 Power for each reroll.'],
  ['How are negotiations (Thousand Forms, Ghroth) handled here?', 'Enemies make offers one at a time in turn order. For Ghroth, Black Goat assigns any shortfall and each owner picks which Cultists they lose.'],
];

export function factionPage(s: GameState | null, f: FactionId): string {
  const d = FACTIONS[f], ft = FACTION_TEXT[f];
  const st = s?.f[f];
  const units = (s ? unitTypes(s, f) : d.units).map((t) => {
    const u = UNIT_DEFS[t];
    const goo = ft.goos.find((g) => g.name.replace(/^The /, '') === u.name.replace(/^The |^Great /, '')) ?? (u.kind === 'goo' ? ft.goos[0] : undefined);
    const combat = u.kind === 'goo' ? goo!.combat : UNIT_COMBAT_TEXT[t] ?? `Combat: ${u.combat}`;
    const cost = u.kind === 'goo' ? 'Awakened (see below)' : UNIT_COST_TEXT[t]?.replace('Cost: ', '') ?? `${u.cost} Power`;
    return `<tr><td><img src="./units/${face(f, t)}.webp" alt=""></td><td><b>${u.name}</b> <span class="muted">×${u.count}</span></td><td>${cost}</td><td>${combat}</td></tr>`;
  }).join('');
  const goos = ft.goos.map((g) => `<div class="cbook"><h4>${g.name}</h4><p>${fmt(g.awaken)}</p><p>${fmt(g.combat)}</p>${g.abilities.map((x) => `<p>${fmt(x)}</p>`).join('')}</div>`).join('');
  const reqs = d.reqs.map((r) => `<li class="${st?.reqsMet.includes(r.id) ? 'done' : ''}">${r.text}</li>`).join('');
  const books = d.spellbooks.map((b) => `<div class="cbook ${st?.spellbooks.includes(b) ? 'done' : ''}"><p>${fmt(BOOK_TEXT[b])}</p></div>`).join('');
  return `<h2 style="color:var(--c)">${d.name}</h2><p>${fmt(ft.ability)}</p>
    <h3>Units</h3><table class="unitsT"><tr><th></th><th>Unit</th><th>Cost</th><th>Combat</th></tr>${units}</table>
    <h3>Great Old Ones</h3><div class="cbooks">${goos}</div>
    <h3>Spellbook requirements</h3><ul class="reqs">${reqs}</ul>
    <h3>Spellbooks</h3><div class="cbooks">${books}</div>`;
}

export function codex(s: GameState | null, tab: string, query: string): string {
  const q = query.trim().toLowerCase();
  const tabs: [string, string][] = [['rules', 'Rules'], ['aid', 'Turn summary'], ['GC', 'Great Cthulhu'], ['CC', 'Crawling Chaos'], ['BG', 'Black Goat'], ['YS', 'Yellow Sign'], ['OW', 'Opener of the Way'], ['SL', 'Sleeper'], ['WW', 'Windwalker'], ['faq', 'FAQ']];
  let body = '';
  if (q) {
    const hit = (t: string) => t.toLowerCase().includes(q);
    const r = RULES.filter((e) => hit(e.title + e.tags + e.body)).map((e) => `<article><h3>${e.title}</h3>${e.body}</article>`);
    const fq = FAQ.filter(([a, b]) => hit(a + b)).map(([a, b]) => `<details open><summary>${a}</summary><p>${b}</p></details>`);
    const bk = (Object.keys(BOOK_FULL) as SpellbookId[]).filter((b) => hit(pretty(b) + BOOK_FULL[b])).map((b) => `<div class="cbook"><p>${fmt(BOOK_FULL[b])}</p></div>`);
    body = r.join('') + (bk.length ? `<h3>Spellbooks</h3><div class="cbooks">${bk.join('')}</div>` : '') + (fq.length ? `<h3>FAQ</h3>${fq.join('')}` : '') || `<p class="muted">Nothing found for "${query.replace(/[<>&"]/g, '')}".</p>`;
  } else if (tab === 'faq') body = FAQ.map(([a, b]) => `<details><summary>${a}</summary><p>${b}</p></details>`).join('');
  else if (tab === 'aid') body = AID.map((x) => `<article><h3>${x.title}</h3>${x.note ? `<p><i>${x.note}</i></p>` : ''}${x.body}</article>`).join('');
  else if (tab in FACTIONS) body = factionPage(s, tab as FactionId);
  else body = `<nav class="toc">${RULES.map((e) => `<a href="#cx-${e.id}">${e.title}</a>`).join('')}</nav>` + RULES.map((e) => `<article id="cx-${e.id}"><h3>${e.title}</h3>${e.body}</article>`).join('');
  return `<div class="cxtabs">${tabs.map(([k, l]) => `<button class="chip ${tab === k && !q ? 'on' : ''}" data-cx="${k}" style="--c:${k in FACTIONS ? FACTIONS[k as FactionId].color : 'var(--gold)'}">${l}</button>`).join('')}
    <input id="cxq" type="search" placeholder="Search rules, Spellbooks, FAQ" value="${query.replace(/"/g, '&quot;')}"></div><div class="cxbody" style="--c:${tab in FACTIONS ? FACTIONS[tab as FactionId].color : 'var(--gold)'}">${body}</div>`;
}
