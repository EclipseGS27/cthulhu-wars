import type { FactionId, ReqId, SpellbookId, UnitType } from './data';
import type { AreaId, MapId } from './map';

export type Loc = AreaId | 'pool' | 'captured' | 'submerged'
  | 'slumber' // the Cultist on Sleeper's Cursed Slumber Gate
  | 'sorcery'; // a Serpent Man on an enemy Faction Card (Ancient Sorcery)

export interface Unit { id: string; faction: FactionId; type: UnitType; loc: Loc; capturedBy?: FactionId }
export interface Gate { area: AreaId; controller: string | null } // controller = unit id

export interface FactionState {
  id: FactionId;
  power: number;
  doom: number;
  elderSigns: number[]; // hidden values
  revealed: number; // doom gained from revealed signs (already added to doom)
  spellbooks: SpellbookId[];
  reqsMet: ReqId[];
  awakened: Partial<Record<UnitType, boolean>>; // ever awakened (for Immortal)
  spent?: SpellbookId[]; // once-only Spellbooks already flipped face-down
  hibernating?: boolean; // Windwalker: no more Actions this Phase, keeps its Power
  start?: AreaId; // where the faction set up
}

export type Side = 'A' | 'D';

export interface BattleState {
  area: AreaId;
  attacker: FactionId;
  defender: FactionId;
  step: 'pre' | 'channel' | 'assign' | 'berserk' | 'million' | 'cannibal' | 'necro' | 'extraPain' | 'harbinger' | 'retreatOrder' | 'retreat' | 'done';
  preTurn: Side | 'roll'; // whose pre-battle window is open
  preUsed: Record<FactionId, string[]>;
  exempt: string[];
  absorb: Record<string, number>;
  enemyLosses: Record<FactionId, number>; // kills+devours inflicted BY faction on enemy
  rolls: Partial<Record<Side, number[]>>;
  results: Partial<Record<Side, { kills: number; pains: number }>>; // results suffered by side
  assigned: Partial<Record<Side, boolean>>;
  pained: Partial<Record<Side, string[]>>;
  goosHit: string[]; // enemy GOO ids pained/killed (for Harbinger)
  nyarlIn: boolean;
  retreatQueue: Side[];
  necroGhouls: string[];
  necroDone: boolean;
  extraPain: number;
  mercy?: boolean; // Demand Sacrifice: Kills on Sleeper's Units count as Pains
  slain?: FactionId[]; // factions that had a Unit Killed (Cannibalism)
  berserk?: number; // Gnoph-Keh Killed: the enemy eliminates as many
  eternal?: 'done'; // Rhan Tegoth has had his one result
  favored?: string[]; // Opener of the Way's Units that fought and may still be promoted
  extraQueue: Side[];
}

export type Prompt =
  | { kind: 'action'; faction: FactionId }
  | { kind: 'chooseSpellbook'; faction: FactionId; req: ReqId; due?: boolean } // due: it was set aside before and can wait no longer
  | { kind: 'firstPlayerTie'; faction: FactionId; tied: FactionId[] }
  | { kind: 'direction'; faction: FactionId }
  | { kind: 'ritual'; faction: FactionId }
  | { kind: 'preBattle'; faction: FactionId }
  | { kind: 'chooseVictims'; faction: FactionId; count: number; reason: 'devour' | 'abduct'; source: FactionId }
  | { kind: 'assign'; faction: FactionId; side: Side }
  | { kind: 'harbinger'; faction: FactionId; goo: UnitType; power: number }
  | { kind: 'retreatOrder'; faction: FactionId }
  | { kind: 'retreat'; faction: FactionId; side: Side }
  | { kind: 'surrounded'; faction: FactionId; side: Side }
  | { kind: 'chooseCaptive'; faction: FactionId; area: AreaId; captor: FactionId; reason: 'capture' | 'captureMonster' | 'dreams' | 'zingaya' | 'avatar' }
  | { kind: 'necrophagy'; faction: FactionId }
  | { kind: 'extraPain'; faction: FactionId; side: Side; count: number }
  | { kind: 'bloodSacrifice'; faction: FactionId }
  | { kind: 'ghrothPledge'; faction: FactionId; need: number }
  | { kind: 'ghrothAssign'; faction: FactionId; need: number }
  | { kind: 'ghrothPlace'; faction: FactionId }
  | { kind: 'loseAcolytes'; faction: FactionId; count: number }
  | { kind: 'pledge'; faction: FactionId; roll: number; source: FactionId }
  | { kind: 'oath'; faction: FactionId; when: 'gather' | 'lastAction' } // a chance to use Unspeakable Oath before the Phase moves on
  | { kind: 'setup'; faction: FactionId; areas: AreaId[] } // choose where to start
  | { kind: 'ascend'; faction: FactionId } // Dragon Ascending, before the First Player is decided
  | { kind: 'channel'; faction: FactionId; misses: number }
  | { kind: 'curseSplit'; faction: FactionId; victims: FactionId[] }
  | { kind: 'curseSuffer'; faction: FactionId; kills: number; pains: number }
  | { kind: 'curseRetreat'; faction: FactionId; units: string[] }
  | { kind: 'promote'; faction: FactionId }
  | { kind: 'nexus'; faction: FactionId; area: AreaId } // Energy Nexus: one Action before the Battle
  | { kind: 'demand'; faction: FactionId }
  | { kind: 'deathBelow'; faction: FactionId; unit: UnitType }
  | { kind: 'serpentReturn'; faction: FactionId; unit: string }
  | { kind: 'howl'; faction: FactionId }
  | { kind: 'eternal'; faction: FactionId; result: 'kill' | 'pain' }
  | { kind: 'berserk'; faction: FactionId; count: number }
  | { kind: 'cannibalism'; faction: FactionId }
  | { kind: 'gameOver'; faction: null };

/** Optional rules chosen at the start. */
export interface Options { highPriests?: boolean; duel?: boolean; manual?: boolean; openPicks?: boolean } // duel: the rulebook's Two-Player Rules; manual: a turn ends only when its player says so; openPicks: others may play on while someone chooses a Spellbook

export interface GameState {
  opts?: Options;
  decay?: number; // two-player games: the Decay Marker
  decayPaid?: boolean;
  oathAsked?: boolean; // the end-of-Phase Oath window has been offered
  gather?: Record<string, number>; // Power collected, before the Minimum Power Rule
  gathered?: { turn: number; done: boolean; rows: Partial<Record<FactionId, [string, number][]>> }; // where this turn's Power came from, for the screen
  scored?: { turn: number; gates: Partial<Record<FactionId, number>> }; // Doom scored for Gates this turn
  lastDesecrate?: { area: AreaId; roll: number; target: number; success: boolean };
  lastRoll?: { sequence:number; area:AreaId; attacker:FactionId; defender:FactionId; attack:number[]; defense:number[] };
  rng: number;
  map: MapId;
  diceQueue?: number[];
  seats: FactionId[];
  f: Record<string, FactionState>;
  units: Record<string, Unit>;
  gates: Gate[];
  turn: number;
  phase: 'first' | 'action' | 'doom' | 'over';
  first: FactionId;
  direction: 1 | -1;
  ritual: { track: number[]; pos: number; instantDeath: boolean };
  elderPool: number[];
  current: FactionId | null;
  turnState: { mainDone: boolean; battled: string[]; acted: boolean; ended: boolean; chained: boolean; passion: boolean };
  desecrated: AreaId[];
  ghroth: { need: number; offers: Partial<Record<FactionId, number>>; remaining: FactionId[]; lose: Partial<Record<FactionId, number>> | null } | null;
  thousandFormsUsed: boolean;
  pledges: { roll: number; offers: Partial<Record<FactionId, number>>; remaining: FactionId[] } | null;
  battle: BattleState | null;
  settingUp?: boolean; // factions with a free choice of start are still placing
  iceAge?: AreaId | null; // Windwalker's Ice Age token
  slumber?: { controller: string | null } | null; // the Gate on Sleeper's Faction Card
  sorcery?: Record<string, FactionId>; // Serpent Man id -> whose Unique Ability Sleeper borrows
  curse?: { area: AreaId; dice: number[]; kills: number; pains: number; split: Partial<Record<FactionId, { kills: number; pains: number }>> | null; retreat: string[] } | null;
  nexus?: { attacker: FactionId; defender: FactionId; area: AreaId; saved: GameState['turnState'] } | null; // a declared Battle waiting for Energy Nexus
  deciding?: boolean; // Power is settled, the First Player is not
  ending?: boolean; // the game is over once the last Spellbook has been picked
  queue: Prompt[];
  picks?: { faction: FactionId; req: ReqId }[]; // Spellbooks earned but not chosen yet, while others play on
  doomRitualQueue: FactionId[];
  doomSpecialsDone: boolean;
  events: { faction: FactionId; req: ReqId }[];
  log: string[];
  winners: FactionId[] | null;
}

