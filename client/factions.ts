// Faction viewer copy: how each faction feels to play. Advice only; the rules text itself lives in cards.ts.
import type { FactionId } from '../src/engine/data';

export interface Guide {
  tag: string; level: string; pitch: string;
  meters: [string, number][]; // out of 5, a feel guide rather than a rule
  plan: [string, string][];
  likes: string;
}
export const GUIDE: Record<FactionId, Guide> = {
  GC: {
    tag: 'Hit first, hit hardest, come back for more', level: 'Best first faction',
    pitch: 'The strongest fighters on the board and a Great Old One who is cheap to bring back. You bully the oceans, smash Gates before a rival can pull ahead, and collect Spellbooks for doing what you wanted to do anyway: fight.',
    meters: [['Combat', 5], ['Economy', 3], ['Mobility', 3], ['Trickery', 2]],
    plan: [['Early', 'Build in the oceans next door. Three ocean Gates earn a Spellbook on their own.'], ['Middle', 'Awaken Cthulhu on turn two or three and pick a fight with at least two enemy Units in it.'], ['Late', 'Submerge, then rise anywhere on the map with a whole army.'], ['Watch out', 'You have few Units. Do not trade them away one at a time.']],
    likes: 'Direct attacks, simple plans, being feared',
  },
  CC: {
    tag: 'Fast, fragile and always one step ahead', level: 'Easy to start, tricky to master',
    pitch: 'Every Unit moves twice as far as anyone else\'s. You settle where nobody can reach you, buy two Spellbooks outright with Power, and dodge real battles until Nyarlathotep arrives to hunt other Great Old Ones.',
    meters: [['Combat', 2], ['Economy', 4], ['Mobility', 5], ['Trickery', 5]],
    plan: [['Early', 'Use Flight to found Gates in quiet corners. Three, then four Gates each earn a Spellbook.'], ['Middle', 'Pay 4 and 6 Power for two easy Spellbooks. Grab any Cultist left unguarded.'], ['Late', 'Nyarlathotep grows with every Spellbook in the fight. Aim him at enemy Great Old Ones.'], ['Watch out', 'Your Cultists have no defence of their own. Keep a Monster beside them.']],
    likes: 'Raiding, mind games, striking from nowhere',
  },
  BG: {
    tag: 'Spread everywhere, then never stop breeding', level: 'Takes a game to learn',
    pitch: 'You win by being everywhere at once. Spellbooks come from standing in four, six, then eight Areas, and you Summon as often as you like without spending your Action. Weak in a straight fight, very hard to weed out.',
    meters: [['Combat', 2], ['Economy', 5], ['Mobility', 2], ['Trickery', 4]],
    plan: [['Early', 'Creep outward with cheap Monsters, not lone Cultists.'], ['Middle', 'Awaken Shub-Niggurath behind a wall of bodies. She costs 8 Power and two Cultists.'], ['Late', 'Trade Cultists for Elder Signs every Doom phase and swap Shub-Niggurath onto weak Gates.'], ['Watch out', 'Spread too thin too early and your Cultists get carried off.']],
    likes: 'Engine building, swarms, slow suffocation',
  },
  YS: {
    tag: 'March, corrupt, repeat', level: 'For experienced players',
    pitch: 'The King in Yellow walks the Earth with an undead procession, desecrating land as he goes. Desecrated Areas feed you Power and most of your Spellbooks. You rely on Gates less than anyone and on staying alive more than anyone.',
    meters: [['Combat', 3], ['Economy', 3], ['Mobility', 4], ['Trickery', 4]],
    plan: [['Early', 'Awaken the King for only 4 Power, on the first turn if you can.'], ['Middle', 'Desecrate one Area of each glyph. More Units beside the King means better odds.'], ['Late', 'Bring in Hastur. He chooses which enemies die in his battles.'], ['Watch out', 'If the King falls in the wrong place, your whole plan stalls.']],
    likes: 'Long journeys, risk, an unusual win path',
  },
};
