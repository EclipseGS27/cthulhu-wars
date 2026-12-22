// The tutorial is a real two-player game on the real engine. The player is Great Cthulhu; Crawling Chaos follows
// a script and the battle dice are fixed, so every lesson lands on the same board. Three short turns, about 12 minutes.
// It teaches one idea at a time: say why, let the player do it, move on. The last task has no hand-holding.
import { activePrompt, createGame, type Command } from '../src/engine/engine';
import { botMove } from '../src/engine/bot';
import { UNIT_DEFS } from '../src/engine/data';
import { AREAS, isArea, type AreaId } from '../src/engine/map';
import { VIDEO } from './links';
import type { GameState } from '../src/engine/types';

export interface View { s: GameState; sel: AreaId | null; picked: Set<string>; moves: { unit: string; to: AreaId }[] }
export type Spot = { sel: string } | { area: AreaId };
interface Step {
  title: string; text: string;
  hold?: boolean; // your chance on the opponent's turn: it waits for you
  next?: string; // a reading step: label of its button
  todo?: (v: View) => string; spot?: (v: View) => Spot[];
  when?: (v: View) => boolean; // hold the step back until this is true
  allow?: (v: View, cmd: Command) => true | string;
  pick?: (v: View, unit: string) => true | string;
  done?: (v: View) => boolean;
}

const HOME: AreaId = 'SouthPacific', NEXT: AreaId = 'IndianOcean';
const at = (s: GameState, a: AreaId, f: string) => Object.values(s.units).filter((u) => u.loc === a && u.faction === f);
const gate = (s: GameState, a: AreaId) => s.gates.find((g) => g.area === a);
const keeper = (s: GameState, id: string) => s.gates.some((g) => g.controller === id);
const mine = (v: View) => activePrompt(v.s)?.faction === 'GC';
const asks = (v: View, kind: string) => { const p = activePrompt(v.s); return p?.faction === 'GC' && p.kind === kind; };
/** Your Action is still to come: the last one has been ended. */
const fresh = (v: View) => asks(v, 'action') && !v.s.turnState.mainDone;
const ending = (v: View) => asks(v, 'action') && v.s.turnState.mainDone;
const fighters = (v: View, a: AreaId) => at(v.s, a, 'GC').filter((u) => UNIT_DEFS[u.type].kind === 'monster').length;
const books = (v: View) => v.s.f.GC.spellbooks.length;
const openPrompt = (v: View) => activePrompt(v.s)?.kind === 'chooseSpellbook';
const select = (v: View, a: AreaId, then: Spot[]): Spot[] => (v.sel === a ? then : [{ sel: `[data-army="${a}"]` }, { area: a }]);
const pickWords = (a: AreaId) => `Select <b>${AREAS[a].name}</b> on the map or in your armies list.`;
const only = (types: Command['type'][], why: string) => (_: View, cmd: Command): true | string => (types.includes(cmd.type) ? true : why);

const CLEAR = '#sealBtn.lit';
const TIP = (text: string) => `<p class="tTip"><b>Strategy</b> ${text}</p>`;
const oceanFree = (v: View, a: AreaId) => AREAS[a].ocean && !gate(v.s, a);
const STEPS: Step[] = [
  {
    title: 'You are Great Cthulhu', next: 'Show me how',
    text: `<p>The stars are right, and several ancient powers want the Earth at once. You win by having the <b>most Doom</b> when the game ends, but only if you also own <b>all six Spellbooks</b>.</p><p>This track counts Doom. When someone reaches 30, the game is over.</p><p><a href="${VIDEO}" target="_blank" rel="noopener">Rather watch a video?</a></p>`,
    spot: () => [{ sel: '#z-altar .altarArt' }],
  },
  {
    title: 'Every turn has four phases', next: 'Next',
    text: `<ol><li><b>Gather Power:</b> everyone is paid for their Cultists and Gates.</li><li><b>First Player:</b> whoever has the most Power goes first.</li><li><b>Doom Phase:</b> Gates score Doom, and you may buy a Ritual.</li><li><b>Action Phase:</b> you take turns spending your Power.</li></ol><p>The lit one is happening now. The first turn skips straight to the Action Phase.</p>`,
    spot: () => [{ sel: '.phaseBox' }],
  },
  {
    title: 'Power pays for everything', next: 'Got it',
    text: `<p>This is your <b>Power</b>, the most important number on the table. You start with <b>8</b>. Every move, summon and battle is paid from it, and it does not come back until the next turn.</p><p>Players take <b>one Action each</b>, round and round. At 0 Power you can only watch while the others keep going.</p>${TIP('spend it all, but try not to be the first to run dry. Whoever acts last cannot be answered.')}`,
    spot: () => [{ sel: '#z-folio .powerReadout' }, { sel: '.board[data-f="GC"] .stats .st' }],
  },
  {
    title: 'Point at anything', next: 'Got it',
    text: `<p>Words with a <b>dotted line</b> explain themselves. Try it: rest your mouse on Gate, Monster or Great Old One in this sentence.</p><p>The same works for every number on a faction board, every Spellbook and every Action. Point at a faction's <b>round seal</b> to read its special power and requirements.</p><p>The <b>banners on the map</b> count each faction's Units there. Crossed swords show their Combat, and a small Gate means they control it.</p>`,
    spot: () => [{ sel: '.board[data-f="GC"], #z-cartL .cart' }],
  },
  {
    title: 'March a Cultist',
    text: `<p>Your six <b>Cultists</b> are your workers. They all stand in one place, which is a waste. A march costs <b>1 Power per Unit</b>, one Area at a time. One march can move <b>several Units, each to a different Area</b>, and still counts as one Action. For now, send just one.</p><p>Choose one who is <b>not on the Gate</b>. A Gate with nobody on it pays you nothing, and an enemy can take it. If its keeper does leave, another of your Cultists in the same Area can take over for free.</p>`,
    todo: (v) => (v.moves.length ? 'Confirm the march.' : v.picked.size ? `Now click the <b>${AREAS[NEXT].name}</b> on the map.` : v.sel === HOME ? 'Click one Cultist who is not sitting on the Gate.' : pickWords(HOME)),
    spot: (v) => (v.moves.length ? [{ sel: '#z-orders .march .med.gold' }] : v.picked.size ? [{ area: NEXT }] : select(v, HOME, [{ sel: '#z-folio .port[data-unit^="GC-Acolyte"]:not(.gk)' }])),
    allow: (v, cmd) => (cmd.type !== 'move' ? 'First, move a Cultist.' : cmd.moves.length !== 1 ? 'Just one Cultist for now. You need the Power later.' : keeper(v.s, cmd.moves[0].unit) ? 'That Cultist is holding your Gate. Send a different one.' : cmd.moves[0].to !== NEXT ? `Send them to the ${AREAS[NEXT].name} this time.` : true),
    pick: (v, id) => (keeper(v.s, id) ? 'That Cultist holds your Gate: see the small Gate on their portrait. If they leave, the Gate stops paying you. Pick another one.' : true),
    done: (v) => at(v.s, NEXT, 'GC').length > 0,
  },
  {
    title: 'Build a Gate',
    text: `<p><b>Gates</b> are the heart of the game. A Gate with your Cultist on it gives <b>2 Power and 1 Doom every turn</b>. One costs 3 Power, and each Area can hold only one.</p>${TIP('an early second Gate pays for itself by the turn after next. Most strong openings build one on turn one.')}`,
    todo: (v) => (v.sel === NEXT ? 'Choose <b>Build Gate</b>.' : pickWords(NEXT)),
    spot: (v) => select(v, NEXT, [{ sel: '#z-orders [data-cmd="buildGate"]' }]),
    allow: (_, cmd) => (cmd.type === 'buildGate' && cmd.area === NEXT ? true : `Build your second Gate in the ${AREAS[NEXT].name}.`),
    done: (v) => !!gate(v.s, NEXT),
  },
  {
    title: 'Summon a guard',
    text: `<p>Cultists cannot defend themselves. <b>Monsters</b> can. You Summon them at any Gate you control and pay the price on their card.</p><p>A <b>Starspawn</b> costs 3 and is the toughest Monster you have.</p>`,
    todo: (v) => (v.sel === HOME ? 'Choose <b>Summon Starspawn</b>.' : pickWords(HOME)),
    spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="summon:Starspawn"]' }]),
    allow: (_, cmd) => (cmd.type === 'summon' && cmd.unit === 'Starspawn' && cmd.area === HOME ? true : `Summon the Starspawn in the ${AREAS[HOME].name}.`),
    done: (v) => at(v.s, HOME, 'GC').some((u) => u.type === 'Starspawn'),
  },
  {
    title: 'Capture the intruder',
    text: `<p>An enemy Cultist flew into your waters with nobody to protect them. Your Starspawn can <b>Capture</b> them. A Capture <b>always costs 1 Power</b> and needs no dice.</p><p>Who can stop it?</p><ul><li>Any enemy Monster or Great Old One in the Area blocks a <b>Monster's</b> Capture.</li><li>A <b>Great Old One</b> ignores Monsters. Only another Great Old One blocks it.</li></ul><p>You are paid 1 Power for the prisoner next turn, and the enemy is a worker short.</p>`,
    when: (v) => fresh(v) && at(v.s, HOME, 'CC').length > 0,
    todo: (v) => (v.sel === HOME ? 'Choose <b>Capture</b>.' : pickWords(HOME)),
    spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="capture"]' }]),
    allow: only(['capture'], 'Take the prisoner while you can.'),
    done: (v) => Object.values(v.s.units).some((u) => u.loc === 'captured'),
  },
  {
    title: 'What just happened', next: 'What is this decision?',
    text: `<p>Everyone ran out of Power, so a new turn began.</p><p><b>Gather Power</b> paid you 11: 6 for six Cultists, 4 for two Gates, 1 for your prisoner. That was the most, so you are still <b>First Player</b>. Then the <b>Doom Phase</b> scored 1 Doom for each of your two Gates.</p><p>The Doom Phase is not over yet.</p>`,
    when: (v) => v.s.turn === 2 && asks(v, 'ritual'),
    spot: () => [{ sel: '.board[data-f="GC"] .stats, #z-cartL .cart .stats' }],
  },
  {
    title: 'Say no to this Ritual',
    text: `<p>Once a turn you may pay for a <b>Ritual of Annihilation</b>. It scores your Gates again, plus one <b>Elder Sign</b> (1 to 3 hidden Doom) for each of <b>your own</b> Great Old Ones in play. The big number at the top is its price. It rises each time anyone performs one.</p><p>You have no Great Old One yet, so today it would buy only 2 Doom. Cthulhu costs <b>10 Power</b>, and you have 11.</p>`,
    todo: () => 'Choose <b>Not this turn</b>.',
    spot: () => [{ sel: '#z-overlay .wax.ghost' }],
    allow: (_, cmd) => (cmd.type === 'ritual' && !cmd.perform ? true : 'Save that Power. You need 10 of it for Cthulhu.'),
    done: (v) => v.s.turn === 2 && !asks(v, 'ritual'),
  },
  {
    title: 'Your first Spellbook',
    text: `<p>Each faction has <b>six requirements</b>. Meet one and you take <b>any</b> of its Spellbooks, for good. Each is a new power, and you cannot win without all six.</p><p>Great Cthulhu's six are:</p><ul><li>Reach your first Doom Phase (just done)</li><li>Awaken Cthulhu</li><li>Kill or Devour one enemy in a Battle</li><li>Kill or Devour two enemies in a Battle</li><li>Control three ocean Gates, or have four on the map</li><li>Reach a Doom Phase with five Spellbooks</li></ul>`,
    when: openPrompt,
    todo: () => 'Pick any Spellbook. There is no wrong answer here.',
    spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Pick a Spellbook first.'),
    done: (v) => books(v) >= 1,
  },
  {
    title: 'Awaken Cthulhu',
    text: `<p>The <b>Action Phase</b> begins, and you have 11 Power. <b>Great Old Ones</b> are the giants of the game, and each wakes in its own way. Great Cthulhu costs <b>10 Power</b> and needs a Gate you control in the South Pacific.</p>${TIP('a Great Old One guards your Cultists, wins Battles and earns an Elder Sign at every Ritual. Getting yours out early is nearly always right.')}`,
    when: fresh,
    todo: (v) => (v.sel === HOME ? 'Choose <b>Awaken Great Cthulhu</b> for 10 Power.' : pickWords(HOME)),
    spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="awaken:Cthulhu"]' }]),
    allow: only(['awaken'], 'Awaken Cthulhu. That is what the 10 Power is for.'),
    done: (v) => !!v.s.f.GC.awakened.Cthulhu,
  },
  {
    title: 'Another Spellbook',
    text: `<p>Awakening Cthulhu was one of your six requirements, so you pick again.</p>${TIP('when you do not know what to do, look at your unmet requirements. They are a to-do list, and in a normal game they are listed on the left.')}<p>Everything you have learned stays on your faction board. Point at a Spellbook there to read it again.</p>`,
    when: openPrompt,
    todo: () => 'Pick your second Spellbook.',
    spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Pick a Spellbook first.'),
    done: (v) => books(v) >= 2,
  },
  {
    title: 'They dare to attack',
    text: `<p>Crawling Chaos flew an army into your lair. You have <b>1 Power</b> left, which is exactly what a <b>Battle</b> costs.</p><p>Each side rolls dice equal to its total <b>Combat</b>. You have 9: six for Cthulhu, three for the Starspawn. They have 1.</p>`,
    when: (v) => fresh(v) && at(v.s, HOME, 'CC').length > 1,
    todo: (v) => (v.sel === HOME ? 'Choose <b>Battle Crawling Chaos</b>.' : pickWords(HOME)),
    spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="battle"]' }]),
    allow: only(['battle'], 'Fight them. They came to you.'),
    done: (v) => !!v.s.battle,
  },
  {
    title: 'The battle table: your side', next: 'And the other side?',
    text: `<p>The attacker is always on the left. That is you. Each card is one of your Units, and its number is the <b>dice it adds</b>.</p><p>A small Gate on a card marks the Cultist who <b>controls the Gate</b> here. Try not to lose that one.</p>`,
    when: (v) => !!v.s.battle, spot: () => [{ sel: '.ws.att' }],
  },
  {
    title: 'The battle table: their side', next: 'Ready',
    text: `<p>The defender is on the right. A Battle always runs in this order:</p><ol><li>Powers used before the dice</li><li>Each side rolls</li><li>Each side assigns the Kills and Pains it took to its <b>own</b> Units</li><li>Pained Units retreat</li></ol>`,
    when: (v) => !!v.s.battle, spot: () => [{ sel: '.ws.def' }],
  },
  {
    title: 'Devour, then roll',
    text: `<p>Some powers work <b>before</b> the dice. While Cthulhu is in the fight, the enemy must feed him one Unit.</p><p>After that, press <b>Roll</b> to throw your dice:</p><ul class="dl"><li><b>6</b> is a Kill</li><li><b>4 or 5</b> is a Pain: a Unit must run away</li><li><b>1 to 3</b> misses</li></ul>`,
    todo: () => 'Use <b>Devour</b>, then roll your dice.',
    spot: () => [{ sel: '#z-overlay .war .ability' }],
    allow: (v, cmd) => (cmd.type === 'devour' || (cmd.type === 'preDone' && !!v.s.battle?.preUsed.GC?.includes('devour')) ? true : 'Use Devour before you roll.'),
    done: (v) => !v.s.battle || v.s.battle.step === 'assign' || asks(v, 'assign') || asks(v, 'retreat'),
  },
  {
    title: 'Take your losses',
    text: `<p>They landed one Pain on you. <b>You choose</b> which of your Units takes it, with the <b>Kill</b> and <b>Pain</b> buttons under each card.</p><p>A spare Cultist can run, so Cthulhu stays put. That is already marked for you.</p>${TIP('give Kills to your cheapest Units, and keep Pain off the Cultist who holds the Gate.')}`,
    when: (v) => asks(v, 'assign') || asks(v, 'retreat') || !v.s.battle,
    todo: () => 'The Pain is on a spare Cultist. Press <b>Confirm losses</b>.',
    spot: () => [{ sel: CLEAR }],
    allow: (v, cmd) => (cmd.type !== 'assign' ? 'Settle the losses first.' : Object.keys(cmd.results).some((id) => keeper(v.s, id)) ? 'That Cultist holds your Gate. Let someone else run.' : Object.keys(cmd.results).some((id) => UNIT_DEFS[v.s.units[id].type].kind !== 'cultist') ? 'Keep your fighters here. Give the Pain to a spare Cultist.' : true),
    done: (v) => !asks(v, 'assign'),
  },
  {
    title: 'Retreat',
    text: `<p>A Pained Unit must leave. It goes to an Area that is <b>next to the Battle</b> and holds <b>none of the enemy's Units</b>. Areas that are not allowed are greyed out.</p><p>If there is nowhere to go, one of the retreating Units dies and the rest stay.</p>`,
    when: (v) => asks(v, 'retreat') || !v.s.battle,
    todo: () => (document.querySelector(CLEAR) ? 'Press <b>Confirm retreat</b>.' : 'Pick where the Cultist runs to.'),
    spot: () => [{ sel: document.querySelector(CLEAR) ? CLEAR : '.war .dests' }],
    allow: only(['retreat'], 'Choose where to retreat first.'),
    done: (v) => !v.s.battle,
  },
  {
    title: 'Three down, two Spellbooks',
    text: `<p>You destroyed three enemy Units in one Battle. That meets <b>two</b> requirements at once: one enemy, and two more. You now have four of six on turn two, which is a superb start.</p>`,
    when: openPrompt,
    todo: (v) => (books(v) >= 3 ? 'Pick one more.' : 'Pick two Spellbooks.'),
    spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Pick a Spellbook first.'),
    done: (v) => books(v) >= 4,
  },
  {
    title: 'Now the Ritual is worth it',
    text: `<p>Turn three, 10 Power. This time one of <b>your own</b> Great Old Ones is in play, so the Ritual pays 2 Doom <b>and</b> a hidden Elder Sign. It is also still at its cheapest price.</p>${TIP('Rituals win games, but the Power is gone before the Action Phase starts. Check that you can still afford what you need.')}`,
    when: (v) => v.s.turn === 3 && asks(v, 'ritual'),
    todo: () => '<b>Press and hold</b> to perform the Ritual.',
    spot: () => [{ sel: '#z-overlay .wax.red' }],
    allow: (_, cmd) => (cmd.type === 'ritual' && cmd.perform ? true : 'This one is worth paying for. Hold the red button.'),
    done: (v) => v.s.turn === 3 && v.s.ritual.pos > 0,
  },
  {
    title: 'One march, two Areas',
    text: `<p>Your fifth Spellbook needs <b>three ocean Gates</b>. You have two, and 5 Power: 2 to march and 3 to build.</p><p>Do two jobs in <b>one Action</b>. Send a spare Cultist to an <b>empty ocean</b>, and send the <b>Starspawn</b> to guard your Gate in the ${AREAS[NEXT].name}.</p>`,
    when: fresh,
    todo: (v) => (v.moves.length > 1 ? 'Confirm the march.' : v.picked.size ? 'Click where this Unit should go.' : v.moves.length ? 'Good. Now add the other one, to a different Area.' : 'Click a Unit, click its Area, then do the same for the second.'),
    spot: (v) => (v.moves.length > 1 ? [{ sel: '#z-orders .march .med.gold' }] : v.sel === HOME || v.picked.size || v.moves.length ? [] : select(v, HOME, [])),
    pick: (v, id) => (keeper(v.s, id) ? 'That Cultist is holding a Gate. Pick one who is free.' : UNIT_DEFS[v.s.units[id].type].kind === 'goo' ? 'Cthulhu guards your home. Leave him there.' : true),
    allow: (v, cmd) => {
      if (cmd.type !== 'move') return 'March the two of them first.';
      const ofKind = (k: string) => cmd.moves.filter((m) => UNIT_DEFS[v.s.units[m.unit].type].kind === k), c = ofKind('cultist'), m = ofKind('monster');
      if (cmd.moves.length !== 2 || c.length !== 1 || m.length !== 1) return 'Send exactly two: one spare Cultist and the Starspawn. Keep 3 Power for the Gate.';
      if (keeper(v.s, c[0].unit)) return 'That Cultist is holding a Gate. Move one who is free.';
      return !AREAS[c[0].to].ocean ? 'The Cultist needs an ocean. That is land.' : gate(v.s, c[0].to) ? 'There is already a Gate there. Send the Cultist to an empty ocean.' : m[0].to !== NEXT ? `Send the Starspawn to the ${AREAS[NEXT].name}.` : true;
    },
    done: (v) => fighters(v, NEXT) > 0,
  },
  {
    title: 'The third Gate',
    text: `<p>Your Cultist is in place, your second Gate has a guard, and Cthulhu holds the first.</p>`,
    when: fresh,
    todo: () => 'Build a Gate where your lone Cultist stands.',
    allow: (v, cmd) => (cmd.type === 'buildGate' && oceanFree(v, cmd.area) ? true : 'Select the ocean your Cultist just reached, then choose Build Gate.'),
    done: (v) => openPrompt(v) || books(v) >= 5,
  },
  {
    title: 'Five of six',
    text: `<p>Three ocean Gates. Take your fifth Spellbook.</p><p>The sixth comes by itself: Great Cthulhu gets it, with an Elder Sign, in the next Doom Phase.</p>`,
    when: openPrompt,
    todo: () => 'Pick your fifth Spellbook.',
    spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Pick a Spellbook first.'),
    done: (v) => books(v) >= 5,
  },
  {
    title: 'What six Spellbooks give you', next: 'Good to know',
    text: `<p>Two things change once a faction owns all six:</p><ul><li><b>It can win.</b> Without them, even 30 Doom loses.</li><li><b>Its Battles are Unlimited.</b> A Battle no longer uses up your one Action. In a single turn you may fight as many as you like, before or after that Action.</li></ul><p>Each Battle still costs 1 Power, and you can fight only once in each Area. A red <b>Unlimited Battle</b> banner on a faction board warns you who can do this.</p>`,
    spot: () => [{ sel: '.board[data-f="GC"] .pips, #z-cartL .pips' }],
  },
  {
    title: 'You are ready', next: 'Keep playing this game',
    text: `<p>That is the whole game: <b>Gates</b> for Power and Doom, <b>Monsters</b> to guard them, <b>requirements</b> for Spellbooks, and <b>Rituals</b> to finish.</p><p>Four habits that win:</p><ul><li>Spend all your Power each turn.</li><li>Never leave a Cultist alone near an enemy Monster.</li><li>Check your requirements before you choose an Action.</li><li>Watch who still has Power. They act after you.</li></ul><p>You can carry on from here against an easy bot.</p>`,
  },
];

/** What Crawling Chaos has just done, and why. It waits while you read. */
const WHY: Record<string, (s: GameState, cmd: Command) => [string, string, AreaId?]> = {
  '1:8': () => ['Crawling Chaos spreads out', '<p>It flew a Cultist to <b>Arabia</b>. It is doing what you did: one worker in an empty Area is the first step to a second Gate.</p><p>Its Units <b>fly</b>, so they can cross two Areas in one march. That is its faction power.</p>', 'Arabia'],
  '1:7': () => ['Crawling Chaos builds a Gate', '<p>A second Gate in <b>Arabia</b>. Now it will also earn 2 more Power and 1 Doom every turn, so it keeps pace with you.</p>', 'Arabia'],
  '1:4': () => ['Crawling Chaos sends a scout', '<p>It flew a Cultist into <b>your</b> South Pacific. It hopes to be in place to steal your Gate if its keeper ever leaves.</p><p>But it sent no Monster along, and you have a Starspawn there. That is a mistake you can punish.</p>', HOME],
  '1:3': () => ['Crawling Chaos arms itself', '<p>It Summoned a <b>Flying Polyp</b> for 2 Power. It has just lost a worker, so now it wants Monsters: to guard its own Cultists and to threaten yours.</p>', 'SouthAsia'],
  '1:1': () => ['Crawling Chaos spends its last Power', '<p>A <b>Nightgaunt</b> for its last Power. Leftover Power is mostly wasted, so spending it all is right. You are both at 0 now, which ends the Action Phase.</p>', 'SouthAsia'],
  '2:9': () => ['Crawling Chaos attacks your home', '<p>One march moved <b>four Units</b> for 4 Power: two Monsters and two Cultists. It wants to be next to Cthulhu before you have Power to spare, and to threaten your Gate.</p><p>It moved but has not fought yet: a march and a Battle are separate Actions. So you strike first.</p>', HOME],
  '3:7': () => ['Crawling Chaos rebuilds', '<p>It <b>Recruited</b> a Cultist for 1 Power. After losing so many it earns very little, so replacing workers comes before anything else.</p>', 'SouthAsia'],
};

/** A short extra lesson for players who know the game: the optional High Priest. */
const priest = (v: View) => Object.values(v.s.units).find((u) => u.id.startsWith('GC-HighPriest'))!;
const guarded = (v: View) => at(v.s, NEXT, 'GC').some((u) => UNIT_DEFS[u.type].kind === 'monster');
const PRIEST_STEPS: Step[] = [
  {
    title: 'Meet the High Priest', next: 'Show me',
    text: `<p>An optional rule gives every faction <b>one High Priest</b>. He is a Cultist in every way: he earns 1 Power a turn, builds and holds Gates, has no Combat, and can be Captured.</p><p>He costs <b>3 Power</b> instead of 1. What you pay for is one trick, and it can be worth far more than that.</p>`,
    spot: () => [{ sel: '#z-folio .powerReadout' }],
  },
  {
    title: 'Recruit him',
    text: `<p>You Recruit him like any Cultist, in an Area where you have a Unit.</p>`,
    todo: (v) => (v.sel === HOME ? 'Choose <b>Recruit High Priest</b>.' : pickWords(HOME)),
    spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="recruit:HighPriest"]' }]),
    allow: (_, cmd) => (cmd.type === 'recruit' && cmd.unit === 'HighPriest' && cmd.area === HOME ? true : `Recruit the High Priest in the ${AREAS[HOME].name}.`),
    done: (v) => isArea(priest(v).loc),
  },
  {
    title: 'Send him out with a friend',
    text: `<p>He works like the others, so put him to work. March him to the ${AREAS[NEXT].name} together with <b>one ordinary Cultist</b>. You will see why he needs company.</p>`,
    todo: (v) => (v.moves.length > 1 ? 'Confirm the march.' : v.moves.length ? 'Add the second one too.' : v.picked.size > 1 ? `Now click the <b>${AREAS[NEXT].name}</b> on the map.` : v.picked.size ? 'Pick one more: the priest and one Cultist go together.' : v.sel === HOME ? 'Click the High Priest and one free Cultist.' : pickWords(HOME)),
    spot: (v) => (v.moves.length > 1 ? [{ sel: '#z-orders .march .med.gold' }] : v.picked.size > 1 ? [{ area: NEXT }] : select(v, HOME, [{ sel: v.picked.has(priest(v).id) || v.moves.some((m) => m.unit === priest(v).id) ? '#z-folio .port[data-unit^="GC-Acolyte"]:not(.gk):not(.planned)' : '#z-folio .port[data-unit^="GC-HighPriest"]' }])),
    pick: (v, id) => (keeper(v.s, id) ? 'That Cultist holds your Gate. Pick another one.' : true),
    allow: (v, cmd) => (cmd.type !== 'move' ? 'First, march the two of them.' : cmd.moves.length !== 2 || !cmd.moves.some((m) => m.unit === priest(v).id) ? 'Send exactly two: the High Priest and one Cultist.' : cmd.moves.some((m) => keeper(v.s, m.unit)) ? 'Leave the Cultist who holds your Gate.' : cmd.moves.some((m) => m.to !== NEXT) ? `Send both to the ${AREAS[NEXT].name}.` : true),
    done: (v) => priest(v).loc === NEXT,
  },
  {
    title: 'Build, and go broke',
    text: `<p>A Gate costs 3, and 3 is all you have left. Normally that ends your turn for good: with <b>no Power</b> you sit and watch while the others keep acting.</p>`,
    todo: (v) => (v.sel === NEXT ? 'Choose <b>Build Gate</b>.' : pickWords(NEXT)),
    spot: (v) => select(v, NEXT, [{ sel: '#z-orders [data-cmd="buildGate"]' }]),
    allow: (_, cmd) => (cmd.type === 'buildGate' && cmd.area === NEXT ? true : `Build the Gate in the ${AREAS[NEXT].name}.`),
    done: (v) => !!gate(v.s, NEXT),
  },
  {
    title: 'The Unspeakable Oath', hold: true,
    text: `<p>A Nightgaunt just landed on your new Gate. Next it will drag someone off, and you have 0 Power. They think you are finished.</p><p>After <b>any</b> player's Action, even on their turn, you may sacrifice your High Priest and gain <b>2 Power</b>. He goes back to your Pool, not to them.</p>`,
    when: (v) => at(v.s, NEXT, 'CC').length > 0,
    todo: () => 'Press the glowing <b>Oath seal</b>, then Confirm.',
    spot: () => [{ sel: '.oathSeal' }],
    allow: only(['oath'], 'Swear the Oath: press the glowing seal.'),
    done: (v) => priest(v).loc === 'pool' && at(v.s, NEXT, 'GC').length > 0,
  },
  {
    title: 'You are back in the game',
    text: `<p>You have Power again, so you get another Action. The Cultist you sent along still holds the Gate. Had the priest gone alone, the Gate would now stand empty.</p><p>Spend the 2 Power on a guard.</p>`,
    todo: (v) => (v.sel === NEXT ? 'Choose <b>Summon Shoggoth</b>.' : pickWords(NEXT)),
    spot: (v) => select(v, NEXT, [{ sel: '#z-orders [data-cmd="summon:Shoggoth"]' }]),
    allow: (_, cmd) => (cmd.type === 'summon' && cmd.area === NEXT && cmd.unit === 'Shoggoth' ? true : `Summon a Shoggoth in the ${AREAS[NEXT].name}.`),
    done: guarded,
  },
  {
    title: 'When to swear', next: 'Keep playing this game',
    text: `<p>Good moments for the Oath:</p><ul><li><b>He is about to be Captured or killed.</b> Then you would get nothing for him.</li><li><b>Everyone else is out of Power.</b> Two more Power means Actions nobody can answer.</li><li><b>You are 1 or 2 short</b> of a Great Old One or a Ritual. It also works while Power is gathered and in the Doom phase.</li></ul><p>You can Recruit him again for 3. Watch rival priests too: a player at 0 Power is not always finished.</p>`,
  },
];
export type Course = 'main' | 'priests';

export class Tutorial {
  private i = 0; private live = false; hint = '';
  /** The note about the opponent's last move, until it has been read. */
  why: [string, string, AreaId?] | null = null; private ended = 0;
  private steps: Step[];
  constructor(at = 0, readonly course: Course = 'main') { this.steps = course === 'priests' ? PRIEST_STEPS : STEPS; this.i = Math.max(0, Math.min(this.steps.length - 2, at)); }
  static start(course: Course = 'main'): GameState {
    if (course === 'priests') return createGame(['GC', 'CC'], 77, { highPriests: true, manual: true });
    const s = createGame(['GC', 'CC'], 77, { manual: true });
    s.diceQueue = [6, 6, 5, 4, 3, 2, 1, 2, 3, /* enemy */ 4]; // the only roll in the lesson
    return s;
  }
  get step() { return this.steps[this.i]; }
  get index() { return this.i; }
  get total() { return this.steps.length; }
  get last() { return this.i === this.steps.length - 1; }
  /** The step has been introduced. Before that, the opponent is still moving. */
  get shown() { return this.live; }
  /** True while the player is reading: the opponent waits. */
  get reading() { return !!this.why || (this.live && (!!this.step.next || !!this.step.hold)); }
  /** Remember why the opponent did this, just before it is carried out. */
  note(s: GameState, cmd: Command) { this.why = this.course === 'main' && cmd.type !== 'endTurn' && cmd.type !== 'pass' && activePrompt(s)?.kind === 'action' ? WHY[`${s.turn}:${s.f.CC.power}`]?.(s, cmd) ?? null : null; }
  /** What the panel shows: a step, the opponent's move, or the reminder to end the turn. */
  card(v: View): { title: string; text: string; next?: string } | null {
    if (this.why) return { title: this.why[0], text: this.why[1], next: 'Go on' };
    if (ending(v) && !(this.live && this.step.next)) return this.ended ? { title: 'End your turn', text: '<p>Your Action is done.</p>' }
      : { title: 'End your turn', text: '<p>You get one Action, so this is where your turn stops. It never ends by itself: you can look at the board first.</p><p>In a normal game there is an <b>Undo</b> button here too, in case you change your mind.</p>' };
    return this.live ? { title: this.step.title, text: this.step.text, next: this.step.next } : null;
  }

  /** Move past every finished step. Returns true if anything changed. */
  check(v: View): boolean {
    const before = `${this.i}${this.live}`;
    for (;;) {
      const st = this.step;
      if (!this.live && !this.why && (st.when ?? ((x: View) => !ending(x) && (!!st.next || mine(x))))(v)) this.live = true;
      if (this.live && st.done?.(v) && !this.last) { this.i++; this.live = false; this.hint = ''; continue; }
      break;
    }
    return before !== `${this.i}${this.live}`;
  }
  next() { if (this.why) { this.why = null; return; } if (this.reading && !this.last) { this.i++; this.live = false; this.hint = ''; } }
  allows(v: View, cmd: Command): true | string {
    if (cmd.type === 'endTurn') { this.ended++; return true; }
    if (ending(v)) return 'That was your one Action. Press End Turn.';
    if (!this.live || this.step.next) return 'Read the note first.';
    return this.step.allow?.(v, cmd) ?? true;
  }
  picks(v: View, unit: string): true | string { return (this.live && this.step.pick?.(v, unit)) || true; }
  spots(v: View): Spot[] { if (this.why) return this.why[2] ? [{ area: this.why[2] }] : []; if (ending(v) && !(this.live && this.step.next)) return [{ sel: '#sealBtn' }]; return this.live && (this.step.next || this.step.hold || mine(v)) ? this.step.spot?.(v) ?? [] : []; }
  todo(v: View): string { if (ending(v)) return 'Press <b>End Turn</b>, bottom right.'; return this.live && (this.step.hold || mine(v)) ? this.step.todo?.(v) ?? '' : 'Watch: Crawling Chaos is taking its turn.'; }

  /** Crawling Chaos follows the script while it can, and falls back to the ordinary bot for routine choices. */
  static rival(s: GameState, course: Course = 'main'): Command {
    const p = activePrompt(s)!;
    if (p.kind === 'action' && s.turnState.mainDone) return { type: 'endTurn' };
    if (course === 'priests') {
      if (p.kind !== 'action') return botMove(s, 'easy', () => 0);
      const power = s.f.CC.power;
      if (power === 6) return { type: 'move', moves: [{ unit: 'CC-Nightgaunt-1', to: NEXT }] };
      return power > 4 ? { type: 'summon', unit: 'Nightgaunt', area: 'SouthAsia' } : { type: 'pass' };
    }
    if (p.kind === 'ritual') return { type: 'ritual', perform: false };
    if (p.kind !== 'action') return botMove(s, 'hard', () => 0);
    const power = s.f.CC.power, base: AreaId = 'SouthAsia';
    const go = (ids: string[], to: AreaId): Command => ({ type: 'move', moves: ids.filter((id) => isArea(s.units[id].loc)).map((unit) => ({ unit, to })) });
    if (s.turn === 1) {
      if (power === 8) return go(['CC-Acolyte-2'], 'Arabia');
      if (power === 7) return { type: 'buildGate', area: 'Arabia' };
      if (power === 4) return go(['CC-Acolyte-3'], HOME);
      if (power === 3) return { type: 'summon', unit: 'FlyingPolyp', area: base };
      return { type: 'summon', unit: 'Nightgaunt', area: base };
    }
    if (s.turn === 2 && power === 9) return go(['CC-Nightgaunt-1', 'CC-FlyingPolyp-1', 'CC-Acolyte-4', 'CC-Acolyte-5'], HOME);
    if (s.turn === 3 && power === 7) return { type: 'recruit', area: base };
    return { type: 'pass' };
  }
}
