// Full card text for the four core factions, as printed on the current faction cards
// (Factions & Expansions compendium, with the Onslaught 3 errata applied: Dreams costs 2; leaving Submerge is a 0-cost Action).
// Never shorten these: every screen shows the full text so nothing is lost or confused.
import type { FactionId, SpellbookId } from '../src/engine/data';

export const BOOK_TEXT: Record<SpellbookId, string> = {
  // Great Cthulhu
  Devolve: "Devolve (Ongoing): At the end of any player's Action (even if it's not your turn), transform one or more of your Acolyte Cultists anywhere on the map into Deep Ones.",
  Absorb: "Absorb (Pre-Battle): If a Shoggoth is present, eliminate one or more of your Monsters or Cultists from the Area. For each Unit so removed, add 3 dice to the Shoggoth's Combat for that Battle.",
  Regenerate: 'Regenerate (Post-Battle): Apply up to 2 Battle results to the same Starspawn when taking losses. If both results are Kills, the Starspawn dies. On any other combination of Kill or Pain results, the Starspawn retreats.',
  Submerge: 'Submerge (Action: Cost 1): If Cthulhu is in an Ocean or Sea Area, remove him from the Map and place him on your Faction card, along with any or all of your Units in the Area. Later, as a 0-cost Action, you may place Cthulhu, plus all accompanying Units, into any Area.',
  Dreams: "Dreams (Action: Cost 2): Choose an Area containing an enemy's Acolyte Cultist. Your enemy must Eliminate one of his Acolyte Cultists from that Area and replace it with one from your Pool.",
  YhaNthlei: "Y'ha Nthlei (Ongoing): During Gather Power, if Cthulhu is in play, you gain 1 Power for each enemy-controlled Gate in an Ocean Area.",
  // Crawling Chaos
  Abduct: 'Abduct (Pre-Battle): Eliminate one or more Nightgaunts in the Battle Area. For each such Nightgaunt, your opponent must eliminate one of his own Monsters or Cultists (his choice) in the Area. After this, combat proceeds.',
  Invisibility: 'Invisibility (Pre-Battle): Select one Monster or Cultist (from either Faction) per Flying Polyp present and "exempt" it. The selected Unit takes no part in the rest of the Battle.',
  SeekAndDestroy: 'Seek and Destroy (Pre-Battle): Immediately move any or all Hunting Horrors from any Area to the Battle Area.',
  Madness: 'Madness (Ongoing): You get to choose to which adjacent Area enemy Units flee to on a Pain result. This happens even in Battles in which you do not participate.',
  Emissary: 'Emissary of the Outer Gods (Ongoing): Unless an enemy Great Old One is involved in the Battle, any Kill inflicted on Nyarlathotep becomes a Pain.',
  ThousandForms: 'The Thousand Forms (Once-Per-Action-Round: Cost 0): If Nyarlathotep is in play, roll 1D6. Your foes must lose that much Power between them, they have 1 minute to decide how much each loses. If they cannot agree, you get the rolled number as Power added to your total. Flip this spellbook face-down to indicate it cannot be used again this turn. During Gather Power, flip it face up again.',
  // Black Goat
  Frenzy: 'Frenzy (Ongoing): Your Cultists have a Combat value of 1.',
  Necrophagy: 'Necrophagy (Post-Battle): Move any or all Ghouls (who were not involved in Battle) from any Area to the Battle Area, even if you were not involved in a Battle. For each Ghoul so moved, both sides in the Battle suffer an additional Pain result.',
  Ghroth: 'Ghroth (Action: Cost 2): Roll 1 die. If the result is equal to or less than the number of Areas containing Fungi, your enemies must eliminate Cultists equal to the roll, between them. They have 1 minute to decide how many each should lose. If they cannot agree, you choose for them. If the die roll is a failure, instead place one Acolyte (of any faction) anywhere on the map.',
  RedSign: "The Red Sign (Ongoing): Your Dark Young can now Build Gates, Control Gates, earn 1 Power each during the Gather Power phase, and add +1 apiece to Shub-Niggurath's Combat. They do not act as Cultists with respect to any other purpose.",
  BloodSacrifice: 'Blood Sacrifice (Ongoing): If Shub-Niggurath is in play during the Doom Phase, you can choose to eliminate one of your Cultists (from anywhere on the map). If you do so, gain 1 Elder Sign.',
  ThousandYoung: 'The Thousand Young (Ongoing): If Shub-Niggurath is in play, Ghouls, Fungi, and Dark Young cost 1 less Power each to summon.',
  // Yellow Sign
  Passion: 'Passion (Ongoing): When one or more of your Cultists are Eliminated by an enemy (Killed, Captured, etc.), gain 1 Power.',
  Zingaya: 'Zingaya (Action: Cost 1): If Undead are in an Area with enemy Acolyte Cultists, transform one such Acolyte Cultist into an Undead.',
  Shriek: 'Shriek of the Byakhee (Action: Cost 1): Move any or all Byakhee from their current Area(s) to one selected Area, regardless of distance.',
  ScreamingDead: 'The Screaming Dead (Action: Cost 1): Move the King in Yellow. Any Undead in the same Area can move with him for free. After this, immediately take a second, different, Action. You may not take He Who Must Not Be Named as your second Action.',
  HeWhoMustNotBeNamed: 'He Who Must Not Be Named (Action: Cost 1): Move Hastur to any Area containing a Cultist of any Faction (the Cultist said his name, possibly by accident). After this, immediately take a second, different, Action. You may NOT take The Screaming Dead as your second Action.',
  ThirdEye: 'The Third Eye (Ongoing): If Hastur is in play, the cost of Desecration is reduced to 1. If the Desecration succeeds, you also obtain 1 Elder Sign.',
};

// Unique faction ability, then each Great Old One: how to Awaken, Combat, and its own abilities.
export const FACTION_TEXT: Record<FactionId, { ability: string; goos: { name: string; awaken: string; combat: string; abilities: string[] }[] }> = {
  GC: {
    ability: 'Immortal (Ongoing): Once Cthulhu has Awakened, he costs only 4 Power each additional time he is Awakened. Whenever you Awaken any Great Old One, gain 1 Elder Sign.',
    goos: [{
      name: 'Cthulhu',
      awaken: "How to Awaken Cthulhu (Cost 10 for first awakening and 4 for any subsequent awakening): 1) There must be a Gate in Great Cthulhu's starting Area (can be abandoned or enemy-controlled). 2) If this is the first Awakening: pay 10 Power. Otherwise pay 4 Power. 3) Cthulhu appears in the starting Area. (Remember to gain 1 Elder Sign.)",
      combat: 'Combat: 6',
      abilities: ['Devour (Pre-Battle): The enemy player eliminates one of his Monsters or Cultists in the area, his choice.'],
    }],
  },
  CC: {
    ability: 'Flight (Ongoing): All your units can fly (even Cultists). When moved, they can travel 2 Areas. They can fly over Areas containing enemy Units.',
    goos: [{
      name: 'Nyarlathotep',
      awaken: 'How to Awaken Nyarlathotep (Cost 10): 1) You must have a Controlled Gate. 2) Pay 10 Power. Nyarlathotep appears at the controlled Gate.',
      combat: 'Combat: Equals the total of your own Faction Spellbooks plus the Faction Spellbooks of your opponent in the Battle.',
      abilities: ['The Harbinger (Post-Battle): If Nyarlathotep is in a Battle in which one or more enemy Great Old Ones are Pained or Killed, you receive Power equal to half the cost to Awaken those Great Old Ones. Per enemy Great Old One, you may choose to receive 2 Elder Signs instead of Power. Harbinger takes effect even if Nyarlathotep is Killed or Pained in the Battle himself.'],
    }],
  },
  BG: {
    ability: 'Fertility Cult (Ongoing): You may Summon Monsters as an Unlimited Action.',
    goos: [{
      name: 'Shub-Niggurath',
      awaken: 'How to Awaken Shub-Niggurath (Cost 8): 1) You must have a Controlled Gate, and at least 2 Cultists on the map (they can be in any Area(s)). 2) Pay 8 Power. 3) Remove your 2 Cultists, then place Shub-Niggurath at your Controlled Gate.',
      combat: 'Combat: Equals the total of your Cultists plus your Controlled Gates. If you have The Red Sign, add +1 per Dark Young in play as well.',
      abilities: ['Avatar (Action: Cost 1): Choose an Area and a faction [you may choose your own faction]. Swap the location of Shub-Niggurath and a Monster or Cultist in the Area, chosen by the faction owner.'],
    }],
  },
  YS: {
    ability: 'Feast (Ongoing): During Gather Power, you gain 1 Power for each Area containing both a Desecration Token and one or more of your units.',
    goos: [{
      name: 'The King in Yellow',
      awaken: 'How to Awaken The King In Yellow (Cost 4): 1) You must have a Unit in an Area lacking a Gate. 2) Pay 4 Power. The King appears in that Area.',
      combat: 'Combat: 0',
      abilities: ['Desecrate (Action: Cost 2): If the King is in an Area with no Desecration Token, roll 1 die and compare to your total units in the Area (including the King). On a roll equal or less than your unit total, place a Desecration Token in the Area. If you succeed or fail, place a Monster or Cultist with a cost of 2 or less in the Area.'],
    }, {
      name: 'Hastur',
      awaken: "How to Awaken Hastur (Cost 10): 1) You must have a Controlled Gate and the King in Yellow in the same area. 2) Pay 10 Power. Hastur appears in the King's Area.",
      combat: 'Combat: Equals the current Cost of a Ritual of Annihilation.',
      abilities: ['Vengeance (Post-Battle): If Hastur is involved in a Battle, choose which Combat results are applied to which enemy Unit (e.g. apply a Kill to a particular Great Old One).'],
    }],
  },
};

// Combat lines for Monsters whose Combat is not a plain number.
export const UNIT_COMBAT_TEXT: Partial<Record<string, string>> = {
  Undead: 'Combat: Roll 1 die less than the total Undead in the area. (i.e. 4 undead roll 3 dice in all)',
  Byakhee: 'Combat: Roll 1 die more than the total Byakhee in the area. (i.e. 4 Byakhee roll 5 dice in all)',
  HighPriest: 'Combat: 0 (1 with the Black Goat Spellbook Frenzy: "Your Cultists have a Combat value of 1.")',
  Acolyte: 'Combat: 0 (1 with the Black Goat Spellbook Frenzy: "Your Cultists have a Combat value of 1.")',
};

/** High Priest card (optional rules). */
export const OATH_TEXT = "Unspeakable Oath (Ongoing): At the end of any player's Action (even if it is not your turn), Sacrifice your High Priest (return him to your Pool) and gain 2 Power. This may also be done during the Gather Power and Doom Phases.";
/** Cultists look different in every faction; everything else has one picture. */
export const face = (f: string, t: string) => (t === 'Acolyte' || t === 'HighPriest' ? `${f}-${t}` : t);
