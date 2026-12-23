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
  more?: string; // the rule in full, for whoever asks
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
export type Course = 'gate' | 'awaken' | 'battle' | 'ritual' | 'end' | 'priests';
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
    say: 'You are awake, great one! But all six of us stand in one place. Send one of us out to sea.', show: true,
    goal: `Move one Cultist to the ${AREAS[NEXT].name}`,
    more: 'A move costs <b>1 Power for each Unit</b> and takes it one Area away. One move can send several Units to different places.',
    todo: (v) => (v.moves.length ? 'Confirm the march.' : v.picked.size ? `Click the <b>${AREAS[NEXT].name}</b> on the map.` : v.sel === HOME ? 'Click a Cultist who is not on the Gate.' : pickWords(HOME)),
    spot: (v) => (v.moves.length ? [{ sel: '#z-orders .march .med.gold' }] : v.picked.size ? [{ area: NEXT }] : select(v, HOME, [{ sel: '#z-folio .port[data-unit^="GC-Acolyte"]:not(.gk)' }])),
    allow: (v, cmd) => (cmd.type !== 'move' ? 'First, move a Cultist.' : cmd.moves.length !== 1 ? 'Just one of us, master. You will need the Power.' : keeper(v.s, cmd.moves[0].unit) ? 'That one is holding your Gate. Send another.' : cmd.moves[0].to !== NEXT ? `To the ${AREAS[NEXT].name} this time.` : true),
    pick: (v, id) => (keeper(v.s, id) ? 'That one holds your Gate. If he leaves, it stops paying you. Send another.' : true),
    done: (v) => at(v.s, NEXT, 'GC').length > 0,
  },
  {
    say: 'That cost 1 of your 8 <b>Power</b>. Now raise a <b>Gate</b> out here: it will pay us 2 more Power every turn.', show: true, see: ['boards'],
    goal: 'Build a Gate where he stands',
    more: 'A Gate costs <b>3 Power</b> and needs a Cultist. Each Area holds only one. With a Cultist on it, it gives you 2 Power and 1 Doom every turn. Left empty, it gives <b>every</b> player 1 Power, and anyone may take it.',
    todo: (v) => choose(v, NEXT, 'Choose <b>Build Gate</b>.'), spot: (v) => select(v, NEXT, [{ sel: '#z-orders [data-cmd="buildGate"]' }]),
    allow: (_, cmd) => (cmd.type === 'buildGate' && cmd.area === NEXT ? true : `Build the Gate in the ${AREAS[NEXT].name}.`),
    done: (v) => !!gate(v.s, NEXT),
  },
  {
    say: 'We cannot fight, master. Call up something that can.',
    goal: 'Summon a Starspawn at your first Gate',
    more: '<b>Monsters</b> are Summoned at a Gate you control, one for each Action. A Starspawn costs 3 Power and is your strongest.',
    todo: (v) => choose(v, HOME, 'Choose <b>Summon Starspawn</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="summon:Starspawn"]' }]),
    allow: (_, cmd) => (cmd.type === 'summon' && cmd.unit === 'Starspawn' && cmd.area === HOME ? true : `A Starspawn, in the ${AREAS[HOME].name}.`),
    done: (v) => at(v.s, HOME, 'GC').some((u) => u.type === 'Starspawn'),
  },
  {
    say: 'One of theirs, alone, right beside your Starspawn! Drag him off. You keep him until next turn, when he is worth 1 Power.',
    goal: 'Capture the intruder',
    more: 'A Capture costs <b>1 Power</b> and needs no dice. A Monster can take a Cultist only if no enemy Monster or Great Old One stands in the same Area. A <b>Great Old One</b> ignores Monsters.',
    when: (v) => fresh(v) && at(v.s, HOME, 'CC').length > 0,
    todo: (v) => choose(v, HOME, 'Choose <b>Capture</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="capture"]' }]),
    allow: only(['capture'], 'Take him while you can.'),
    done: (v) => Object.values(v.s.units).some((u) => u.loc === 'captured'),
  },
  {
    say: 'Everyone ran out of Power, so a new turn began and we were paid: 6 for us, 4 for two Gates, 1 for the prisoner. <b>11!</b>', next: 'Excellent', clear: true, see: ['turn'],
    more: 'Each turn has four phases. <b>Gather Power</b> pays you. The faction with the most Power becomes <b>First Player</b>. The <b>Doom Phase</b> scores your Gates. In the <b>Action Phase</b> you take one Action each, round and round, until nobody has Power. If you are far behind, you still get half of what the richest player has.',
    when: (v) => v.s.turn === 2 && asks(v, 'ritual'), spot: () => [{ sel: '#z-folio .powerReadout' }],
  },
];

const AWAKEN: Step[] = [
  {
    say: 'You reached your first Doom Phase, and that earns a <b>Spellbook</b>: a new power, yours for good.', see: ['books'],
    goal: 'Choose any Spellbook', more: 'Each faction has six tasks and six Spellbooks. Finish any task and take whichever book you like. You never lose it. <b>Nobody can win without all six.</b>',
    when: openPrompt, todo: () => 'Click one, then take it. None of them is wrong here.', spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Choose a Spellbook first.'), done: (v) => books(v) >= 1,
  },
  {
    say: 'You have 11 Power and a Gate in the South Pacific. It is time, master. <b>Rise!</b>',
    goal: 'Awaken Great Cthulhu for 10 Power',
    more: 'Every faction has at least one <b>Great Old One</b>, and each wakes in its own way. He fights, he guards your Cultists, and he makes your Rituals worth more. One Kill still removes him, but Cthulhu costs only 4 the next time.',
    when: fresh, todo: (v) => choose(v, HOME, 'Choose <b>Awaken Great Cthulhu</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="awaken:Cthulhu"]' }]),
    allow: only(['awaken'], 'Not that. The 10 Power is for you to rise.'), done: (v) => !!v.s.f.GC.awakened.Cthulhu,
  },
  {
    say: 'Magnificent! And waking you was another of your six tasks.', goal: 'Choose your second Spellbook',
    when: openPrompt, todo: () => 'Click one, then take it.', spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Choose a Spellbook first.'), done: (v) => books(v) >= 2,
  },
  {
    say: 'These are your tasks. Two are done. <b>When you do not know what to do, do what the list says.</b>', next: 'I will', tasks: true,
    more: 'Every faction has its own list, and you can read a rival\'s too: click their board on the right. What they need next tells you what they are about to do.',
    when: (v) => books(v) >= 2 && !openPrompt(v), spot: () => [{ sel: '#z-reqs .reqBody' }],
  },
];

const BATTLE: Step[] = [
  {
    say: 'They dare come into your own lair! You have 1 Power left, and a <b>Battle</b> costs exactly 1.', goal: 'Attack Crawling Chaos',
    more: 'You may fight in any Area where you both have Units. Walking in does not start a fight: that is a separate Action. Each side rolls one die for every point of <b>Combat</b>.',
    when: fresh, todo: (v) => choose(v, HOME, 'Choose <b>Battle Crawling Chaos</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="battle"]' }]),
    allow: only(['battle'], 'Fight them, master. They came to you.'), done: (v) => !!v.s.battle,
  },
  {
    say: `Nine dice for us, one for them. But first you <b>feed</b>. Then we roll: ${DICE}`, show: true, goal: 'Use Devour, then roll',
    more: 'Some powers work before the dice. While Cthulhu is in the fight, the enemy must give up one Cultist or Monster of their choice. After the roll, a <b>Kill</b> removes a Unit and a <b>Pain</b> makes one run. Both sides suffer at the same time.',
    when: (v) => !!v.s.battle, todo: () => (onScreen('.warRoll') ? 'Throw your dice.' : 'Press <b>Devour</b> under your side. The dice come next.'), spot: () => [{ sel: '#z-overlay .war .ability' }],
    allow: (v, cmd) => (cmd.type === 'devour' || (cmd.type === 'preDone' && !!v.s.battle?.preUsed.GC?.includes('devour')) ? true : 'Feed first. It costs nothing.'),
    done: (v) => !v.s.battle || v.s.battle.step === 'assign' || asks(v, 'assign') || asks(v, 'retreat'),
  },
  {
    say: 'One Pain reached us, and <b>you</b> decide who takes it. Not the one on the Gate, please.', goal: 'Give the Pain to a spare Cultist',
    more: 'Give Kills to your cheapest Units, and keep Pain away from the Cultist who holds the Gate. The Kill and Pain buttons are under each card.',
    when: (v) => asks(v, 'assign') || asks(v, 'retreat') || !v.s.battle, todo: () => 'A spare Cultist is already marked. Press <b>Confirm losses</b>.', spot: () => [{ sel: CLEAR }],
    allow: (v, cmd) => (cmd.type !== 'assign' ? 'Settle the losses first.' : Object.keys(cmd.results).some((id) => keeper(v.s, id)) ? 'That one holds your Gate. Let someone else run.' : Object.keys(cmd.results).some((id) => UNIT_DEFS[v.s.units[id].type].kind !== 'cultist') ? 'Keep your fighters here. Let a Cultist run.' : true),
    done: (v) => !asks(v, 'assign'),
  },
  {
    say: 'He has to run to a neighbouring Area, and never to one that holds <b>their</b> Units.', goal: 'Choose where he runs',
    more: 'If there is nowhere to go, one of the retreating Units dies and the rest may stay.',
    when: (v) => asks(v, 'retreat') || !v.s.battle, todo: () => (onScreen(CLEAR) ? 'Press <b>Confirm retreat</b>.' : 'Pick any Area that is not grey.'), spot: () => [{ sel: onScreen(CLEAR) ? CLEAR : '.war .dests' }],
    allow: only(['retreat'], 'Choose where he runs first.'), done: (v) => !v.s.battle,
  },
  {
    say: 'Three of theirs gone in one fight. That finished <b>two</b> tasks at once!', goal: 'Choose two Spellbooks',
    when: openPrompt, todo: (v) => (books(v) >= 3 ? 'One more.' : 'Click one, then take it.'), spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Choose a Spellbook first.'), done: (v) => books(v) >= 4,
  },
];

const RITUAL: Step[] = [
  {
    say: '<b>Doom</b> is the score, master. Each Gate you hold gives 1 every turn. When somebody reaches <b>30</b>, the world ends and the most Doom wins.', next: 'And faster?', clear: true, see: ['doom'],
    more: 'Only a faction with all six Spellbooks can win. If nobody has six when the world ends, <b>everyone</b> loses.',
    when: (v) => asks(v, 'ritual'), spot: () => [{ sel: '#z-altar .altarArt' }],
  },
  {
    say: 'With a <b>Ritual</b>. It scores your Gates again, and because Cthulhu walks the Earth you also draw an <b>Elder Sign</b>: 1 to 3 secret Doom.', show: true, see: ['ritual'],
    goal: 'Perform the Ritual for 5 Power',
    more: 'Once each turn, you may perform one Ritual. You draw one Elder Sign for each of your Great Old Ones in play. Every Ritual, by anyone, raises the price of the next. After the last price comes <b>Instant Death</b>, which also ends the game.',
    when: (v) => asks(v, 'ritual'), todo: () => 'Press <b>Hold to perform the Ritual</b> and keep it pressed.', spot: () => [{ sel: '#z-overlay .wax.red' }],
    allow: (_, cmd) => (cmd.type === 'ritual' && cmd.perform ? true : 'This one is worth it. Hold the button down.'), done: (v) => v.s.ritual.pos > 0,
  },
  {
    say: 'Look at your list. One task is within reach, and you know everything you need. <b>Show me, master.</b>', tasks: true,
    goal: 'Hold three ocean Gates. You have 5 Power',
    more: 'You hold two. A new one needs a Cultist in an empty ocean, and 3 Power.',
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
  },
  {
    say: 'Three oceans, and you did it alone. <b>Five of six!</b> The last book comes by itself in your next Doom Phase.', goal: 'Choose your fifth Spellbook',
    when: openPrompt, todo: () => 'Click one, then take it.', spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Choose a Spellbook first.'), done: (v) => books(v) >= 5,
  },
];

const FRONT: AreaId = 'SouthAtlantic';
const END: Step[] = [
  {
    say: 'The last night, master. They have 26 Doom and all six Spellbooks. We have 22. <b>If nothing changes, they win.</b>', next: 'Then change it', spot: () => [{ sel: '#z-altar .altarArt' }],
  },
  {
    say: 'One of them holds a Gate in the South Atlantic, behind a Monster. But <b>you</b> are there, and no mere Monster can shield him from you.', goal: 'Capture the Cultist on their Gate',
    more: 'A Monster blocks a Monster\'s Capture. Only a Great Old One blocks a Great Old One\'s.',
    todo: (v) => choose(v, FRONT, 'Choose <b>Capture</b>.'), spot: (v) => select(v, FRONT, [{ sel: '#z-orders [data-cmd="capture"]' }]),
    allow: (_, cmd) => (cmd.type === 'capture' && cmd.area === FRONT) || `Take the one in the ${AREAS[FRONT].name}.`, done: (v) => Object.values(v.s.units).some((u) => u.loc === 'captured'),
  },
  {
    say: 'The Gate stands empty, and an empty Gate belongs to whoever steps onto it. It is <b>free</b>, and it does not use up your Action.', goal: 'Take the Gate', show: true,
    more: 'You can also step off a Gate for free, to put a different Cultist on it.',
    when: fresh, todo: (v) => choose(v, FRONT, 'Choose <b>Control Gate</b>.'), spot: (v) => select(v, FRONT, [{ sel: '#z-orders [data-cmd^="controlGate"]' }]),
    allow: only(['controlGate'], 'Take the Gate first. It costs nothing.'), done: (v) => gate(v.s, FRONT)?.controller?.startsWith('GC') ?? false,
  },
  {
    say: 'Four Gates to their two! Never waste your last Power. One more of us is one more Power next turn.', goal: 'Recruit a Cultist',
    more: 'A new Cultist costs <b>1 Power</b> and appears in any Area where you have a Unit. No Gate is needed. You can have six.',
    when: fresh, todo: (v) => (v.sel ? 'Choose <b>Recruit Cultist</b>.' : pickWords(HOME)), spot: (v) => (v.sel ? [{ sel: '#z-orders [data-cmd^="recruit"]' }] : select(v, HOME, [])),
    allow: only(['recruit'], 'Call one more of us. It is your last Power.'), done: (v) => v.s.f.GC.power === 0 || v.s.turn > 7,
  },
  {
    say: 'The Doom Phase. Our Gates bring us to 26, and four Gates scored once more is <b>30</b>. End it, great one.', goal: 'Perform the last Ritual', show: true,
    more: 'When the game ends, everyone turns over their Elder Signs and the most Doom wins. You may also reveal yours at any moment. Reaching 30 that way ends the game at once.',
    when: (v) => asks(v, 'ritual'), todo: () => 'Press <b>Hold to perform the Ritual</b> and keep it pressed.', spot: () => [{ sel: '#z-overlay .wax.red' }],
    allow: (_, cmd) => (cmd.type === 'ritual' && cmd.perform) || 'Hold the button down. This is how we win.', done: (v) => v.s.f.GC.doom >= 30,
  },
  {
    say: 'And here is your <b>sixth Spellbook</b>, just in time. Without it, all that Doom would be worth nothing.', goal: 'Take it, and take the Earth',
    when: (v) => openPrompt(v) || v.s.phase === 'over', todo: () => 'Click it, then take it.', spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Take the Spellbook.'), done: (v) => v.s.phase === 'over',
  },
];

/** What Crawling Chaos has just done, in passing. stop: it matters, so the game waits. */
const WHY: Record<string, { say: string; stop?: boolean; area?: AreaId }> = {
  '1:8': { say: 'Crawling Chaos flies a Cultist to Arabia. It wants a second Gate, just like you.', area: 'Arabia' },
  '1:7': { say: 'There it is: their second Gate.', area: 'Arabia' },
  '1:4': { say: 'Oh? They sent someone into <b>your</b> waters, hoping to steal the Gate. With nobody to protect him.', stop: true, area: HOME },
  '1:3': { say: 'They lost a worker, so now they want Monsters too.', area: 'SouthAsia' },
  '1:1': { say: 'And their last Power. Wise: what you do not spend is lost.', area: 'SouthAsia' },
  '3:7': { say: 'They Recruit. After that beating they have hardly anyone left.', area: 'SouthAsia' },
};
/** A short extra lesson for players who know the game: the optional High Priest. */
const priest = (v: View) => Object.values(v.s.units).find((u) => u.id.startsWith('GC-HighPriest'))!;
const guarded = (v: View) => at(v.s, NEXT, 'GC').some((u) => UNIT_DEFS[u.type].kind === 'monster');
const PRIESTS: Step[] = [
  {
    say: 'A <b>High Priest</b> works like any Cultist, but costs 3 Power instead of 1. What you pay for is his secret.', goal: 'Recruit the High Priest', show: true,
    more: 'This is an optional rule. Each faction has one. He earns 1 Power a turn, builds and holds Gates, has no Combat and can be Captured.',
    todo: (v) => choose(v, HOME, 'Choose <b>Recruit High Priest</b>.'), spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="recruit:HighPriest"]' }]),
    allow: (_, cmd) => (cmd.type === 'recruit' && cmd.unit === 'HighPriest' && cmd.area === HOME ? true : `Recruit the High Priest in the ${AREAS[HOME].name}.`),
    done: (v) => isArea(priest(v).loc),
  },
  {
    say: 'Put him to work, and send one of us along. You will soon see why he needs company.', goal: `Move him and one Cultist to the ${AREAS[NEXT].name}`,
    todo: (v) => (v.moves.length > 1 ? 'Confirm the march.' : v.moves.length ? 'Add the second one too.' : v.picked.size > 1 ? `Now click the <b>${AREAS[NEXT].name}</b> on the map.` : v.picked.size ? 'Pick one more: the priest and one Cultist go together.' : v.sel === HOME ? 'Click the High Priest and one free Cultist.' : pickWords(HOME)),
    spot: (v) => (v.moves.length > 1 ? [{ sel: '#z-orders .march .med.gold' }] : v.picked.size > 1 ? [{ area: NEXT }] : select(v, HOME, [{ sel: v.picked.has(priest(v).id) || v.moves.some((m) => m.unit === priest(v).id) ? '#z-folio .port[data-unit^="GC-Acolyte"]:not(.gk):not(.planned)' : '#z-folio .port[data-unit^="GC-HighPriest"]' }])),
    pick: (v, id) => (keeper(v.s, id) ? 'That Cultist holds your Gate. Pick another one.' : true),
    allow: (v, cmd) => (cmd.type !== 'move' ? 'First, march the two of them.' : cmd.moves.length !== 2 || !cmd.moves.some((m) => m.unit === priest(v).id) ? 'Send exactly two: the High Priest and one Cultist.' : cmd.moves.some((m) => keeper(v.s, m.unit)) ? 'Leave the Cultist who holds your Gate.' : cmd.moves.some((m) => m.to !== NEXT) ? `Send both to the ${AREAS[NEXT].name}.` : true),
    done: (v) => priest(v).loc === NEXT,
  },
  {
    say: 'A Gate costs 3, and 3 is all you have. With <b>no Power</b> you would sit and watch while the others keep acting.', goal: 'Build a Gate there',
    todo: (v) => (v.sel === NEXT ? 'Choose <b>Build Gate</b>.' : pickWords(NEXT)),
    spot: (v) => select(v, NEXT, [{ sel: '#z-orders [data-cmd="buildGate"]' }]),
    allow: (_, cmd) => (cmd.type === 'buildGate' && cmd.area === NEXT ? true : `Build the Gate in the ${AREAS[NEXT].name}.`),
    done: (v) => !!gate(v.s, NEXT),
  },
  {
    say: 'A Nightgaunt, on your new Gate! They think you are finished. Now for his secret: <b>sacrifice him for 2 Power</b>, even on their turn.', goal: 'Swear the Unspeakable Oath', hold: true, show: true,
    more: 'You may swear it after <b>any</b> player\'s Action, while Power is gathered, and in the Doom Phase. He goes back to your Pool, not to them.',
    when: (v) => at(v.s, NEXT, 'CC').length > 0,
    todo: () => 'Press the glowing <b>Oath seal</b>, then Confirm.',
    spot: () => [{ sel: '.oathSeal' }],
    allow: only(['oath'], 'Swear the Oath: press the glowing seal.'),
    done: (v) => priest(v).loc === 'pool' && at(v.s, NEXT, 'GC').length > 0,
  },
  {
    say: 'You are back in the game, and the Cultist you sent along still holds the Gate. Call a guard.', goal: 'Summon a Shoggoth there',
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
    learned: ['Six tasks earn six <b>Spellbooks</b>. You cannot win without them all.', 'Your <b>Great Old One</b> is worth saving up for.', 'When in doubt, look at your list of tasks.'] },
  { id: 'battle', title: 'Blood in the Water', line: 'Fight a Battle from first die to last.', art: 'Starspawn', minutes: 2, see: ['boards', 'turn', 'books'], steps: BATTLE,
    learned: ['A Battle costs 1 Power and one die is rolled for each point of <b>Combat</b>.', '<b>6</b> Kills. <b>4 and 5</b> cause Pain. The owner chooses who suffers.', 'Pained Units run to a neighbouring Area.'] },
  { id: 'ritual', title: 'Annihilation', line: 'Score Doom, then manage on your own.', art: 'Shoggoth', minutes: 3, see: ['boards', 'turn', 'books'], steps: RITUAL,
    learned: ['<b>Doom</b> is the score, and each Gate gives 1 every turn.', 'A <b>Ritual</b> scores your Gates again, plus an Elder Sign for each Great Old One.', 'Rituals are cheapest early.'] },
  { id: 'end', title: 'The Last Night', line: 'You are behind. Win anyway.', art: 'Nyarlathotep', minutes: 3, see: ALLPARTS, steps: END,
    learned: ['The game ends when somebody has <b>30 Doom</b>. The most Doom wins, with all six Spellbooks.', 'An empty Gate belongs to whoever steps onto it.', '<b>Elder Signs</b> stay secret until the end.'] },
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
  private i = 0; private live = false; private since = 0; private asked = false; private ended = 0;
  hint = ''; readonly lesson: Lesson;
  /** The remark about the opponent's last move. */
  why: { say: string; stop?: boolean; area?: AreaId } | null = null;
  constructor(readonly course: Course = 'gate') { this.lesson = lessonOf(course); }
  static start(course: Course = 'gate'): GameState {
    if (course === 'end') return lastNight();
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
  note(s: GameState, cmd: Command) { if (cmd.type === 'endTurn' || cmd.type === 'pass' || this.course === 'priests' || this.course === 'end') return; this.why = activePrompt(s)?.kind === 'action' ? WHY[`${s.turn}:${s.f.CC.power}`] ?? null : null; }
  /** What the panel shows. */
  card(v: View): { say: string; more?: string; next?: string; goal?: string; todo?: string } | null {
    if (this.over) return null;
    if (this.why) return { say: this.why.say, next: this.why.stop ? 'Go on' : undefined };
    const st = this.step!, turn = ending(v) && !(this.live && st.next);
    if (turn) return { say: this.ended ? '' : 'That was your one Action. A turn never ends by itself, so you can look around first.', goal: 'End your turn', todo: this.helping(v) ? 'Press the great seal, bottom right.' : '' };
    if (!this.live) return { say: '' };
    const act = !!st.goal && (st.hold || mine(v));
    return { say: st.say, more: st.more, next: st.next, goal: act ? st.goal : undefined, todo: act && this.helping(v) ? st.todo?.(v) : '' };
  }
  /** Show how: at once for something new, otherwise when asked or after a while. */
  helping(v: View) { return this.asked || (ending(v) ? this.ended < 2 : !!this.step?.show) || performance.now() - this.since > STUCK; }
  help() { this.asked = true; }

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
    if (cmd.type === 'endTurn') { this.ended++; this.fresh(); return true; }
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
