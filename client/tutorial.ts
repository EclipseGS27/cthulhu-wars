// The lessons are short games on the real engine. The player is Great Cthulhu, Crawling Chaos follows a script and the
// battle dice are fixed, so every lesson lands on the same board. How they teach is written down in docs/tutorial.md:
// act first, one idea at a time, few words, the screen fills up as it is explained, and help comes only when it is needed.
import { activePrompt, apply, createGame, type Command } from '../src/engine/engine';
import { botMove } from '../src/engine/bot';
import { FACTIONS, UNIT_DEFS, type SpellbookId } from '../src/engine/data';
import { AREAS, isArea, type AreaId } from '../src/engine/map';
import type { GameState } from '../src/engine/types';

export interface View { s: GameState; sel: AreaId | null; picked: Set<string>; moves: { unit: string; to: AreaId }[] }
export type Spot = { sel: string } | { area: AreaId };
/** Parts of the screen that stay hidden until a lesson explains them. */
export type Part = 'boards' | 'turn' | 'books' | 'doom' | 'ritual';
interface Step {
  say: string; // one or two short sentences, spoken by your Acolyte
  ask?: [question: string, answer: string][]; // what a new player would ask here. Asking is always welcome and never holds the lesson up
  intro?: { who: string; win: string; fun: string }; // before any rule: who are we, how do we win, why is this fun
  free?: boolean; // the test round: nothing is refused
  goal?: string; // what to do. A step without one is only read
  next?: string; // a reading step: label of its button
  todo?: (v: View) => string; spot?: (v: View) => Spot[]; // how to do it, shown when asked for or when the player is stuck
  show?: boolean; // something new: show how at once
  hold?: boolean; // your chance on the opponent's turn: it waits for you
  see?: Part[]; tasks?: boolean; // what appears on the screen now; tasks: the Spellbook requirements, for this step only
  clear?: boolean; // keep decisions out of sight while this is read
  when?: (v: View) => boolean; // hold the step back until this is true
  allow?: (v: View, cmd: Command) => true | string;
  pick?: (v: View, unit: string) => true | string;
  done?: (v: View) => boolean;
}
export type Course = 'gate' | 'awaken' | 'battle' | 'ritual' | 'end' | 'free' | 'priests';
export interface Lesson { id: Course; title: string; line: string; art: string; minutes: number; learned: string[]; see: Part[]; steps: Step[] }

const HOME: AreaId = 'SouthPacific', NEXT: AreaId = 'IndianOcean';
const at = (s: GameState, a: AreaId, f: string) => Object.values(s.units).filter((u) => u.loc === a && u.faction === f);
const gate = (s: GameState, a: AreaId) => s.gates.find((g) => g.area === a);
const keeper = (s: GameState, id: string) => s.gates.some((g) => g.controller === id);
const onScreen = (sel: string) => typeof document !== 'undefined' && !!document.querySelector(sel);
const mine = (v: View) => activePrompt(v.s)?.faction === 'GC';
const asks = (v: View, kind: string) => { const p = activePrompt(v.s); return p?.faction === 'GC' && p.kind === kind; };
/** Your Action is still to come: the last one has been ended. */
const fresh = (v: View) => asks(v, 'action') && !v.s.turnState.mainDone;
const ending = (v: View) => asks(v, 'action') && v.s.turnState.mainDone;
const books = (v: View) => v.s.f.GC.spellbooks.length;
const openPrompt = (v: View) => activePrompt(v.s)?.kind === 'chooseSpellbook';
const select = (v: View, a: AreaId, then: Spot[]): Spot[] => (v.sel === a ? then : [{ sel: `[data-army="${a}"]` }, { area: a }]);
const pickWords = (a: AreaId) => `Select <b>${AREAS[a].name}</b> on the map or in your armies list.`;
const oceanFree = (v: View, a: AreaId) => AREAS[a].ocean && !gate(v.s, a);
const only = (types: Command['type'][], why: string) => (_: View, cmd: Command): true | string => (types.includes(cmd.type) ? true : why);


const CLEAR = '#sealBtn.lit', ALLPARTS: Part[] = ['boards', 'turn', 'books', 'doom', 'ritual'];
const choose = (v: View, a: AreaId, words: string) => (v.sel === a ? words : pickWords(a));
const DICE = '<span class="tDice"><i class="k">6</i> Kill <i class="p">4</i><i class="p">5</i> Pain <i>1</i><i>2</i><i>3</i> nothing</span>';

const GATE: Step[] = [
  {
    say: 'Before a single rule: who you are, how you win, and why you will enjoy it.', next: 'Show me the table', clear: true,
    intro: { who: 'You are <b>Great Cthulhu</b>, a god who has overslept. The little people in robes are your cult. We think you are wonderful.',
      win: 'End the world before the others do. Have the most <b>Doom</b> when it happens, and all six of your <b>Spellbooks</b>. That is the whole goal.',
      fun: 'You start with six nervous Cultists. A few turns from now you are the biggest thing on the map, and you eat people.' },
  },
  {
    say: 'Here it is. Go on, <b>touch things</b>. Click an Area, turn the map with the right mouse button, hold the mouse over anything odd. You cannot break it.', next: 'I am ready',
    ask: [['What are these shapes?', 'Areas. The coloured ones are land, the dark ones are oceans. You go from one to the next.'], ['Who are the others?', 'That is <b>Crawling Chaos</b>, in Asia. Another god with the same plan. We do not like them.']],
  },
  {
    say: 'You have 8 <b>Power</b>, and everything you do costs some. So first, get more of it. All six of us are crammed in here. Send one next door.', show: true,
    goal: `Move one Cultist to the ${AREAS[NEXT].name}`,
    todo: (v) => (v.moves.length ? 'Confirm the march.' : v.picked.size ? `Click the <b>${AREAS[NEXT].name}</b> on the map.` : v.sel === HOME ? 'Click a Cultist who is not on the Gate.' : pickWords(HOME)),
    spot: (v) => (v.moves.length ? [{ sel: '#z-orders .march .med.gold' }] : v.picked.size ? [{ area: NEXT }] : select(v, HOME, [{ sel: '#z-folio .port[data-unit^="GC-Acolyte"]:not(.gk)' }])),
    allow: (v, cmd) => (cmd.type !== 'move' ? 'First, move a Cultist.' : cmd.moves.length !== 1 ? 'Just one of us, master. You will need the Power.' : keeper(v.s, cmd.moves[0].unit) ? 'That one is holding your Gate. Send another.' : cmd.moves[0].to !== NEXT ? `To the ${AREAS[NEXT].name} this time.` : true),
    pick: (v, id) => (keeper(v.s, id) ? 'That one holds your Gate. If he leaves, it stops paying you. Send another.' : true),
    done: (v) => at(v.s, NEXT, 'GC').length > 0,
    ask: [['What is Power?', 'Your money for this turn. You take one Action, the enemy takes one, back and forth, until nobody has any left.'], ['Can I move more than one?', 'Yes. Each Unit costs 1 Power and goes one Area. One move can send several, even to different places.']],
  },
  {
    say: 'Now a <b>Gate</b>. It costs 3, but it pays you 2 Power <b>and</b> 1 Doom every single turn. Gates make you rich, and Gates win you the game.', show: true, see: ['boards'],
    goal: 'Build a Gate where he stands',
    todo: (v) => choose(v, NEXT, 'Choose <b>Build Gate</b>.'), spot: (v) => select(v, NEXT, [{ sel: '#z-orders [data-cmd="buildGate"]' }]),
    allow: (_, cmd) => (cmd.type === 'buildGate' && cmd.area === NEXT ? true : `Build the Gate in the ${AREAS[NEXT].name}.`),
    done: (v) => !!gate(v.s, NEXT),
    ask: [['What if I leave it empty?', 'Then it pays 1 Power to <b>everybody</b>, and whoever steps onto it owns it. Keep somebody on it.'], ['How many can I have?', 'As many as you have Cultists to hold them, with one Gate in each Area.']],
  },
  {
    say: 'Say I am the enemy, and I walk in and grab one of your Cultists. You could not stop me! None of us has claws. Call up something that does.',
    goal: 'Summon a Starspawn at your first Gate',
    todo: (v) => choose(v, HOME, 'Choose <b>Summon Starspawn</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="summon:Starspawn"]' }]),
    allow: (_, cmd) => (cmd.type === 'summon' && cmd.unit === 'Starspawn' && cmd.area === HOME ? true : `A Starspawn, in the ${AREAS[HOME].name}.`),
    done: (v) => at(v.s, HOME, 'GC').some((u) => u.type === 'Starspawn'),
    ask: [['Where do Monsters appear?', 'At any Gate you control, one for each Action.'], ['Which one is best?', 'The dear ones hit harder. A Starspawn costs 3 and has 3 Combat. Deep Ones cost 1 and are good enough to stand guard.']],
  },
  {
    say: 'I <b>told</b> you they would try it! He is alone, right beside your Starspawn. <b>Capture</b> him. He is yours until next turn, and then he is worth 1 Power.',
    goal: 'Capture the intruder',
    when: (v) => fresh(v) && at(v.s, HOME, 'CC').length > 0,
    todo: (v) => choose(v, HOME, 'Choose <b>Capture</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="capture"]' }]),
    allow: only(['capture'], 'Take him while you can.'),
    done: (v) => Object.values(v.s.units).some((u) => u.loc === 'captured'),
    ask: [['Do I roll dice?', 'No. It costs 1 Power and it always works.'], ['When can I not do this?', 'When one of their Monsters stands with him. Only a Great Old One reaches past a Monster.']],
  },
  {
    say: 'Nobody has Power left, so a new turn starts and you get paid. 6 for your Cultists, 4 for two Gates, 1 for the prisoner. <b>11!</b> You started with 8.', next: 'I could get used to this', clear: true, see: ['turn'],
    when: (v) => v.s.turn === 2 && asks(v, 'ritual'), spot: () => [{ sel: '#z-folio .powerReadout' }],
    ask: [['What happens in a turn?', 'Everyone is paid. Whoever has the most Power goes first. Gates score Doom. Then you take Actions, one each, until the Power runs out.'], ['What if I fall behind?', 'You always get at least half of what the richest player gets. Nobody is ever out of the game.']],
  },
];

const AWAKEN: Step[] = [
  {
    say: 'Remember how you win? Doom, and <b>six Spellbooks</b>. Here is your first. Each one is a new power, and you keep it for good. Take whichever sounds fun.', see: ['books'],
    goal: 'Choose any Spellbook',
    when: openPrompt, todo: () => 'Click one, then take it. None of them is wrong here.', spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Choose a Spellbook first.'), done: (v) => books(v) >= 1,
    ask: [['Which one is best?', 'Honestly, any of them. <b>Dreams</b> steals Cultists, <b>Absorb</b> makes Shoggoths terrifying, and <b>Submerge</b> lets you turn up anywhere.'], ['How did I earn it?', 'By reaching your first Doom Phase. Every faction has six Spellbook Requirements, and each one you meet earns a book.']],
  },
  {
    say: 'You have 11 Power, and I know, you want to spread it around. Do not! Spend 10 of it on the best thing in the whole game. <b>You.</b>',
    goal: 'Awaken Great Cthulhu for 10 Power',
    when: fresh, todo: (v) => choose(v, HOME, 'Choose <b>Awaken Great Cthulhu</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="awaken:Cthulhu"]' }]),
    allow: only(['awaken'], 'Not that. The 10 Power is for you to rise.'), done: (v) => !!v.s.f.GC.awakened.Cthulhu,
    ask: [['Is he worth 10?', 'Yes. He fights, he guards everyone beside him, and he makes every Ritual better.'], ['Can he die?', 'One Kill sends him back to sleep. But waking Cthulhu again costs only 4.']],
  },
  {
    say: 'Oh, that is good. That is <b>very</b> good. And waking up was one of your six requirements, so have another book.', goal: 'Choose your second Spellbook',
    when: openPrompt, todo: () => 'Click one, then take it.', spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Choose a Spellbook first.'), done: (v) => books(v) >= 2,
  },
  {
    say: 'This is your list. Two done, four to go. <b>Whenever you feel lost, do the next thing on it.</b> Honestly, that is most of the strategy.', next: 'I can do that', tasks: true,
    when: (v) => books(v) >= 2 && !openPrompt(v), spot: () => [{ sel: '#z-reqs .reqBody' }],
    ask: [['Do the others have lists?', 'Yes, and they are all different. Click a rival\'s board on the right to read theirs. It tells you what they are about to try.']],
  },
];

const BATTLE: Step[] = [
  {
    say: 'Look at that. They walked into <b>your</b> house. You have 1 Power left, and a <b>Battle</b> costs exactly 1. Shall we?', goal: 'Attack Crawling Chaos',
    when: fresh, todo: (v) => choose(v, HOME, 'Choose <b>Battle Crawling Chaos</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="battle"]' }]),
    allow: only(['battle'], 'Fight them, master. They came to you.'), done: (v) => !!v.s.battle,
    ask: [['Does walking in start a fight?', 'No. Everyone can stand in one Area quite peacefully, until somebody spends an Action on a Battle.'], ['How many dice do I get?', 'Add up the <b>Combat</b> of everyone you have there. Cthulhu alone brings 6.']],
  },
  {
    say: `Nine dice for you, one for them. Poor things. And before anybody rolls, you <b>eat</b> one of them. Then: ${DICE}`, show: true, goal: 'Use Devour, then roll',
    when: (v) => !!v.s.battle, todo: () => (onScreen('.warRoll') ? 'Throw your dice.' : 'Press <b>Devour</b> under your side. The dice come next.'), spot: () => [{ sel: '#z-overlay .war .ability' }],
    allow: (v, cmd) => (cmd.type === 'devour' || (cmd.type === 'preDone' && !!v.s.battle?.preUsed.GC?.includes('devour')) ? true : 'Feed first. It costs nothing.'),
    done: (v) => !v.s.battle || v.s.battle.step === 'assign' || asks(v, 'assign') || asks(v, 'retreat'),
    ask: [['What do Kill and Pain do?', 'A Kill removes a Unit. A Pain makes one run to an Area next door.'], ['Who rolls first?', 'Nobody. Both sides roll, and both suffer at the same time.']],
  },
  {
    say: 'Ow. One Pain, and <b>you</b> choose who takes it. If it is the one on your Gate, he runs and the Gate stands empty. So pick somebody else.', goal: 'Give the Pain to a spare Cultist',
    when: (v) => asks(v, 'assign') || asks(v, 'retreat') || !v.s.battle, todo: () => (onScreen(CLEAR) ? 'Press <b>Confirm losses</b>.' : 'Click a Cultist without the Gate mark.'), spot: () => [{ sel: onScreen(CLEAR) ? CLEAR : '.war .ws.mine .wus' }],
    allow: (v, cmd) => (cmd.type !== 'assign' ? 'Settle the losses first.' : Object.keys(cmd.results).some((id) => keeper(v.s, id)) ? 'That one holds your Gate. Let someone else run.' : Object.keys(cmd.results).some((id) => UNIT_DEFS[v.s.units[id].type].kind !== 'cultist') ? 'Keep your fighters here. Let a Cultist run.' : true),
    done: (v) => !asks(v, 'assign'),
    ask: [['Who should take a Kill?', 'Your cheapest Unit. That is what we are for, great one.']],
  },
  {
    say: 'Off he goes, to any Area next door that has none of <b>their</b> Units in it. Those are the ones glowing on the map.', goal: 'Choose where he runs',
    when: (v) => asks(v, 'retreat') || !v.s.battle, todo: () => (onScreen(CLEAR) ? 'Press <b>Confirm retreat</b>.' : 'Click a glowing Area.'), spot: () => [{ sel: onScreen(CLEAR) ? CLEAR : '.war .dests' }],
    allow: only(['retreat'], 'Choose where he runs first.'), done: (v) => !v.s.battle,
    ask: [['What if there is nowhere to go?', 'Then one of the runners dies, and the rest may stay.']],
  },
  {
    say: 'Three of theirs gone in one fight! That meets <b>two</b> requirements at once. Two books, please.', goal: 'Choose two Spellbooks',
    when: openPrompt, todo: (v) => (books(v) >= 3 ? 'One more.' : 'Click one, then take it.'), spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Choose a Spellbook first.'), done: (v) => books(v) >= 4,
  },
];

const RITUAL: Step[] = [
  {
    say: 'Now, winning. Every Gate gives you 1 <b>Doom</b> each turn. When somebody reaches <b>30</b> the world ends, and the most Doom wins. But 1 at a time is slow.', next: 'Is there a faster way?', clear: true, see: ['doom'],
    when: (v) => asks(v, 'ritual'), spot: () => [{ sel: '#z-altar .altarArt' }],
    ask: [['So the first to 30 wins?', 'Not quite. 30 <b>ends</b> the game. Then the most Doom wins, as long as you have all six Spellbooks.'], ['What if nobody has six books?', 'Then everybody loses. It does happen, and it is very funny.']],
  },
  {
    say: 'There is: a <b>Ritual</b>. Pay, and every Gate scores again. With Cthulhu awake you also draw an <b>Elder Sign</b>, 1 to 3 Doom that only you can see.', show: true, see: ['ritual'],
    goal: 'Perform the Ritual for 5 Power',
    when: (v) => asks(v, 'ritual'), todo: () => 'Press <b>Hold to perform the Ritual</b> and keep it pressed.', spot: () => [{ sel: '#z-overlay .wax.red' }],
    allow: (_, cmd) => (cmd.type === 'ritual' && cmd.perform ? true : 'This one is worth it. Hold the button down.'), done: (v) => v.s.ritual.pos > 0,
    ask: [['When should I do one?', 'Early! Every Ritual, by anyone, makes the next one dearer. Right now it costs only 5.'], ['How often can I?', 'Once each turn, in the Doom Phase, if you can pay.'], ['What is the skull on the track?', 'The end. Once the marker gets there, the game ends after that Doom Phase.']],
  },
  {
    say: 'Your turn to think. One requirement on your list is nearly done, and you know everything you need. I am right here if you want me.', tasks: true,
    goal: 'Hold three ocean Gates. You have 5 Power',
    when: fresh,
    todo: (v) => (Object.values(v.s.units).some((u) => u.faction === 'GC' && UNIT_DEFS[u.type].kind === 'cultist' && isArea(u.loc) && oceanFree(v, u.loc)) ? 'Select the ocean your Cultist reached and <b>Build a Gate</b>.' : v.moves.length ? 'Confirm the march.' : v.picked.size ? 'Click an ocean with no Gate, such as the <b>North Pacific</b>.' : v.sel === HOME ? 'Click a spare Cultist.' : `${pickWords(HOME)} Then send a spare Cultist to an empty ocean.`),
    spot: (v) => (v.moves.length ? [{ sel: '#z-orders .march .med.gold' }] : v.sel === HOME || v.picked.size ? [] : v.s.f.GC.power === 5 ? select(v, HOME, []) : []),
    pick: (v, id) => (keeper(v.s, id) ? 'That one is holding a Gate. Pick one who is free.' : UNIT_DEFS[v.s.units[id].type].kind === 'goo' ? 'You guard your lair, great one. Let one of us go.' : true),
    allow: (v, cmd) => {
      if (cmd.type === 'buildGate') return oceanFree(v, cmd.area) || 'That one must be in an ocean.';
      if (cmd.type !== 'move') return 'Keep your Power, master. A Gate costs 3.';
      if (v.s.f.GC.power - cmd.moves.length < 3) return `Keep 3 Power for the Gate. You can send ${v.s.f.GC.power - 3 > 1 ? 'two of us at most' : v.s.f.GC.power > 3 ? 'only one of us' : 'nobody now. Build'}.`;
      if (cmd.moves.some((m) => keeper(v.s, m.unit))) return 'One of those is holding a Gate. Leave him there.';
      return cmd.moves.some((m) => UNIT_DEFS[v.s.units[m.unit].type].kind === 'cultist' && oceanFree(v, m.to)) || 'Send a Cultist to an ocean without a Gate.';
    },
    done: (v) => openPrompt(v) || books(v) >= 5,
    ask: [['What does it take?', 'You hold two ocean Gates. A third needs a Cultist in an empty ocean, and 3 Power.']],
  },
  {
    say: 'You did that <b>all by yourself</b>. Three oceans, five books! The last one comes on its own in your next Doom Phase.', goal: 'Choose your fifth Spellbook',
    when: openPrompt, todo: () => 'Click one, then take it.', spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Choose a Spellbook first.'), done: (v) => books(v) >= 5,
  },
];

const FRONT: AreaId = 'SouthAtlantic';
const END: Step[] = [
  {
    say: 'The last night. They have 26 Doom and all six books. You have 22. <b>If nothing changes, you lose.</b> Good thing you know what you are doing.', next: 'Watch me', spot: () => [{ sel: '#z-altar .altarArt' }],
  },
  {
    say: 'See the one on their Gate in the South Atlantic? He thinks his Monster will save him. But <b>you</b> are standing there, and Monsters do not stop gods.', goal: 'Capture the Cultist on their Gate',
    todo: (v) => choose(v, FRONT, 'Choose <b>Capture</b>.'), spot: (v) => select(v, FRONT, [{ sel: '#z-orders [data-cmd="capture"]' }]),
    allow: (_, cmd) => (cmd.type === 'capture' && cmd.area === FRONT) || `Take the one in the ${AREAS[FRONT].name}.`, done: (v) => Object.values(v.s.units).some((u) => u.loc === 'captured'),
    ask: [['What would stop me?', 'One of their Great Old Ones in the same Area. Nothing less.']],
  },
  {
    say: 'And now nobody is on that Gate. An empty Gate belongs to whoever steps onto it. It is <b>free</b>, and it does not even use your Action.', goal: 'Take the Gate', show: true,
    when: fresh, todo: (v) => choose(v, FRONT, 'Choose <b>Control Gate</b>.'), spot: (v) => select(v, FRONT, [{ sel: '#z-orders [data-cmd^="controlGate"]' }]),
    allow: only(['controlGate'], 'Take the Gate first. It costs nothing.'), done: (v) => gate(v.s, FRONT)?.controller?.startsWith('GC') ?? false,
    ask: [['Can I swap who holds a Gate?', 'Yes. Stepping off is free too, so another Cultist can take over.']],
  },
  {
    say: 'Four Gates to their two! And 1 Power left, so spend it. What you keep is thrown away. One more of us is one more Power next turn.', goal: 'Recruit a Cultist',
    when: fresh, todo: (v) => (v.sel ? 'Choose <b>Recruit Cultist</b>.' : pickWords(HOME)), spot: (v) => (v.sel ? [{ sel: '#z-orders [data-cmd^="recruit"]' }] : select(v, HOME, [])),
    allow: only(['recruit'], 'Call one more of us. It is your last Power.'), done: (v) => v.s.f.GC.power === 0 || v.s.turn > 7,
    ask: [['Where can I Recruit?', 'In any Area where you have a Unit. You need no Gate for it. You can have six Cultists.']],
  },
  {
    say: 'Doom Phase. Your Gates take you to 26. A Ritual scores all four of them again, and 26 plus 4 is... go on. <b>Press it.</b>', goal: 'Perform the last Ritual', show: true,
    when: (v) => asks(v, 'ritual'), todo: () => 'Press <b>Hold to perform the Ritual</b> and keep it pressed.', spot: () => [{ sel: '#z-overlay .wax.red' }],
    allow: (_, cmd) => (cmd.type === 'ritual' && cmd.perform) || 'Hold the button down. This is how we win.', done: (v) => v.s.f.GC.doom >= 30,
    ask: [['When do Elder Signs count?', 'At the end, when everyone turns theirs over. You may also reveal yours at any time, and if that takes you to 30, the game ends on the spot.']],
  },
  {
    say: 'Your <b>sixth book</b>, right on time. Without it, all that Doom would count for nothing. Take it, great one. Take everything.', goal: 'Take it, and take the Earth',
    when: (v) => openPrompt(v) || v.s.phase === 'over', todo: () => 'Click it, then take it.', spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Take the Spellbook.'), done: (v) => v.s.phase === 'over',
  },
];

const FREE: Step[] = [
  {
    say: 'One turn that <b>does not count</b>. No goals, and nobody tells you off. Try anything, take it back with Undo, and ask me whatever you like.', next: 'Let me try',
  },
  {
    say: 'Your move. If nothing comes to mind, a second Gate is never wrong. I will tell you what <b>they</b> are thinking too.', goal: 'Play this turn your way', free: true, tasks: true,
    ask: [['What is a good start?', 'Send a Cultist next door and build a Gate there. Then a Monster, so that nobody walks off with your people.'], ['When does the turn end?', 'When nobody has Power left. Then everyone is paid again.'], ['How do I win again?', 'Somebody reaches 30 Doom, and the most Doom wins. But only with all six Spellbooks.']],
    done: (v) => v.s.turn >= 2,
  },
  {
    say: 'And that is a turn. Everyone gets paid, and round it goes until the world ends. <b>You know this game now.</b> Go and beat somebody.', next: 'I am ready', clear: true, when: (v) => v.s.turn >= 2,
  },
];
const NICE: Partial<Record<Command['type'], string>> = {
  move: 'Spreading out. Good! Nobody gets rich by standing still.', buildGate: 'Another Gate! It pays you every turn from now on.', summon: 'Something with teeth. Your Cultists will sleep better.', recruit: 'One more pair of hands, and one more Power next turn.',
  battle: 'Straight to violence. I like it.', capture: 'Got one! He is worth 1 Power to you next turn.', abandonGate: 'Careful. An empty Gate pays everyone, and anyone may take it.', controlGate: 'Yours again, and it cost nothing.',
};
/** The rival plays its test round with open cards. */
const THEIRS: Partial<Record<Command['type'], string>> = {
  move: 'They are spreading out too. They want room for another Gate.', buildGate: 'They built a Gate. That is 2 more Power for them next turn.', summon: 'They call a Monster, to guard their people and to grab yours.', recruit: 'They Recruit. One more Cultist, one more Power next turn.',
  capture: 'They took one of yours! He was alone beside something with claws. Keep a Monster near your people.', battle: 'They want a fight. Count the Combat on both sides before you worry.', pass: 'They are done for this turn. You may go on for as long as you have Power.',
};

/** What Crawling Chaos has just done, in passing. stop: it matters, so the game waits. */
const WHY: Record<string, { say: string; stop?: boolean; area?: AreaId }> = {
  '1:8': { say: 'Crawling Chaos sends a Cultist to Arabia. It wants a second Gate, exactly like you.', area: 'Arabia' },
  '1:7': { say: 'And there it is, their second Gate. They are not stupid.', area: 'Arabia' },
  '1:4': { say: 'Oh, <b>hello</b>. They sent someone into your waters to steal your Gate. All alone. Did you see that?', stop: true, area: HOME },
  '1:3': { say: 'They lost a worker, so now they want claws of their own.', area: 'SouthAsia' },
  '1:1': { say: 'And that is their last Power. Quite right. What you do not spend, you lose.', area: 'SouthAsia' },
  '3:7': { say: 'They Recruit. After what you did to them, they have hardly anyone left.', area: 'SouthAsia' },
};
/** A short extra lesson for players who know the game: the optional High Priest. */
const priest = (v: View) => Object.values(v.s.units).find((u) => u.id.startsWith('GC-HighPriest'))!;
const guarded = (v: View) => at(v.s, NEXT, 'GC').some((u) => UNIT_DEFS[u.type].kind === 'monster');
const PRIESTS: Step[] = [
  {
    say: 'A <b>High Priest</b> does everything a Cultist does, but costs 3 instead of 1. So why bother? Because he has a secret. Call him first.', goal: 'Recruit the High Priest', show: true,
    todo: (v) => choose(v, HOME, 'Choose <b>Recruit High Priest</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="recruit:HighPriest"]' }]),
    allow: (_, cmd) => (cmd.type === 'recruit' && cmd.unit === 'HighPriest' && cmd.area === HOME ? true : `Recruit the High Priest in the ${AREAS[HOME].name}.`),
    done: (v) => isArea(priest(v).loc),
    ask: [['Is he in every game?', 'No, he is an optional rule. Each faction has one. He earns 1 Power a turn, holds Gates, has no Combat and can be Captured.']],
  },
  {
    say: 'Put him to work, and send one of us along. You are about to see why he needs company.', goal: `Move him and one Cultist to the ${AREAS[NEXT].name}`,
    todo: (v) => (v.moves.length > 1 ? 'Confirm the march.' : v.moves.length ? 'Add the second one too.' : v.picked.size > 1 ? `Now click the <b>${AREAS[NEXT].name}</b> on the map.` : v.picked.size ? 'Pick one more: the priest and one Cultist go together.' : v.sel === HOME ? 'Click the High Priest and one free Cultist.' : pickWords(HOME)),
    spot: (v) => (v.moves.length > 1 ? [{ sel: '#z-orders .march .med.gold' }] : v.picked.size > 1 ? [{ area: NEXT }] : select(v, HOME, [{ sel: v.picked.has(priest(v).id) || v.moves.some((m) => m.unit === priest(v).id) ? '#z-folio .port[data-unit^="GC-Acolyte"]:not(.gk):not(.planned)' : '#z-folio .port[data-unit^="GC-HighPriest"]' }])),
    pick: (v, id) => (keeper(v.s, id) ? 'That Cultist holds your Gate. Pick another one.' : true),
    allow: (v, cmd) => (cmd.type !== 'move' ? 'First, march the two of them.' : cmd.moves.length !== 2 || !cmd.moves.some((m) => m.unit === priest(v).id) ? 'Send exactly two: the High Priest and one Cultist.' : cmd.moves.some((m) => keeper(v.s, m.unit)) ? 'Leave the Cultist who holds your Gate.' : cmd.moves.some((m) => m.to !== NEXT) ? `Send both to the ${AREAS[NEXT].name}.` : true),
    done: (v) => priest(v).loc === NEXT,
  },
  {
    say: 'A Gate costs 3, and 3 is all you have. Careful: with <b>no Power</b> you sit and watch while the others keep going. Do it anyway. Trust me.', goal: 'Build a Gate there',
    todo: (v) => (v.sel === NEXT ? 'Choose <b>Build Gate</b>.' : pickWords(NEXT)),
    spot: (v) => select(v, NEXT, [{ sel: '#z-orders [data-cmd="buildGate"]' }]),
    allow: (_, cmd) => (cmd.type === 'buildGate' && cmd.area === NEXT ? true : `Build the Gate in the ${AREAS[NEXT].name}.`),
    done: (v) => !!gate(v.s, NEXT),
  },
  {
    say: 'A Nightgaunt, on your new Gate! They think you are finished. Now for his secret: <b>sacrifice him for 2 Power</b>, even in the middle of their turn.', goal: 'Swear the Unspeakable Oath', hold: true, show: true,
    when: (v) => at(v.s, NEXT, 'CC').length > 0,
    todo: () => 'Press the red <b>Sacrifice High Priest</b> button, then Confirm.',
    spot: () => [{ sel: '.oathBtn' }],
    allow: only(['oath'], 'Sacrifice him first: the red button.'),
    done: (v) => priest(v).loc === 'pool' && at(v.s, NEXT, 'GC').length > 0,
    ask: [['When else can I do this?', 'After <b>any</b> player\'s Action, while Power is gathered, and in the Doom Phase. He goes back to your Pool, not to them.']],
  },
  {
    say: 'And you are back in the game! The Cultist you sent along still holds the Gate. Get him a guard before they come back.', goal: 'Summon a Shoggoth there',
    todo: (v) => (v.sel === NEXT ? 'Choose <b>Summon Shoggoth</b>.' : pickWords(NEXT)),
    spot: (v) => select(v, NEXT, [{ sel: '#z-orders [data-cmd="summon:Shoggoth"]' }]),
    allow: (_, cmd) => (cmd.type === 'summon' && cmd.area === NEXT && cmd.unit === 'Shoggoth' ? true : `Summon a Shoggoth in the ${AREAS[NEXT].name}.`),
    done: guarded,
  },
];

export const LESSONS: Lesson[] = [
  { id: 'gate', title: 'The First Gate', line: 'Move, build and take a prisoner.', art: 'GC-Acolyte', minutes: 3, see: [], steps: GATE,
    learned: ['Everything costs <b>Power</b>, and you take one Action at a time.', '<b>Gates</b> and Cultists pay you every turn.', '<b>Monsters</b> guard your Cultists and Capture theirs.'] },
  { id: 'awaken', title: 'The Sleeper Wakes', line: 'Earn Spellbooks and call your god.', art: 'Cthulhu', minutes: 2, see: ['boards', 'turn'], steps: AWAKEN,
    learned: ['Six requirements earn six <b>Spellbooks</b>. You cannot win without them all.', 'Your <b>Great Old One</b> is worth saving up for.', 'When in doubt, look at your Spellbook Requirements.'] },
  { id: 'battle', title: 'Blood in the Water', line: 'Fight a Battle from first die to last.', art: 'Starspawn', minutes: 2, see: ['boards', 'turn', 'books'], steps: BATTLE,
    learned: ['A Battle costs 1 Power and one die is rolled for each point of <b>Combat</b>.', '<b>6</b> Kills. <b>4 and 5</b> cause Pain. The owner chooses who suffers.', 'Pained Units run to a neighbouring Area.'] },
  { id: 'ritual', title: 'Annihilation', line: 'Score Doom, then manage on your own.', art: 'Shoggoth', minutes: 3, see: ['boards', 'turn', 'books'], steps: RITUAL,
    learned: ['<b>Doom</b> is the score, and each Gate gives 1 every turn.', 'A <b>Ritual</b> scores your Gates again, plus an Elder Sign for each Great Old One.', 'Rituals are cheapest early.'] },
  { id: 'end', title: 'The Last Night', line: 'You are behind. Win anyway.', art: 'Nyarlathotep', minutes: 3, see: ALLPARTS, steps: END,
    learned: ['The game ends when somebody has <b>30 Doom</b>. The most Doom wins, with all six Spellbooks.', 'An empty Gate belongs to whoever steps onto it.', '<b>Elder Signs</b> stay secret until the end.'] },
  { id: 'free', title: 'The Test Round', line: 'One turn that does not count. Try anything.', art: 'DeepOne', minutes: 3, see: ALLPARTS, steps: FREE,
    learned: ['You can always <b>Undo</b> an Action before your turn ends.', 'Click a rival\'s board to read <b>their</b> requirements.', 'Right-click and drag turns the map. <b>F1</b> opens the Rulebook.'] },
];
export const PRIEST_LESSON: Lesson = { id: 'priests', title: 'The High Priest', line: 'An optional rule, for players who know the game.', art: 'GC-HighPriest', minutes: 2, see: ALLPARTS, steps: PRIESTS,
  learned: ['Swear the Oath when he is <b>about to be taken</b>. Otherwise you get nothing for him.', 'Swear it when <b>everyone else is out of Power</b>: nobody can answer.', 'Or when you are 1 or 2 short of a Great Old One or a Ritual.'] };
const lessonOf = (id: Course) => LESSONS.find((l) => l.id === id) ?? PRIEST_LESSON;

/** What a sensible Great Cthulhu does in the first three turns. It plays up to the point where a lesson begins. */
function pilot(s: GameState): Command {
  const p = activePrompt(s)!, spare = () => at(s, HOME, 'GC').filter((u) => u.type === 'Acolyte' && !keeper(s, u.id)).at(-1)!.id;
  if (p.kind === 'chooseSpellbook') return { type: 'chooseSpellbook', spellbook: (['Dreams', 'Absorb', 'Regenerate', 'YhaNthlei', 'Submerge'] as SpellbookId[]).find((b) => !s.f.GC.spellbooks.includes(b))! };
  if (p.kind === 'ritual') return { type: 'ritual', perform: false };
  if (p.kind === 'assign') return { type: 'assign', results: { [spare()]: ['pain'] } };
  if (p.kind === 'retreat') return { type: 'retreat', dest: { [spare()]: 'SouthAmerica' } } as Command;
  if (p.kind !== 'action') return s.battle!.preUsed.GC?.includes('devour') ? { type: 'preDone' } : { type: 'devour' };
  if (s.turnState.mainDone) return { type: 'endTurn' };
  const power = s.f.GC.power;
  if (s.turn === 1) return power === 8 ? { type: 'move', moves: [{ unit: spare(), to: NEXT }] } : power === 7 ? { type: 'buildGate', area: NEXT } : power === 4 ? { type: 'summon', unit: 'Starspawn', area: HOME } : { type: 'capture', enemy: 'CC', area: HOME };
  return power > 1 ? { type: 'awaken', unit: 'Cthulhu', area: HOME } : { type: 'battle', enemy: 'CC', area: HOME };
}
/** The board of the last lesson: turn seven, behind on Doom, one Gate away from turning it around. */
function lastNight(): GameState {
  const s = createGame(['GC', 'CC'], 77, { manual: true }), put = (id: string, loc: AreaId) => { s.units[id].loc = loc; };
  s.turn = 7; s.ritual.pos = 2;
  Object.assign(s.f.GC, { power: 2, doom: 22, spellbooks: ['Dreams', 'Absorb', 'Regenerate', 'YhaNthlei', 'Devolve'], reqsMet: ['GC_FirstDoom', 'GC_Awaken', 'GC_Kill1', 'GC_Kill2', 'GC_OceanGates'], awakened: { Cthulhu: true }, elderSigns: [s.elderPool.pop()!] });
  Object.assign(s.f.CC, { power: 0, doom: 26, spellbooks: [...FACTIONS.CC.spellbooks], reqsMet: FACTIONS.CC.reqs.map((r) => r.id), awakened: { Nyarlathotep: true } });
  const cult = (f: string, n: number) => `${f}-Acolyte-${n}`;
  put(cult('GC', 2), NEXT); put(cult('GC', 3), 'NorthPacific'); put(cult('GC', 4), FRONT); s.units[cult('GC', 6)].loc = 'pool';
  put('GC-Cthulhu-1', FRONT); put('GC-Starspawn-1', HOME); put('GC-Shoggoth-1', NEXT); put('GC-DeepOne-1', 'NorthPacific');
  put(cult('CC', 2), 'Arabia'); put(cult('CC', 3), FRONT); s.units[cult('CC', 5)].loc = 'pool'; s.units[cult('CC', 6)].loc = 'pool';
  put('CC-Nightgaunt-1', FRONT); put('CC-FlyingPolyp-1', 'Arabia'); put('CC-Nyarlathotep-1', 'SouthAsia');
  s.gates = [[HOME, cult('GC', 1)], [NEXT, cult('GC', 2)], ['NorthPacific', cult('GC', 3)], ['SouthAsia', cult('CC', 1)], ['Arabia', cult('CC', 2)], [FRONT, cult('CC', 3)]].map(([area, controller]) => ({ area, controller })) as GameState['gates'];
  return s;
}

const STUCK = 14000; // this long without getting anywhere, and the player is shown how
export class Tutorial {
  /** A word about what you have just done, in the test round. */
  private nice = ''; private i = 0; private live = false; private since = 0; private asked = false; private ended = 0;
  hint = ''; readonly lesson: Lesson;
  /** The remark about the opponent's last move. */
  why: { say: string; stop?: boolean; area?: AreaId } | null = null;
  constructor(readonly course: Course = 'gate') { this.lesson = lessonOf(course); }
  static start(course: Course = 'gate'): GameState {
    if (course === 'end') return lastNight(); if (course === 'free') return createGame(['GC', 'CC'], 5, { manual: true });
    if (course === 'priests') return createGame(['GC', 'CC'], 77, { highPriests: true, manual: true });
    let s = createGame(['GC', 'CC'], 77, { manual: true });
    s.diceQueue = [6, 6, 5, 4, 3, 2, 1, 2, 3, /* enemy */ 4]; // the only roll in the lessons
    const there = (): boolean => { const p = activePrompt(s)!; return course === 'gate' || (p.faction === 'GC' && (course === 'awaken' ? p.kind === 'chooseSpellbook' : course === 'battle' ? p.kind === 'action' && s.f.GC.power === 1 && s.turn === 2 && !s.turnState.mainDone : p.kind === 'ritual' && s.turn === 3)); };
    for (let n = 0; !there(); n++) {
      const f = activePrompt(s)!.faction!, r = apply(s, f, f === 'GC' ? pilot(s) : Tutorial.rival(s));
      if (!r.ok || n > 120) throw new Error(`lesson ${course}: ${r.ok ? 'no end' : r.error}`);
      s = r.state;
    }
    return s;
  }
  private get step(): Step | undefined { return this.lesson.steps[this.i]; }
  get index() { return this.i; }
  get total() { return this.lesson.steps.length; }
  get over() { return this.i >= this.lesson.steps.length; }
  /** True while the player is reading: the opponent waits. */
  get reading() { return this.over || !!this.why?.stop || (this.live && (!!this.step?.next || !!this.step?.hold)); }
  /** Decisions stay out of sight while this is read. */
  get clear() { return this.over || (this.live && !!this.step?.clear); }
  tasks(v: View) { return this.live && !!this.step?.tasks && !v.sel && !v.picked.size && !v.moves.length; } // it would cover the oceans while choosing one
  /** How long the opponent should wait before its next move, so that a remark can be read. */
  get pace() { return this.why ? 3000 : 900; }
  /** What has been explained so far. */
  see(): Part[] { return [...this.lesson.see, ...this.lesson.steps.slice(0, this.i + (this.live ? 1 : 0)).flatMap((x) => x.see ?? [])]; }
  /** Remember why the opponent did this, just before it is carried out. */
  note(s: GameState, cmd: Command) { if (cmd.type === 'endTurn' || cmd.type === 'pass' || this.course === 'priests' || this.course === 'end') return; if (this.course === 'free') { this.why = THEIRS[cmd.type] ? { say: THEIRS[cmd.type]! } : null; return; } this.why = activePrompt(s)?.kind === 'action' ? WHY[`${s.turn}:${s.f.CC.power}`] ?? null : null; }
  /** What the panel shows. */
  card(v: View): { say: string; ask?: Step['ask']; intro?: Step['intro']; next?: string; goal?: string; todo?: string; free?: boolean } | null {
    if (this.over) return null;
    if (this.why) return { say: this.why.say, next: this.why.stop ? 'Go on' : undefined };
    const st = this.step!, turn = ending(v) && !(this.live && st.next);
    if (turn) return { say: this.nice || (this.ended ? '' : 'That was your one Action. Now they get one. Have a look round first if you like.'), goal: 'End your turn', todo: this.helping(v) ? 'Press the great seal, bottom right.' : '' };
    if (!this.live) return { say: '' };
    const act = !!st.goal && (st.hold || mine(v));
    return { say: st.say, ask: st.ask, intro: st.intro, next: st.next, free: st.free, goal: act ? st.goal : undefined, todo: act && this.helping(v) ? st.todo?.(v) : '' };
  }
  /** Show how: at once for something new, otherwise when asked or after a while. */
  helping(v: View) { return this.asked || (ending(v) ? this.ended < 2 : !!this.step?.show) || performance.now() - this.since > STUCK; }
  help() { this.asked = true; }
  /** The test round: every Action is open, and Undo works. */
  get open() { return this.course === 'free'; }

  /** Move past every finished step. Returns true if anything changed. */
  check(v: View): boolean {
    const before = `${this.i}${this.live}`;
    if (this.why && !this.why.stop && mine(v)) this.why = null; // a passing remark never stands in the way of your turn
    while (!this.over) {
      const st = this.step!;
      if (!this.live && !this.why?.stop && (st.when ?? ((x: View) => !ending(x) && (!!st.next || mine(x))))(v)) { this.live = true; this.why = null; this.fresh(); }
      if (this.live && st.done?.(v)) { this.i++; this.live = false; this.fresh(); continue; }
      break;
    }
    return before !== `${this.i}${this.live}`;
  }
  private fresh() { this.since = performance.now(); this.asked = false; this.hint = ''; }
  next() { if (this.why?.stop) { this.why = null; return; } if (this.live && this.step?.next) { this.i++; this.live = false; this.fresh(); } }
  allows(v: View, cmd: Command): true | string {
    if (cmd.type === 'endTurn') { this.nice = ''; this.ended++; this.fresh(); return true; }
    if (this.live && this.step?.free) { this.nice = NICE[cmd.type] ?? this.nice; return true; }
    if (ending(v)) return 'That was your one Action. End your turn.';
    if (!this.live || !this.step || this.step.next) return 'One moment, master.';
    return this.step.allow?.(v, cmd) ?? true;
  }
  picks(v: View, unit: string): true | string { return (this.live && this.step?.pick?.(v, unit)) || true; }
  spots(v: View): Spot[] {
    if (this.over) return [];
    if (this.why) return this.why.area ? [{ area: this.why.area }] : [];
    if (ending(v) && !(this.live && this.step!.next)) return this.helping(v) ? [{ sel: '#sealBtn' }] : [];
    const st = this.step!; return this.live && (st.next || ((st.hold || mine(v)) && this.helping(v))) ? st.spot?.(v) ?? [] : [];
  }

  /** Crawling Chaos follows the script while it can, and falls back to the ordinary bot for routine choices. */
  static rival(s: GameState, course: Course = 'gate'): Command {
    const p = activePrompt(s)!;
    if (p.kind === 'action' && s.turnState.mainDone) return { type: 'endTurn' };
    if (course === 'priests') {
      if (p.kind !== 'action') return botMove(s, 'easy', () => 0);
      const power = s.f.CC.power;
      if (power === 6) return { type: 'move', moves: [{ unit: 'CC-Nightgaunt-1', to: NEXT }] };
      return power > 4 ? { type: 'summon', unit: 'Nightgaunt', area: 'SouthAsia' } : { type: 'pass' };
    }
    if (course === 'free') return botMove(s, 'easy', () => .4);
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
