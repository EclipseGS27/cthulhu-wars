import type { AreaId, MapId } from './map';

export type FactionId = 'GC' | 'CC' | 'BG' | 'YS' | 'OW' | 'SL' | 'WW';
export type UnitKind = 'cultist' | 'monster' | 'goo';

export type UnitType =
  | 'Acolyte' | 'HighPriest'
  | 'DeepOne' | 'Shoggoth' | 'Starspawn' | 'Cthulhu'
  | 'Nightgaunt' | 'FlyingPolyp' | 'HuntingHorror' | 'Nyarlathotep'
  | 'Ghoul' | 'Fungi' | 'DarkYoung' | 'ShubNiggurath'
  | 'Undead' | 'Byakhee' | 'KingInYellow' | 'Hastur'
  | 'Mutant' | 'Abomination' | 'SpawnOfYog' | 'YogSothoth'
  | 'Wizard' | 'SerpentMan' | 'FormlessSpawn' | 'Tsathoggua'
  | 'Wendigo' | 'GnophKeh' | 'RhanTegoth' | 'Ithaqua';

export interface UnitDef {
  type: UnitType;
  name: string;
  kind: UnitKind;
  count: number;
  cost: number; // summon cost (monsters); awaken cost handled separately for GOOs
  combat: number; // fixed combat; GOOs and group units computed in engine
}

const U = (type: UnitType, name: string, kind: UnitKind, count: number, cost: number, combat: number): UnitDef =>
  ({ type, name, kind, count, cost, combat });

// VERIFY against faction sheets: costs/combat for monsters not printed in the supplied rule text are from the core game.
export const UNIT_DEFS: Record<UnitType, UnitDef> = {
  Acolyte: U('Acolyte', 'Acolyte Cultist', 'cultist', 6, 1, 0),
  HighPriest: U('HighPriest', 'High Priest', 'cultist', 1, 3, 0), // optional expansion, one per Faction
  DeepOne: U('DeepOne', 'Deep One', 'monster', 4, 1, 1),
  Shoggoth: U('Shoggoth', 'Shoggoth', 'monster', 2, 2, 2),
  Starspawn: U('Starspawn', 'Starspawn', 'monster', 2, 3, 3),
  Cthulhu: U('Cthulhu', 'Great Cthulhu', 'goo', 1, 10, 6),
  Nightgaunt: U('Nightgaunt', 'Nightgaunt', 'monster', 3, 1, 0),
  FlyingPolyp: U('FlyingPolyp', 'Flying Polyp', 'monster', 3, 2, 1),
  HuntingHorror: U('HuntingHorror', 'Hunting Horror', 'monster', 2, 3, 2),
  Nyarlathotep: U('Nyarlathotep', 'Nyarlathotep', 'goo', 1, 10, 0),
  Ghoul: U('Ghoul', 'Ghoul', 'monster', 2, 1, 0),
  Fungi: U('Fungi', 'Fungi from Yuggoth', 'monster', 4, 2, 1),
  DarkYoung: U('DarkYoung', 'Dark Young', 'monster', 3, 3, 2),
  ShubNiggurath: U('ShubNiggurath', 'Shub-Niggurath', 'goo', 1, 8, 0),
  Undead: U('Undead', 'Undead', 'monster', 6, 1, 0),
  Byakhee: U('Byakhee', 'Byakhee', 'monster', 4, 2, 0),
  KingInYellow: U('KingInYellow', 'The King in Yellow', 'goo', 1, 4, 0),
  Hastur: U('Hastur', 'Hastur', 'goo', 1, 10, 0),
  Mutant: U('Mutant', 'Mutant', 'monster', 4, 2, 1),
  Abomination: U('Abomination', 'Abomination', 'monster', 3, 3, 2),
  SpawnOfYog: U('SpawnOfYog', 'Spawn of Yog-Sothoth', 'monster', 2, 4, 3),
  YogSothoth: U('YogSothoth', 'Yog-Sothoth', 'goo', 1, 6, 0), // twice the enemy factions' Great Old Ones in play
  Wizard: U('Wizard', 'Wizard', 'monster', 2, 1, 0),
  SerpentMan: U('SerpentMan', 'Serpent Man', 'monster', 3, 2, 1),
  FormlessSpawn: U('FormlessSpawn', 'Formless Spawn', 'monster', 4, 3, 0), // 1 per Formless Spawn and Tsathoggua on the map
  Tsathoggua: U('Tsathoggua', 'Tsathoggua', 'goo', 1, 8, 0), // the opponent's Power, at least 2
  Wendigo: U('Wendigo', 'Wendigo', 'monster', 4, 1, 1),
  GnophKeh: U('GnophKeh', 'Gnoph-Keh', 'monster', 4, 4, 3), // costs as much as there are Gnoph-Keh in the Pool
  RhanTegoth: U('RhanTegoth', 'Rhan Tegoth', 'goo', 1, 6, 3),
  Ithaqua: U('Ithaqua', 'Ithaqua', 'goo', 1, 6, 0), // half the opponent's Doom, rounded up
};

export type SpellbookId =
  | 'Devolve' | 'Absorb' | 'Regenerate' | 'Submerge' | 'Dreams' | 'YhaNthlei'
  | 'Abduct' | 'Invisibility' | 'SeekAndDestroy' | 'Madness' | 'Emissary' | 'ThousandForms'
  | 'Frenzy' | 'Necrophagy' | 'Ghroth' | 'RedSign' | 'BloodSacrifice' | 'ThousandYoung'
  | 'Passion' | 'Zingaya' | 'Shriek' | 'ScreamingDead' | 'HeWhoMustNotBeNamed' | 'ThirdEye'
  | 'DreadCurse' | 'MillionFavoredOnes' | 'TheyBreakThrough' | 'DragonAscending' | 'DragonDescending' | 'ChannelPower'
  | 'EnergyNexus' | 'AncientSorcery' | 'DemandSacrifice' | 'CaptureMonster' | 'Burrow' | 'CursedSlumber'
  | 'Cannibalism' | 'Howl' | 'Berserkergang' | 'ArcticWind' | 'HeraldOfTheOuterGods' | 'IceAge';

export type ReqId =
  // Great Cthulhu
  | 'GC_FirstDoom' | 'GC_StarsAreRight' | 'GC_OceanGates' | 'GC_Kill1' | 'GC_Kill2' | 'GC_Awaken'
  // Crawling Chaos
  | 'CC_Pay4' | 'CC_Pay6' | 'CC_Capture' | 'CC_Gates4Power15' | 'CC_Gates3Power12' | 'CC_Awaken'
  // Black Goat
  | 'BG_Areas4' | 'BG_Areas6' | 'BG_Areas8' | 'BG_Elim2' | 'BG_ShareAll' | 'BG_Awaken'
  // Yellow Sign
  | 'YS_DesecrateEurasia' | 'YS_DesecrateAmericas' | 'YS_DesecrateSouth' | 'YS_Grant3Doom' | 'YS_AwakenKing' | 'YS_AwakenHastur'
  // Opener of the Way
  | 'OW_Gates8' | 'OW_Gates12' | 'OW_EnemyGates' | 'OW_LoseUnit' | 'OW_ShareGoo' | 'OW_Awaken'
  // Sleeper
  | 'SL_Give1' | 'SL_Give3' | 'SL_Drain1' | 'SL_Roll6' | 'SL_Ritual' | 'SL_Awaken'
  // Windwalker
  | 'WW_AwakenRhan' | 'WW_OtherPole' | 'WW_First' | 'WW_RivalSix' | 'WW_AnyTime' | 'WW_AwakenIthaqua';

export interface FactionDef {
  id: FactionId;
  name: string;
  color: string;
  /** One Area, several to choose from (Windwalker's two Glyphs), or null for any unoccupied Area (Opener of the Way). */
  start: Record<MapId, AreaId | AreaId[] | null>;
  units: UnitType[];
  spellbooks: SpellbookId[];
  reqs: { id: ReqId; text: string }[];
  implemented: boolean; // abilities implemented in the engine yet
}

export const FACTIONS: Record<FactionId, FactionDef> = {
  GC: {
    id: 'GC', name: 'Great Cthulhu', color: '#3fa34d', start: { '3p': 'SouthPacific', '4p': 'SouthPacific' }, implemented: true,
    units: ['Acolyte', 'DeepOne', 'Shoggoth', 'Starspawn', 'Cthulhu'],
    spellbooks: ['Devolve', 'Absorb', 'Regenerate', 'Submerge', 'Dreams', 'YhaNthlei'],
    reqs: [
      { id: 'GC_FirstDoom', text: 'In the first Doom phase, receive this Spellbook. Also receive 1 Elder Sign' },
      { id: 'GC_StarsAreRight', text: 'In any Doom phase in which you have 5 faction Spellbooks, receive this Spellbook. Also receive 1 Elder Sign' },
      { id: 'GC_OceanGates', text: 'Control three Gates in Ocean Areas OR four Gates exist in Ocean Areas' },
      { id: 'GC_Kill1', text: 'Kill and/or Devour an enemy Unit in a battle (You may earn both this and the next Spellbook in a single Battle, if you Kill and/or Devour 3 or more Units)' },
      { id: 'GC_Kill2', text: 'Kill and/or Devour two enemy Units in a battle (You may earn both this and the previous Spellbook in a single Battle, if you Kill and/or Devour 3 or more Units)' },
      { id: 'GC_Awaken', text: 'Awaken Cthulhu' },
    ],
  },
  CC: {
    id: 'CC', name: 'Crawling Chaos', color: '#2f6fd6', start: { '3p': 'Asia', '4p': 'SouthAsia' }, implemented: true,
    units: ['Acolyte', 'Nightgaunt', 'FlyingPolyp', 'HuntingHorror', 'Nyarlathotep'],
    spellbooks: ['Abduct', 'Invisibility', 'SeekAndDestroy', 'Madness', 'Emissary', 'ThousandForms'],
    reqs: [
      { id: 'CC_Pay4', text: 'As your Action for a Round, pay 4 Power (You may earn both this and the next Spellbook in a single Action by paying 10 Power)' },
      { id: 'CC_Pay6', text: 'As your Action for a Round, pay 6 Power (You may earn both this and the previous Spellbook in a single Action by paying 10 Power)' },
      { id: 'CC_Capture', text: 'Capture an enemy Cultist' },
      { id: 'CC_Gates4Power15', text: 'Control four Gates OR have 15 Power' },
      { id: 'CC_Gates3Power12', text: 'Control three Gates OR have 12 Power' },
      { id: 'CC_Awaken', text: 'Awaken Nyarlathotep' },
    ],
  },
  BG: {
    id: 'BG', name: 'Black Goat', color: '#c0392b', start: { '3p': 'Africa', '4p': 'WestAfrica' }, implemented: true,
    units: ['Acolyte', 'Ghoul', 'Fungi', 'DarkYoung', 'ShubNiggurath'],
    spellbooks: ['Frenzy', 'Necrophagy', 'Ghroth', 'RedSign', 'BloodSacrifice', 'ThousandYoung'],
    reqs: [
      { id: 'BG_Areas4', text: 'Have units in 4 areas' },
      { id: 'BG_Areas6', text: 'Have units in 6 areas' },
      { id: 'BG_Areas8', text: 'Have units in 8 areas' },
      { id: 'BG_Elim2', text: 'As your Action for a Round, eliminate 2 of your Cultists' },
      { id: 'BG_ShareAll', text: 'Share Areas with all enemies (i.e., both you and the enemy have Units there). Gain 1 Power per enemy player.' },
      { id: 'BG_Awaken', text: 'Awaken Shub-Niggurath' },
    ],
  },
  YS: {
    id: 'YS', name: 'Yellow Sign', color: '#e0b31b', start: { '3p': 'Europe', '4p': 'Europe' }, implemented: true,
    units: ['Acolyte', 'Undead', 'Byakhee', 'KingInYellow', 'Hastur'],
    spellbooks: ['Passion', 'Zingaya', 'Shriek', 'ScreamingDead', 'HeWhoMustNotBeNamed', 'ThirdEye'],
    reqs: [
      { id: 'YS_DesecrateEurasia', text: 'Place a Desecration Token in an Area marked with the Glyph װץװ (in this game: Europe, Scandinavia, Arabia, Asia, North Asia or South Asia)' },
      { id: 'YS_DesecrateAmericas', text: 'Place a Desecration Token in an Area marked with the Glyph Ͻ (in this game: North America or South America)' },
      { id: 'YS_DesecrateSouth', text: 'Place a Desecration Token in an Area marked with the Glyph Ʌ (in this game: Africa, West Africa, East Africa or Australia)' },
      { id: 'YS_Grant3Doom', text: 'As your Action for a Round, select another player. That player gains three Doom points' },
      { id: 'YS_AwakenKing', text: 'Awaken the King in Yellow' },
      { id: 'YS_AwakenHastur', text: 'Awaken Hastur. Also receive 1 Elder Sign' },
    ],
  },
  OW: {
    id: 'OW', name: 'Opener of the Way', color: '#8e44ad', start: { '3p': null, '4p': null }, implemented: true,
    units: ['Acolyte', 'Mutant', 'Abomination', 'SpawnOfYog', 'YogSothoth'],
    spellbooks: ['DreadCurse', 'MillionFavoredOnes', 'TheyBreakThrough', 'DragonAscending', 'DragonDescending', 'ChannelPower'],
    reqs: [
      { id: 'OW_Gates8', text: '8 Gates exist on the map' },
      { id: 'OW_Gates12', text: '12 Gates exist on the map (In a 2-3 player game, only 10 Gates need to be on the Map)' },
      { id: 'OW_EnemyGates', text: 'You have Units in at least 2 Areas containing enemy-controlled Gates' },
      { id: 'OW_LoseUnit', text: 'Lose one of your own Units in Battle' },
      { id: 'OW_ShareGoo', text: 'Your Great Old One is in the same Area with an enemy Great Old One' },
      { id: 'OW_Awaken', text: 'Awaken Yog-Sothoth' },
    ],
  },
  SL: {
    id: 'SL', name: 'Sleeper', color: '#d9791f', start: { '3p': 'NorthAmerica', '4p': 'NorthAmerica' }, implemented: true,
    units: ['Acolyte', 'Wizard', 'SerpentMan', 'FormlessSpawn', 'Tsathoggua'],
    spellbooks: ['EnergyNexus', 'AncientSorcery', 'DemandSacrifice', 'CaptureMonster', 'Burrow', 'CursedSlumber'],
    reqs: [
      { id: 'SL_Give1', text: 'As your Action spend 3 Power. Each other player gains 1 Power' },
      { id: 'SL_Give3', text: 'As your Action spend 3 Power. Select another player. He gains 3 Power' },
      { id: 'SL_Drain1', text: 'As your Action spend 3 Power. Each other player loses 1 Power' },
      { id: 'SL_Roll6', text: 'Roll 6 or more combat dice in a single Battle' },
      { id: 'SL_Ritual', text: 'Perform a Ritual of Annihilation' },
      { id: 'SL_Awaken', text: 'Awaken Tsathoggua' },
    ],
  },
  WW: {
    id: 'WW', name: 'Windwalker', color: '#9fd8ea', start: { '3p': ['ArcticOcean', 'Antarctica'], '4p': ['ArcticOcean', 'Antarctica'] }, implemented: true,
    units: ['Acolyte', 'Wendigo', 'GnophKeh', 'RhanTegoth', 'Ithaqua'],
    spellbooks: ['Cannibalism', 'Howl', 'Berserkergang', 'ArcticWind', 'HeraldOfTheOuterGods', 'IceAge'],
    reqs: [
      { id: 'WW_AwakenRhan', text: 'Awaken Rhan Tegoth' },
      { id: 'WW_OtherPole', text: 'A Gate exists in the area marked with the Windwalker Glyph in which you did not start' },
      { id: 'WW_First', text: 'You are the starting Player' },
      { id: 'WW_RivalSix', text: 'Another Faction has six Faction Spellbooks' },
      { id: 'WW_AnyTime', text: 'Take this spellbook at any time. For each enemy Faction with six Spellbooks, gain 1 Elder Sign, to a maximum of 3 Elder Signs' },
      { id: 'WW_AwakenIthaqua', text: 'Awaken Ithaqua' },
    ],
  },
};

/** Areas printed with the Windwalker Glyph (the poles). */
export const POLES: AreaId[] = ['ArcticOcean', 'Antarctica'];

/** Ritual track for N factions, from the all-player-count track (rows <= N, min 2). */
export function ritualTrack(nFactions: number): number[] {
  const rows: Record<number, number[]> = { 2: [5, 7, 8, 10], 3: [6, 9], 4: [7, 8], 5: [6, 9], 6: [7, 8], 7: [6, 9], 8: [7, 8], 9: [6, 9], 10: [7, 8] };
  const vals: number[] = [];
  for (let r = 2; r <= Math.max(2, nFactions); r++) vals.push(...(rows[r] ?? []));
  return vals.sort((a, b) => a - b);
}

export const ELDER_SIGN_MIX = { 1: 18, 2: 12, 3: 6 } as const;

/** A Spellbook's printed name, for the log and lists. */
export const bookName = (b: SpellbookId): string => b === 'YhaNthlei' ? "Y'ha Nthlei" : b.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/ (And|Of|The|To) /g, (w) => w.toLowerCase());
