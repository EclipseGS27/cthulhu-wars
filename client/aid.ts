// "Cthulhu Wars BJ Player Aid v2.1" (reference/rules/Cthulhu_Wars_-_BJ_Player_Aid_v2.1.pdf), word for word.
// Sections are keyed by the engine phase they describe, so the panel can light up the current one.

export interface AidSection { n: string; title: string; note?: string; phase: 'gather' | 'first' | 'doom' | 'action'; body: string }

export const AID: AidSection[] = [
  {
    n: '1.', title: 'Gather Power Phase', phase: 'gather', body: `
<ul class="plain">
<li>+1 Power for each Cultist you have on the map</li>
<li>+2 Power for each Gate you control</li>
<li>+1 Power for each abandoned Gate (each player gains one Power per gate)</li>
<li>+1 Power for each sacrificed Cultist (captured Cultists must be returned to owners)</li>
<li>+? Power for Faction abilities</li>
<li>+? <i>Minimum Power</i>: half of the Power of the Faction with the most Power (rounded up)</li>
</ul>`,
  },
  {
    n: '2.', title: 'Determine First Player Phase', phase: 'first', body: `
<ul class="dash">
<li>On turn one, Cthulhu is First Player (or random if Cthulhu is not a Faction).</li>
<li>On subsequent Turns First Player is the Faction with the highest Power after the Gather Power Phase, ties decided by the Player who was First Player last Turn.</li>
<li>The First Player determines the order of play, clockwise or counter-clockwise.</li>
</ul>`,
  },
  {
    n: '3.', title: 'Doom Phase', note: '(skip first turn)', phase: 'doom', body: `
<dl>
<dt>a. <b><i>Doom Track Advancement</i></b> - Each player advances their Doom Marker a number of spaces equal to his total Controlled Gates.</dt>
<dt>b. <b><i>Ritual of Annihilation</i></b> - Starting with the First Player, each player chooses if he wishes to perform one (and only one) Ritual of Annihilation.</dt>
<dd>1. Spend Power equal to the Ritual Marker amount (five to ten).</dd>
<dd>2. Advance the Ritual Marker one step.</dd>
<dd>3. Advance your Doom Marker equal to the number of Gates you Control.</dd>
<dd>4. Gain one Elder Sign for each GOO you have in play (18 - 1 Doom/ 12 - 2 Doom/ 6 - 3 Doom). <i>Elder Signs may be examined and revealed at any time.</i></dd>
<dt>c. <b><i>Special Events</i></b> - Faction special abilities take place in the order of play.</dt>
<dt>d. <b><i>Check for Game End</i></b> - If (1) the Doom Track advances to or beyond thirty OR (2) a player performs a Ritual of Annihilation while the Ritual Marker is on the ten space - the game ends at the conclusion of the Doom phase. Players may continue to perform Rituals of Annihilation (one total per phase) and reveal Elder Signs. The player with the most Doom points and six Spell Books wins the game.</dt>
</dl>`,
  },
  {
    n: '4.', title: 'Action Phase', phase: 'action', body: `
<ul class="dash"><li>Players take turns taking ONE Common or Unique Action until their Power is at zero (at zero no more actions are permitted). Players may perform any number of Unlimited Actions in any order with that one Action.</li></ul>
<h5>Common Actions</h5>
<ul class="acts">
<li><span class="c">(-1)</span> - <b><i>Recruit One Acolyte Cultist</i></b> - must have one Unit in the Area (unless none)</li>
<li><span class="c">(-3)</span> - <b><i>Recruit your High Priest</i></b> - optional rule, same conditions</li>
<li><span class="c">(-?)</span> - <b><i>Summon Monster</i></b> - only in an Area where you Control a Gate</li>
<li><span class="c">(-?)</span> - <b><i>Awaken Great Old One</i></b> - prerequisites differ by Faction</li>
<li><span class="c">(-3)</span> - <b><i>Build Gate</i></b> - must have a Cultist in an Area without a Gate; Control the Gate</li>
<li><span class="c">(-?)</span> - <b><i>Move Units</i></b> - move each Unit once to an adjacent area, one Power per Unit; Units may co-exist</li>
<li><span class="c">(-1)</span> - <b><i>Capture Cultist</i></b> - Monsters Protect from Monsters, GOO's from GOO's</li>
<li><span class="c">(-0)</span> - <b><i>Pass</i></b> - Discard all remaining Power, ending the Action Phase for you</li>
<li><span class="c">(-1)</span> - <b><i>Battle</i></b> - (Unlimited Action with six Spell Books; see below)</li>
</ul>
<h5>Unlimited Actions</h5>
<ul class="acts">
<li><span class="c">(-0)</span> - <b><i>Control or Abandon Gate</i></b> - if you have a Cultist in the same Area with an Abandoned Gate</li>
<li><span class="c">(-1)</span> - <b><i>Battle</i></b> - in any Area with you and another Faction; you must be able to roll one Combat die; (once per Area)
<ol>
<li><b><i>Pre-Battle Abilities</i></b> - Attacker, Defender then Bystanders in order of play</li>
<li><b><i>Battle</i></b> - Roll Combat dice simultaneously (6's - Kills; 4's and 5's = Pains).</li>
<li><b><i>Results and Post-Battle Abilities</i></b> - Results are applied fully to Attacker, then Defender. Players choose which of their Units are Killed, then Pained. Pained Units must retreat to an adjacent area with no Units of the Faction just Battled. If this is impossible, one of the Pained Units is killed; any other Pained Units are allowed to remain.</li>
</ol></li>
</ul>
<ul class="dash"><li><b><i>Action Phase Victory:</i></b> A player may reveal Elder Signs at any time (even during another player's turn) in order to equal thirty Doom points and end the game without giving a chance for another player to perform a Ritual of Annihilation. Other players may also reveal Elder Signs at this time.</li></ul>`,
  },
];
