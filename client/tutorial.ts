// The tutorial is a real two-player game on the real engine. The player is Great Cthulhu; Crawling Chaos follows
// a script and the battle dice are fixed, so every lesson lands on the same board. Three short turns, about 8 minutes.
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
const books = (v: View) => v.s.f.GC.spellbooks.length;
const openPrompt = (v: View) => activePrompt(v.s)?.kind === 'chooseSpellbook';
const select = (v: View, a: AreaId, then: Spot[]): Spot[] => (v.sel === a ? then : [{ sel: `[data-army="${a}"]` }, { area: a }]);
const pickWords = (a: AreaId) => `Select <b>${AREAS[a].name}</b> on the map or in your armies list.`;
const only = (types: Command['type'][], why: string) => (_: View, cmd: Command): true | string => (types.includes(cmd.type) ? true : why);

const STEPS: Step[] = [
  {
    title: 'You are Great Cthulhu', next: 'Show me how',
    text: `<p>The stars are right, and several ancient powers want the Earth at once. You win by having the <b>most Doom</b> when the game ends, but only if you also own <b>all six Spellbooks</b>.</p><p>This track counts Doom. When someone reaches 30, the game is over.</p><p><a href="${VIDEO}" target="_blank" rel="noopener">Rather watch a video?</a></p>`,
    spot: () => [{ sel: '#z-altar .chan' }],
  },
  {
    title: 'Power pays for everything', next: 'Got it',
    text: `<p>You start with <b>8 Power</b>. Players take turns doing <b>one Action each</b>, round and round, until nobody has Power left. Then a new turn begins and everyone earns more.</p><p>So the question is always: what is the best thing I can buy right now?</p>`,
    spot: () => [{ sel: '#z-folio .fp' }],
  },
  {
    title: 'Move a Cultist',
    text: `<p>Your six <b>Cultists</b> are your workers. They all stand in one place, which is a waste. Moving costs <b>1 Power per Unit</b>, one Area at a time.</p>`,
    todo: (v) => (v.moves.length ? 'Confirm the march.' : v.picked.size ? `Now click the <b>${AREAS[NEXT].name}</b> on the map.` : v.sel === HOME ? 'Click one Cultist who is not sitting on the Gate.' : pickWords(HOME)),
    spot: (v) => (v.moves.length ? [{ sel: '#z-orders .march .med.gold' }] : v.picked.size ? [{ area: NEXT }] : select(v, HOME, [{ sel: '#z-folio .port[data-unit^="GC-Acolyte"]:not(.gk)' }])),
    allow: (v, cmd) => (cmd.type !== 'move' ? 'First, move a Cultist.' : cmd.moves.length !== 1 ? 'Just one Cultist for now. You need the Power later.' : keeper(v.s, cmd.moves[0].unit) ? 'That Cultist is holding your Gate. Send a different one.' : cmd.moves[0].to !== NEXT ? `Send them to the ${AREAS[NEXT].name} this time.` : true),
    pick: (v, id) => (keeper(v.s, id) ? 'That Cultist holds your Gate: see the small Gate on their portrait. Pick another one.' : true),
    done: (v) => at(v.s, NEXT, 'GC').length > 0,
  },
  {
    title: 'Build a Gate',
    text: `<p><b>Gates</b> are the heart of the game. A Gate with your Cultist on it gives <b>2 Power and 1 Doom every turn</b>. One costs 3 Power, and each Area can hold only one.</p>`,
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
    text: `<p>An enemy Cultist just flew into your waters with no Monster to protect them. Your Starspawn can simply <b>Capture</b> them for 1 Power. No dice.</p><p>The enemy loses a worker, and you will be paid for the prisoner next turn. This works against you too, so guard your Gates.</p>`,
    when: (v) => mine(v) && at(v.s, HOME, 'CC').length > 0,
    todo: (v) => (v.sel === HOME ? 'Choose <b>Capture</b>.' : pickWords(HOME)),
    spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="capture"]' }]),
    allow: only(['capture'], 'Take the prisoner while you can.'),
    done: (v) => Object.values(v.s.units).some((u) => u.loc === 'captured'),
  },
  {
    title: 'A new turn: you get paid', next: 'What is this decision?',
    text: `<p>Everyone ran out of Power, so a new turn began. You collected <b>11 Power</b>:</p><ul><li>6 for six Cultists</li><li>4 for two Gates</li><li>1 for your prisoner</li></ul><p>Then your two Gates scored <b>2 Doom</b>. Most Power also makes you First Player.</p>`,
    when: (v) => v.s.turn === 2 && asks(v, 'ritual'),
    spot: () => [{ sel: '#z-cartL .cart .stats' }],
  },
  {
    title: 'Say no to this Ritual',
    text: `<p>Once a turn you may pay for a <b>Ritual</b>. It scores your Gates again, plus an <b>Elder Sign</b> (1 to 3 hidden Doom) for each Great Old One you have out. The price rises every time anyone performs one.</p><p>Today it would buy only 2 Doom, and it would stop you doing something far better: Cthulhu costs 10.</p>`,
    todo: () => 'Choose <b>Not this turn</b>.',
    spot: () => [{ sel: '#z-overlay .wax.ghost' }],
    allow: (_, cmd) => (cmd.type === 'ritual' && !cmd.perform ? true : 'Save that Power. You need 10 of it for Cthulhu.'),
    done: (v) => v.s.turn === 2 && !asks(v, 'ritual'),
  },
  {
    title: 'Your first Spellbook',
    text: `<p>Each faction has <b>six requirements</b>. Meet one and you take <b>any</b> Spellbook you like, for good. Spellbooks are new powers, and you cannot win without all six.</p><p>Yours just came free: Cthulhu gets one for surviving to the first Doom phase.</p>`,
    when: openPrompt,
    todo: () => 'Pick any Spellbook. There is no wrong answer here.',
    spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Pick a Spellbook first.'),
    done: (v) => books(v) >= 1,
  },
  {
    title: 'Awaken Cthulhu',
    text: `<p>Time to spend it all. <b>Great Old Ones</b> are the giants of the game. Each one wakes in its own way: Cthulhu needs 10 Power and a Gate in the South Pacific, which is why you saved up.</p>`,
    when: (v) => asks(v, 'action'),
    todo: (v) => (v.sel === HOME ? 'Choose <b>Awaken Great Cthulhu</b>.' : pickWords(HOME)),
    spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="awaken:Cthulhu"]' }]),
    allow: only(['awaken'], 'Awaken Cthulhu. That is what the 10 Power is for.'),
    done: (v) => !!v.s.f.GC.awakened.Cthulhu,
  },
  {
    title: 'Another Spellbook',
    text: `<p>Awakening Cthulhu was one of your six requirements, so you pick again. When you do not know what to do in a real game, <b>look at your requirements</b>. They are a to-do list.</p>`,
    when: openPrompt,
    todo: () => 'Pick your second Spellbook.',
    spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Pick a Spellbook first.'),
    done: (v) => books(v) >= 2,
  },
  {
    title: 'They dare to attack',
    text: `<p>Crawling Chaos flew an army right into your lair. A bad idea. You have <b>1 Power</b> left, which is exactly what a <b>Battle</b> costs.</p><p>Each side rolls dice equal to its total Combat. You have 9: six for Cthulhu, three for the Starspawn.</p>`,
    when: (v) => asks(v, 'action') && at(v.s, HOME, 'CC').length > 1,
    todo: (v) => (v.sel === HOME ? 'Choose <b>Battle Crawling Chaos</b>.' : pickWords(HOME)),
    spot: (v) => select(v, HOME, [{ sel: '#z-orders [data-cmd="battle"]' }]),
    allow: only(['battle'], 'Fight them. They came to you.'),
    done: (v) => !!v.s.battle,
  },
  {
    title: 'Devour',
    text: `<p>Some powers work <b>before</b> the dice. While Cthulhu is in the fight, the enemy must feed him one Unit.</p>`,
    todo: () => 'Use <b>Devour</b>.',
    spot: () => [{ sel: '#z-overlay .war .ability' }],
    allow: only(['devour'], 'Use Devour before you roll.'),
    done: (v) => !v.s.battle || !!v.s.battle.preUsed.GC?.includes('devour'),
  },
  {
    title: 'Read the dice',
    text: `<ul class="dl"><li><b>6</b> is a Kill</li><li><b>4 or 5</b> is a Pain: a Unit must run away</li><li><b>1 to 3</b> misses</li></ul><p>You choose which of <b>your own</b> Units take the hits, and they choose theirs. They landed one Pain on you. A spare Cultist can take it, so Cthulhu stays put.</p>`,
    when: (v) => asks(v, 'assign') || asks(v, 'retreat') || !v.s.battle,
    todo: (v) => (asks(v, 'retreat') ? 'Pick where the Cultist runs to, then press <b>Confirm retreat</b>.' : 'The Pain is already on a spare Cultist. Press <b>Confirm losses</b>.'),
    spot: () => [{ sel: document.querySelector('#sealBtn.lit') ? '#sealBtn' : '.war .dests button' }],
    allow: (v, cmd) => (cmd.type === 'retreat' ? true : cmd.type !== 'assign' ? 'Settle the losses first.' : Object.keys(cmd.results).some((id) => keeper(v.s, id)) ? 'That Cultist holds your Gate. Let someone else run.' : true),
    done: (v) => !v.s.battle,
  },
  {
    title: 'Three down, two Spellbooks',
    text: `<p>You destroyed three enemy Units in one battle. That fills <b>two</b> of your requirements at once. You now have four of six on turn two, which is a superb start.</p>`,
    when: openPrompt,
    todo: (v) => (books(v) >= 3 ? 'Pick one more.' : 'Pick two Spellbooks.'),
    spot: () => [{ sel: '#z-overlay .books' }],
    allow: only(['chooseSpellbook'], 'Pick a Spellbook first.'),
    done: (v) => books(v) >= 4,
  },
  {
    title: 'Now the Ritual is worth it',
    text: `<p>Turn three, 10 Power. This time Cthulhu is on the map, so the Ritual pays 2 Doom <b>and</b> a hidden Elder Sign. It is also still at its cheapest price.</p><p>Many games are won by whoever times these well.</p>`,
    when: (v) => v.s.turn === 3 && asks(v, 'ritual'),
    todo: () => '<b>Press and hold</b> to perform the Ritual.',
    spot: () => [{ sel: '#z-overlay .wax.red' }],
    allow: (_, cmd) => (cmd.type === 'ritual' && cmd.perform ? true : 'This one is worth paying for. Hold the red button.'),
    done: (v) => v.s.turn === 3 && v.s.ritual.pos > 0,
  },
  {
    title: 'On your own',
    text: `<p>One more Spellbook is within reach: <b>control three Gates in Ocean Areas</b>. You have two, and 5 Power.</p><p>You know everything you need. Oceans: North and South Pacific, North and South Atlantic, Indian, Arctic.</p>`,
    when: (v) => asks(v, 'action') || openPrompt(v),
    todo: (v) => (openPrompt(v) ? 'Done. Take your fifth Spellbook.' : 'Get a third ocean Gate.'),
    spot: (v) => (openPrompt(v) ? [{ sel: '#z-overlay .books' }] : []),
    allow: (v, cmd) => {
      if (cmd.type === 'chooseSpellbook') return true;
      if (cmd.type === 'buildGate') return AREAS[cmd.area].ocean ? true : 'That is land. It has to be an ocean.';
      if (cmd.type === 'move') {
        const m = cmd.moves[0];
        if (cmd.moves.length > 1 || v.s.f.GC.power < 4) return 'Keep 3 Power for the Gate. Move one Cultist only.';
        if (UNIT_DEFS[v.s.units[m.unit].type].kind !== 'cultist') return 'Only Cultists can build Gates.';
        if (keeper(v.s, m.unit)) return 'That Cultist is holding a Gate. Move one who is free.';
        return !AREAS[m.to].ocean ? 'That is land. You need an ocean.' : gate(v.s, m.to) ? 'There is already a Gate there.' : true;
      }
      return 'Hint: move a free Cultist to an empty ocean, then build.';
    },
    done: (v) => books(v) >= 5,
  },
  {
    title: 'You are ready', next: 'Keep playing this game',
    text: `<p>That is the whole game: <b>Gates</b> for Power and Doom, <b>Monsters</b> to guard them, <b>requirements</b> for Spellbooks, and <b>Rituals</b> to finish.</p><p>Three habits win games: spend all your Power each turn, never leave a Cultist alone with an enemy Monster, and check your requirements first.</p><p>You can carry on from here against an easy bot.</p>`,
  },
];

/** A short extra lesson for players who know the game: the optional High Priest. */
const priest = (v: View) => Object.values(v.s.units).find((u) => u.id.startsWith('GC-HighPriest'))!;
const guarded = (v: View) => at(v.s, NEXT, 'GC').some((u) => UNIT_DEFS[u.type].kind === 'monster');
const PRIEST_STEPS: Step[] = [
  {
    title: 'Meet the High Priest', next: 'Show me',
    text: `<p>An optional rule gives every faction <b>one High Priest</b>. He is a Cultist in every way: he earns 1 Power a turn, builds and holds Gates, has no Combat, and can be Captured.</p><p>He costs <b>3 Power</b> instead of 1. What you pay for is one trick, and it can be worth far more than that.</p>`,
    spot: () => [{ sel: '#z-folio .fp' }],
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
  private steps: Step[];
  constructor(at = 0, readonly course: Course = 'main') { this.steps = course === 'priests' ? PRIEST_STEPS : STEPS; this.i = Math.max(0, Math.min(this.steps.length - 2, at)); }
  static start(course: Course = 'main'): GameState {
    if (course === 'priests') return createGame(['GC', 'CC'], 77, { highPriests: true });
    const s = createGame(['GC', 'CC'], 77);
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
  get reading() { return this.live && (!!this.step.next || !!this.step.hold); }

  /** Move past every finished step. Returns true if anything changed. */
  check(v: View): boolean {
    const before = `${this.i}${this.live}`;
    for (;;) {
      const st = this.step;
      if (!this.live && (st.when ?? ((x: View) => !!st.next || mine(x)))(v)) this.live = true;
      if (this.live && st.done?.(v) && !this.last) { this.i++; this.live = false; this.hint = ''; continue; }
      break;
    }
    return before !== `${this.i}${this.live}`;
  }
  next() { if (this.reading && !this.last) { this.i++; this.live = false; this.hint = ''; } }
  allows(v: View, cmd: Command): true | string {
    if (!this.live || this.step.next) return 'Read the note on the left first.';
    return this.step.allow?.(v, cmd) ?? true;
  }
  picks(v: View, unit: string): true | string { return (this.live && this.step.pick?.(v, unit)) || true; }
  spots(v: View): Spot[] { return this.live && (this.step.next || this.step.hold || mine(v)) ? this.step.spot?.(v) ?? [] : []; }
  todo(v: View): string { return this.live && (this.step.hold || mine(v)) ? this.step.todo?.(v) ?? '' : 'Watch: Crawling Chaos is taking its turn.'; }

  /** Crawling Chaos follows the script while it can, and falls back to the ordinary bot for routine choices. */
  static rival(s: GameState, course: Course = 'main'): Command {
    const p = activePrompt(s)!;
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
