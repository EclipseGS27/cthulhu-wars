import type { FactionId, ReqId, SpellbookId, UnitType } from './data';
import type { AreaId, MapId } from './map';

export type Loc = AreaId | 'pool' | 'captured' | 'submerged';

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
}

export type Side = 'A' | 'D';

export interface BattleState {
  area: AreaId;
  attacker: FactionId;
  defender: FactionId;
  step: 'pre' | 'assign' | 'necro' | 'extraPain' | 'harbinger' | 'retreatOrder' | 'retreat' | 'done';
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
  extraQueue: Side[];
}

export type Prompt =
  | { kind: 'action'; faction: FactionId }
  | { kind: 'chooseSpellbook'; faction: FactionId; req: ReqId }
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
  | { kind: 'chooseCaptive'; faction: FactionId; area: AreaId; captor: FactionId; reason: 'capture' | 'dreams' | 'zingaya' | 'avatar' }
  | { kind: 'necrophagy'; faction: FactionId }
  | { kind: 'extraPain'; faction: FactionId; side: Side; count: number }
  | { kind: 'bloodSacrifice'; faction: FactionId }
  | { kind: 'ghrothPledge'; faction: FactionId; need: number }
  | { kind: 'ghrothAssign'; faction: FactionId; need: number }
  | { kind: 'ghrothPlace'; faction: FactionId }
  | { kind: 'loseAcolytes'; faction: FactionId; count: number }
  | { kind: 'pledge'; faction: FactionId; roll: number; source: FactionId }
  | { kind: 'oath'; faction: FactionId; when: 'gather' | 'lastAction' } // a chance to use Unspeakable Oath before the Phase moves on
  | { kind: 'gameOver'; faction: null };

/** Optional rules chosen at the start. */
export interface Options { highPriests?: boolean; duel?: boolean } // duel: the rulebook's Two-Player Rules

export interface GameState {
  opts?: Options;
  decay?: number; // two-player games: the Decay Marker
  decayPaid?: boolean;
  oathAsked?: boolean; // the end-of-Phase Oath window has been offered
  gather?: Record<string, number>; // Power collected, before the Minimum Power Rule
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
  queue: Prompt[];
  doomRitualQueue: FactionId[];
  doomSpecialsDone: boolean;
  events: { faction: FactionId; req: ReqId }[];
  log: string[];
  winners: FactionId[] | null;
}

