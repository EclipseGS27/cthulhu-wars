import { bookName, ELDER_SIGN_MIX, FACTIONS, POLES, ritualTrack, UNIT_DEFS, type FactionId, type ReqId, type SpellbookId, type UnitType } from './data';
import { AREAS, MAPS, isArea, mapForPlayers, within, type AreaId, type MapDef } from './map';
import type { BattleState, FactionState, GameState, Options, Prompt, Side, Unit } from './types';

// ---------------------------------------------------------------- commands

export type Command =
  | { type: 'recruit'; area: AreaId; unit?: 'Acolyte' | 'HighPriest' }
  | { type: 'oath'; use?: boolean } // Unspeakable Oath: sacrifice your High Priest for 2 Power
  | { type: 'summon'; unit: UnitType; area: AreaId; more?: { unit: UnitType; area: AreaId }[] } // more: Black Goat Fertility Cult
  | { type: 'awaken'; unit: UnitType; area: AreaId; sacrifice?: string[] } // sacrifice: Shub-Niggurath's 2 Cultists
  | { type: 'buildGate'; area: AreaId }
  | { type: 'move'; moves: { unit: string; to: AreaId }[] }
  | { type: 'battle'; area: AreaId; enemy: FactionId }
  | { type: 'capture'; area: AreaId; enemy: FactionId }
  | { type: 'controlGate'; area: AreaId; unit?: string } // unit: which Cultist (or Red Sign Dark Young) takes it
  | { type: 'abandonGate'; area: AreaId }
  | { type: 'pass' }
  | { type: 'endTurn' }
  | { type: 'payForSpellbook'; amount: 4 | 6 | 10 }
  | { type: 'submerge'; units: string[] }
  | { type: 'unsubmerge'; area: AreaId }
  | { type: 'dreams'; area: AreaId; enemy: FactionId }
  | { type: 'thousandForms' }
  | { type: 'devolve'; units: string[] } // any time between Actions
  | { type: 'revealElderSigns' } // any time
  | { type: 'chooseSpellbook'; spellbook: SpellbookId }
  | { type: 'chooseFirst'; faction: FactionId }
  | { type: 'direction'; dir: 1 | -1 }
  | { type: 'ritual'; perform: boolean; descend?: boolean } // descend: with Dragon Descending
  | { type: 'devour' }
  | { type: 'absorb'; shoggoth: string; eat: string[] }
  | { type: 'abduct'; nightgaunts: string[] }
  | { type: 'invisibility'; targets: string[] }
  | { type: 'seekAndDestroy'; horrors: string[] }
  | { type: 'preDone' }
  | { type: 'chooseVictims'; units: string[] }
  | { type: 'assign'; results: Record<string, ('kill' | 'pain')[]> }
  | { type: 'harbinger'; choice: 'power' | 'elder' }
  | { type: 'retreatOrder'; first: Side }
  | { type: 'retreat'; dest: Record<string, AreaId> }
  | { type: 'surrendered'; unit: string }
  | { type: 'chooseCaptive'; unit: string }
  | { type: 'pledge'; amount: number }
  // Black Goat
  | { type: 'avatar'; area: AreaId; faction: FactionId }
  | { type: 'ghroth' }
  | { type: 'ghrothPlace'; owner: FactionId; area: AreaId } // Ghroth failed: place one Acolyte of any faction anywhere
  | { type: 'sacrificeTwo'; units: string[] }
  | { type: 'necrophagy'; ghouls: string[] }
  | { type: 'extraPain'; units: string[] }
  | { type: 'bloodSacrifice'; unit: string | null }
  | { type: 'ghrothPledge'; amount: number }
  | { type: 'ghrothAssign'; counts: Partial<Record<FactionId, number>> }
  | { type: 'loseAcolytes'; units: string[] }
  // Yellow Sign
  | { type: 'desecrate'; gain?: UnitType }
  | { type: 'zingaya'; area: AreaId; enemy: FactionId }
  | { type: 'shriek'; byakhee: string[]; to: AreaId }
  | { type: 'screamingDead'; to: AreaId; undead: string[] }
  | { type: 'heWhoMustNotBeNamed'; to: AreaId }
  | { type: 'grantDoom'; faction: FactionId }
  // Starting places
  | { type: 'setup'; area: AreaId }
  // Opener of the Way
  | { type: 'beyondOne'; unit: string; to: AreaId }
  | { type: 'dreadCurse'; area: AreaId }
  | { type: 'curseSplit'; split: Partial<Record<FactionId, { kills: number; pains: number }>> }
  | { type: 'suffer'; kills: string[]; pains: string[] }
  | { type: 'dragonAscending'; faction: FactionId } // any time, once
  | { type: 'channel'; use: boolean }
  | { type: 'promote'; unit: string | null } // null: done promoting
  | { type: 'skip' } // decline an optional prompt
  // Sleeper
  | { type: 'bargain'; which: 'give1' | 'give3' | 'drain1'; faction?: FactionId }
  | { type: 'lethargy' }
  | { type: 'ancientSorcery'; unit: string; faction: FactionId }
  | { type: 'captureMonster'; area: AreaId; enemy: FactionId }
  | { type: 'cursedSlumber'; area: AreaId }
  | { type: 'wakeSlumber'; area: AreaId }
  | { type: 'demand'; choice: 'elder' | 'mercy' }
  | { type: 'placeFree'; area: AreaId } // Death From Below, and the Serpent Man's return
  // Windwalker
  | { type: 'hibernate' }
  | { type: 'iceAge'; area: AreaId }
  | { type: 'takeSpellbook' } // the requirement that may be met at any time
  | { type: 'sacrificeIthaqua' } // two-player games only
  | { type: 'howl'; unit?: string; to?: AreaId } // Windwalker declares it bare; the enemy answers with a Unit and an adjacent Area
  | { type: 'eternal'; pay: boolean }
  | { type: 'berserk'; units: string[] }
  | { type: 'cannibalism'; unit: 'Wendigo' | 'Acolyte' | null };

export type Result = { ok: true; state: GameState } | { ok: false; error: string };

class RuleError extends Error {}
const fail = (msg: string): never => { throw new RuleError(msg); };
const need = (cond: unknown, msg: string): void => { if (!cond) fail(msg); };

// ---------------------------------------------------------------- rng

function rand(s: GameState): number {
  // mulberry32
  let t = (s.rng = (s.rng + 0x6d2b79f5) >>> 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const d6 = (s: GameState) => (s.diceQueue?.length ? s.diceQueue.shift()! : 1 + Math.floor(rand(s) * 6)); // diceQueue: scripted dice (tutorials, tests)

// ---------------------------------------------------------------- setup

export function createGame(seats: FactionId[], seed = 1, opts: Options = {}): GameState {
  need(seats.length >= 2 && new Set(seats).size === seats.length, 'need 2+ distinct factions');
  const s: GameState = {
    opts: { ...opts, duel: !!opts.duel && seats.length === 2 }, decay: 0,
    rng: seed >>> 0, map: opts.duel && seats.length === 2 ? '3p' : mapForPlayers(seats.length), seats: [...seats], f: {}, units: {}, gates: [], turn: 1, phase: 'first',
    first: seats.includes('GC') ? 'GC' : seats.find((x) => x !== 'WW')!, direction: 1, // Windwalker may never start the game as First Player
    ritual: { track: ritualTrack(opts.duel && seats.length === 2 ? 4 : seats.length), pos: 0, instantDeath: false },
    elderPool: [], current: null, turnState: { mainDone: false, battled: [], acted: false, ended: false, chained: false, passion: false },
    desecrated: [], ghroth: null,
    thousandFormsUsed: false, pledges: null, battle: null, queue: [], doomRitualQueue: [], doomSpecialsDone: false,
    events: [], log: [], winners: null,
  };
  for (const [v, n] of Object.entries(ELDER_SIGN_MIX)) for (let i = 0; i < n; i++) s.elderPool.push(Number(v));
  for (let i = s.elderPool.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [s.elderPool[i], s.elderPool[j]] = [s.elderPool[j], s.elderPool[i]]; }
  for (const fid of seats) {
    const start = FACTIONS[fid].start[s.map];
    s.f[fid] = { id: fid, power: 0, doom: 0, elderSigns: [], revealed: 0, spellbooks: [], reqsMet: [], awakened: {} };
    for (const t of unitTypes(s, fid)) for (let i = 0; i < UNIT_DEFS[t].count; i++) {
      const id = `${fid}-${t}-${i + 1}`;
      s.units[id] = { id, faction: fid, type: t, loc: 'pool' };
    }
    if (typeof start === 'string') settle(s, fid, start);
  }
  log(s, `Game created: ${seats.map((x) => FACTIONS[x].name).join(', ')}`);
  // Windwalker picks a pole, then Opener of the Way any Area still empty
  for (const fid of ['WW', 'OW'] as FactionId[]) if (seats.includes(fid)) { s.settingUp = true; push(s, { kind: 'setup', faction: fid, areas: [] }); }
  if (s.settingUp) offerStart(s); else gatherPower(s);
  advance(s);
  return s;
}
/** Six Acolytes and a controlled Gate in the starting Area. */
function settle(s: GameState, fid: FactionId, area: AreaId) {
  for (const u of Object.values(s.units)) if (u.faction === fid && u.type === 'Acolyte') u.loc = area;
  s.gates.push({ area, controller: `${fid}-Acolyte-1` }); s.f[fid].start = area;
}
function offerStart(s: GameState) {
  const p = s.queue[0]; if (p?.kind !== 'setup') return;
  const def = FACTIONS[p.faction].start[s.map];
  p.areas = (Array.isArray(def) ? def : MAPS[s.map].areas).filter((a) => !s.gates.some((g) => g.area === a));
}

// ---------------------------------------------------------------- helpers

const log = (s: GameState, m: string) => { s.log.push(m); };
/** Every kind of Unit a faction owns in this game. */
export const unitTypes = (s: GameState, fid: FactionId): UnitType[] => (s.opts?.highPriests ? ['Acolyte', 'HighPriest', ...FACTIONS[fid].units.slice(1)] : FACTIONS[fid].units);
const duel = (s: GameState) => !!s.opts?.duel;
const rival = (s: GameState, fid: FactionId) => s.seats.find((x) => x !== fid)!;
export const priestOf = (s: GameState, fid: FactionId) => Object.values(s.units).find((u) => u.faction === fid && u.type === 'HighPriest' && (isArea(u.loc) || u.loc === 'slumber' || u.loc === 'submerged')); // on a card he is still in play
export const M = (s: GameState): MapDef => MAPS[s.map];
const F = (s: GameState, id: FactionId): FactionState => s.f[id] ?? fail(`faction ${id} not in game`);
const has = (s: GameState, id: FactionId, b: SpellbookId) => !!s.f[id]?.spellbooks.includes(b);
const kind = (u: Unit) => UNIT_DEFS[u.type].kind;
const onMap = (u: Unit): u is Unit & { loc: AreaId } => isArea(u.loc);
const unitsOf = (s: GameState, fid: FactionId) => Object.values(s.units).filter((u) => u.faction === fid);
/** Only ordinary Move uses Flight. Retreat and spellbooks have separate destinations. */
export function moveTargets(s: GameState, u: Unit): Set<AreaId> {
  if (!onMap(u) || !M(s).areas.includes(u.loc)) return new Set();
  return within(M(s), u.loc, hasAbility(s, u.faction, 'CC') ? 2 : 1);
}
/** A faction's Unique Ability, or Sleeper's loan of it through Ancient Sorcery. */
export const hasAbility = (s: GameState, fid: FactionId, owner: FactionId) => fid === owner || (fid === 'SL' && Object.values(s.sorcery ?? {}).includes(owner));

const mapUnits = (s: GameState, fid?: FactionId) => Object.values(s.units).filter((u) => onMap(u) && (!fid || u.faction === fid));
const unitsIn = (s: GameState, area: AreaId, fid?: FactionId) => mapUnits(s, fid).filter((u) => u.loc === area);
const poolUnit = (s: GameState, fid: FactionId, t: UnitType) => unitsOf(s, fid).find((u) => u.type === t && u.loc === 'pool');
const gateAt = (s: GameState, area: AreaId) => s.gates.find((g) => g.area === area);
const controllerOf = (s: GameState, area: AreaId): FactionId | null => {
  const g = gateAt(s, area); return g?.controller ? s.units[g.controller].faction : null;
};
/** Units that may sit on (create/control) a Gate: Cultists, and Dark Young with The Red Sign. */
const canHoldGate = (s: GameState, u: Unit) => kind(u) === 'cultist' || (u.type === 'DarkYoung' && has(s, u.faction, 'RedSign'));
const controlledGates = (s: GameState, fid: FactionId) => s.gates.filter((g) => g.controller && s.units[g.controller].faction === fid);
const gooInPlay = (s: GameState, fid: FactionId) => unitsOf(s, fid).filter((u) => kind(u) === 'goo' && (onMap(u) || u.loc === 'submerged'));
const inPlay = (s: GameState, fid: FactionId, t: UnitType) => gooInPlay(s, fid).some((u) => u.type === t);
/** The Key and the Gate: Yog-Sothoth counts as a Gate for every purpose except The Beyond One. */
const yogAt = (s: GameState) => mapUnits(s, 'OW').find((u) => u.type === 'YogSothoth');
/** Areas holding a Gate, once per Gate (so an Area with a Gate and Yog-Sothoth appears twice). */
const gateAreas = (s: GameState): AreaId[] => [...s.gates.map((g) => g.area), ...(yogAt(s) ? [yogAt(s)!.loc as AreaId] : [])];
const isGate = (s: GameState, area: AreaId) => gateAreas(s).includes(area);
/** Gates that count for a faction's Power, Doom and Rituals: those it Controls, Yog-Sothoth, and Sleeper's Cursed Slumber Gate. */
export const gateCount = (s: GameState, fid: FactionId) => controlledGates(s, fid).length + (fid === 'OW' && yogAt(s) ? 1 : 0) + (fid === 'SL' && s.slumber?.controller ? 1 : 0);
/** Where a faction may Summon Monsters. */
export const summonSite = (s: GameState, fid: FactionId, area: AreaId) => controllerOf(s, area) === fid || (fid === 'OW' && yogAt(s)?.loc === area) || (has(s, fid, 'TheyBreakThrough') && !!gateAt(s, area));
/** Ice Age: an enemy Action that ends in the token's Area costs 1 more. */
export const iceTax = (s: GameState, fid: FactionId, ends: string[]) => (s.iceAge && fid !== 'WW' && ends.includes(s.iceAge) ? 1 : 0);
export const unspent = (s: GameState, fid: FactionId, b: SpellbookId) => has(s, fid, b) && !s.f[fid].spent?.includes(b);
const U = (s: GameState, id: string): Unit => s.units[id] ?? fail(`no unit ${id}`);
const ritualCost = (s: GameState) => (s.ritual.instantDeath ? 10 : s.ritual.track[s.ritual.pos]);
/** What this faction pays: always 5 with Herald of the Outer Gods. */
export const ritualCostFor = (s: GameState, fid: FactionId) => (has(s, fid, 'HeraldOfTheOuterGods') ? 5 : ritualCost(s));

function releaseGate(s: GameState, unitId: string) {
  for (const g of s.gates) if (g.controller === unitId) g.controller = null;
  if (s.slumber?.controller === unitId) s.slumber.controller = null;
}
function placeUnit(s: GameState, u: Unit, loc: Unit['loc']) {
  if (u.loc !== loc) releaseGate(s, u.id);
  u.loc = loc;
  if (loc !== 'captured') delete u.capturedBy;
}
/** Return a Unit to its Pool. In two-player games the enemy gains Doom equal to its cost, unless it is only being replaced. */
function eliminate(s: GameState, u: Unit, replaced = false) {
  placeUnit(s, u, 'pool'); if (replaced) return;
  if (s.battle && u.faction === 'OW') s.events.push({ faction: 'OW', req: 'OW_LoseUnit' });
  bounty(s, u);
}
/** Two-Player Rules: a lost Unit's (average) Power cost; half of it, rounded up, if the Unit escaped death. */
function bounty(s: GameState, u: Unit, escaped = false) {
  if (!duel(s)) return;
  const cost = u.type === 'Cthulhu' ? 7 : u.type === 'GnophKeh' ? 3 : UNIT_DEFS[u.type].cost, n = escaped ? Math.ceil((u.type === 'Cthulhu' ? 4 : cost) / 2) : cost, e = rival(s, u.faction);
  F(s, e).doom += n; log(s, `${FACTIONS[e].name} gains ${n} Doom for ${UNIT_DEFS[u.type].name}`);
}

function gainElder(s: GameState, fid: FactionId, n = 1) {
  for (let i = 0; i < n; i++) {
    const v = s.elderPool.pop();
    if (v === undefined) F(s, fid).doom += 1; else F(s, fid).elderSigns.push(v);
  }
  log(s, `${FACTIONS[fid].name} gains ${n} Elder Sign${n > 1 ? 's' : ''}`);
}

function order(s: GameState): FactionId[] {
  const i = s.seats.indexOf(s.first), n = s.seats.length;
  return Array.from({ length: n }, (_, k) => s.seats[(((i + k * s.direction) % n) + n) % n]);
}

const top = (s: GameState): Prompt | undefined => s.queue[0];
const push = (s: GameState, p: Prompt) => { s.queue.push(p); };
const pushFront = (s: GameState, p: Prompt) => { s.queue.unshift(p); };

// ---------------------------------------------------------------- combat

export function combatOf(s: GameState, fid: FactionId, area: AreaId, opponent: FactionId, exempt: string[] = [], absorb: Record<string, number> = {}): number {
  const us = unitsIn(s, area, fid).filter((u) => !exempt.includes(u.id));
  let total = 0;
  const n = (t: UnitType) => us.filter((u) => u.type === t).length;
  for (const u of us) {
    switch (u.type) {
      case 'Acolyte': case 'HighPriest': total += has(s, fid, 'Frenzy') ? 1 : 0; break;
      case 'Undead': case 'Byakhee': break; // group-based below
      case 'Nyarlathotep': total += F(s, fid).spellbooks.length + F(s, opponent).spellbooks.length; break;
      case 'ShubNiggurath':
        total += mapUnits(s, fid).filter((x) => kind(x) === 'cultist').length + gateCount(s, fid)
          + (has(s, fid, 'RedSign') ? mapUnits(s, fid).filter((x) => x.type === 'DarkYoung').length : 0);
        break;
      case 'Hastur': total += ritualCost(s); break;
      case 'YogSothoth': total += duel(s) ? 4 : 2 * s.seats.filter((x) => x !== fid).reduce((k, x) => k + gooInPlay(s, x).length, 0); break;
      case 'FormlessSpawn': total += mapUnits(s, fid).filter((x) => x.type === 'FormlessSpawn' || x.type === 'Tsathoggua').length; break;
      case 'Tsathoggua': total += Math.max(2, F(s, opponent).power); break;
      case 'Ithaqua': total += Math.ceil(F(s, opponent).doom / 2); break;
      default: total += UNIT_DEFS[u.type].combat + (absorb[u.id] ?? 0);
    }
  }
  if (n('Undead') > 0) total += n('Undead') - 1;
  if (n('Byakhee') > 0) total += n('Byakhee') + 1;
  return total;
}

// ---------------------------------------------------------------- phases

function gatherPower(s: GameState) {
  const abandoned = s.gates.filter((g) => !g.controller).length + (s.slumber && !s.slumber.controller ? 1 : 0);
  s.decay = 0;
  s.gathered = { turn: s.turn, done: false, rows: {} };
  for (const fid of s.seats) {
    const f = F(s, fid), rows: [string, number][] = [];
    const from = (what: string, n: number) => { if (n) rows.push([what, n]); return n; };
    let p = from('Cultists', mapUnits(s, fid).filter((u) => kind(u) === 'cultist').length + (fid === 'SL' && s.slumber?.controller ? 1 : 0)) + from('Gates', 2 * gateCount(s, fid)) + from('Abandoned Gates', abandoned);
    if (f.hibernating) { p += from('Hibernate', f.power); log(s, `Hibernate: ${FACTIONS[fid].name} keeps ${f.power} Power`); } f.hibernating = false;
    const captives = Object.values(s.units).filter((u) => u.loc === 'captured' && u.capturedBy === fid);
    for (const c of captives) placeUnit(s, c, 'pool');
    p += from('Captives', captives.length);
    if (has(s, fid, 'RedSign')) p += from('Red Sign', mapUnits(s, fid).filter((u) => u.type === 'DarkYoung').length);
    if (hasAbility(s, fid, 'YS')) p += from('Feast', s.desecrated.filter((a) => unitsIn(s, a, fid).length > 0).length); // Feast
    if (has(s, fid, 'YhaNthlei') && gooInPlay(s, fid).some((u) => u.type === 'Cthulhu')) {
      p += from("Y'ha Nthlei", s.gates.filter((g) => AREAS[g.area].ocean && g.controller && s.units[g.controller].faction !== fid).length + (yogAt(s) && AREAS[yogAt(s)!.loc as AreaId].ocean ? 1 : 0));
    }
    f.power = p; s.gathered.rows[fid] = rows;
  }
  // Unspeakable Oath may be used in this Phase, before the Minimum Power Rule and the First Player are settled
  s.phase = 'first';
  s.gather = {};
  for (const fid of s.seats) if (priestOf(s, fid)) push(s, { kind: 'oath', faction: fid, when: 'gather' });
}

function finishGather(s: GameState) {
  delete s.gather;
  const max = Math.max(...s.seats.map((x) => F(s, x).power));
  for (const fid of s.seats) {
    const f = F(s, fid), rows = s.gathered?.rows[fid], oath = f.power - (rows?.reduce((a, [, n]) => a + n, 0) ?? f.power), least = Math.ceil(max / 2);
    if (oath > 0) rows!.push(['Unspeakable Oath', oath]);
    if (f.power < least) { rows?.push(['Minimum Power', least - f.power]); f.power = least; }
  }
  if (s.gathered) s.gathered.done = true;
  log(s, `Turn ${s.turn} Gather Power: ${s.seats.map((x) => `${FACTIONS[x].name} ${F(s, x).power}`).join(', ')}`);
  // Dragon Ascending may be used at any time; this is the moment it can also win the First Player token
  if (s.seats.includes('OW') && unspent(s, 'OW', 'DragonAscending') && s.seats.some((x) => F(s, x).power > F(s, 'OW').power)) { s.deciding = true; push(s, { kind: 'ascend', faction: 'OW' }); return; }
  decideFirst(s);
}

function decideFirst(s: GameState) {
  delete s.deciding;
  // Determine First Player
  if (s.turn > 1) {
    const top = Math.max(...s.seats.map((x) => F(s, x).power));
    const tied = s.seats.filter((x) => F(s, x).power === top);
    if (tied.length === 1) s.first = tied[0];
    else { push(s, { kind: 'firstPlayerTie', faction: s.first, tied }); return; }
  }
  askDirection(s);
}

function askDirection(s: GameState) {
  if (s.seats.length >= 3) push(s, { kind: 'direction', faction: s.first });
  else startDoom(s);
}

function startDoom(s: GameState) {
  log(s, `First Player: ${FACTIONS[s.first].name}`);
  if (s.turn === 1) { startAction(s); return; }
  s.phase = 'doom';
  if (s.first === 'WW') s.events.push({ faction: 'WW', req: 'WW_First' });
  s.scored = { turn: s.turn, gates: {} };
  if (!duel(s)) for (const fid of s.seats) F(s, fid).doom += s.scored.gates[fid] = gateCount(s, fid); // two players: no Doom for merely holding Gates
  s.doomRitualQueue = order(s);
  s.doomSpecialsDone = false;
}

function stepDoom(s: GameState) {
  while (s.doomRitualQueue.length) {
    const fid = s.doomRitualQueue.shift()!;
    const away = fid === 'SL' ? Object.keys(s.sorcery ?? {})[0] : undefined;
    if (away) { // Ancient Sorcery ends: 1 Power, and the Serpent Man comes back
      F(s, fid).power += 1; log(s, 'Ancient Sorcery: Sleeper gains 1 Power');
      s.doomRitualQueue.unshift(fid); push(s, { kind: 'serpentReturn', faction: fid, unit: away }); return;
    }
    if (F(s, fid).power + (priestOf(s, fid) ? 2 : 0) >= ritualCostFor(s, fid)) { push(s, { kind: 'ritual', faction: fid }); return; }
  }
  if (!s.doomSpecialsDone) {
    s.doomSpecialsDone = true;
    if (s.seats.includes('GC')) {
      if (s.turn === 2) s.events.push({ faction: 'GC', req: 'GC_FirstDoom' });
      if (F(s, 'GC').spellbooks.length === 5) s.events.push({ faction: 'GC', req: 'GC_StarsAreRight' });
    }
    if (s.seats.includes('BG') && has(s, 'BG', 'BloodSacrifice') && gooInPlay(s, 'BG').some((u) => u.type === 'ShubNiggurath')
      && mapUnits(s, 'BG').some((u) => kind(u) === 'cultist')) push(s, { kind: 'bloodSacrifice', faction: 'BG' });
    if (s.seats.includes('SL') && mapUnits(s, 'SL').length) { // Death From Below
      const low = unitsOf(s, 'SL').filter((u) => u.loc === 'pool' && kind(u) === 'monster').sort((a, b) => UNIT_DEFS[a.type].cost - UNIT_DEFS[b.type].cost)[0];
      if (low) push(s, { kind: 'deathBelow', faction: 'SL', unit: low.type });
    }
    return; // let requirement prompts resolve
  }
  if (s.ritual.instantDeath || s.seats.some((x) => F(s, x).doom >= 30)) { endGame(s); return; }
  startAction(s);
}

function startAction(s: GameState) {
  s.phase = 'action';
  s.current = null;
  s.thousandFormsUsed = false;
  nextActor(s);
}

function nextActor(s: GameState) {
  if (s.current && s.seats.some((x) => F(s, x).doom >= 30)) { if (callIn(s)) return; return endGame(s); } // Doom revealed during the turn that just ended
  const ord = order(s), n = ord.length;
  const idx = s.current ? ord.indexOf(s.current) : -1;
  s.turnState = { mainDone: false, battled: [], acted: false, ended: false, chained: false, passion: false };
  for (let k = 1; k <= n; k++) {
    const cand = ord[(idx + k) % n];
    if (F(s, cand).power > 0 && !F(s, cand).hibernating) {
      s.current = cand;
      if (duel(s) && k === 2) s.decay = (s.decay ?? 0) + 1; // the other player had no Power: Decay grows
      if (duel(s) && s.decay) {
        const f = F(s, cand); f.power = Math.max(0, f.power - s.decay);
        log(s, `Decay ${s.decay}: ${FACTIONS[cand].name} pays ${f.power ? s.decay : 'the last of its'} Power`);
        if (!f.power) continue;
      }
      callIn(s, cand); return;
    }
  }
  if (callIn(s)) return; // the Action Phase is over: everyone chooses now
  // the last Action has been taken: a High Priest can still be sacrificed to act again
  if (!s.oathAsked) {
    s.oathAsked = true;
    const able = ord.filter((x) => priestOf(s, x));
    if (able.length) { for (const x of able) push(s, { kind: 'oath', faction: x, when: 'lastAction' }); return; }
  }
  s.oathAsked = false;
  // everyone is out of Power
  s.current = null;
  s.turn += 1;
  gatherPower(s);
}

function endGame(s: GameState) {
  if (!s.ending && s.seats.includes('WW') && !F(s, 'WW').reqsMet.includes('WW_AnyTime')) { s.ending = true; grant(s, 'WW', 'WW_AnyTime'); return; } // "at any time" includes the very end
  delete s.ending;
  s.phase = 'over';
  for (const fid of s.seats) revealAll(s, fid);
  const eligible = s.seats.filter((x) => F(s, x).spellbooks.length === 6);
  if (!eligible.length) s.winners = [];
  else {
    const best = Math.max(...eligible.map((x) => F(s, x).doom));
    s.winners = eligible.filter((x) => F(s, x).doom === best);
  }
  s.queue = [{ kind: 'gameOver', faction: null }];
  log(s, s.winners.length ? `Game over. Winner: ${s.winners.map((x) => FACTIONS[x].name).join(' & ')}` : 'Game over. Humanity survives; everyone loses.');
}

function revealAll(s: GameState, fid: FactionId) {
  const f = F(s, fid);
  const v = f.elderSigns.reduce((a, b) => a + b, 0);
  if (!v) return;
  f.doom += v; f.revealed += v; f.elderSigns = [];
  log(s, `${FACTIONS[fid].name} reveals Elder Signs worth ${v} Doom`);
}

// ---------------------------------------------------------------- spellbook requirements

function reqMetNow(s: GameState, fid: FactionId, req: ReqId): boolean {
  const f = F(s, fid);
  const gates = gateCount(s, fid);
  switch (req) {
    case 'GC_OceanGates':
      return controlledGates(s, fid).filter((g) => AREAS[g.area].ocean).length >= 3 || gateAreas(s).filter((a) => AREAS[a].ocean).length >= 4;
    case 'CC_Gates4Power15': return gates >= 4 || f.power >= 15;
    case 'CC_Gates3Power12': return gates >= 3 || f.power >= 12;
    case 'BG_Areas4': case 'BG_Areas6': case 'BG_Areas8': {
      const need = Number(req.slice(-1));
      return new Set(mapUnits(s, fid).map((u) => u.loc)).size >= need;
    }
    case 'BG_ShareAll': {
      const mine = new Set(mapUnits(s, fid).map((u) => u.loc));
      return s.seats.filter((x) => x !== fid).every((e) => mapUnits(s, e).some((u) => mine.has(u.loc)));
    }
    case 'OW_Gates8': return gateAreas(s).length >= 8;
    case 'OW_Gates12': return gateAreas(s).length >= (s.seats.length <= 3 ? 10 : 12);
    case 'OW_EnemyGates': return s.gates.filter((g) => g.controller && s.units[g.controller].faction !== fid && unitsIn(s, g.area, fid).length > 0).length >= 2;
    case 'OW_ShareGoo': { const y = yogAt(s); return !!y && mapUnits(s).some((u) => u.faction !== fid && u.loc === y.loc && kind(u) === 'goo'); }
    case 'WW_OtherPole': return POLES.some((a) => a !== f.start && isGate(s, a));
    case 'WW_RivalSix': return s.seats.some((x) => x !== fid && F(s, x).spellbooks.length === 6);
    default: return false; // event-driven
  }
}

function grant(s: GameState, fid: FactionId, req: ReqId) {
  const f = F(s, fid);
  if (f.reqsMet.includes(req)) return;
  f.reqsMet.push(req);
  log(s, `${FACTIONS[fid].name} meets: ${FACTIONS[fid].reqs.find((r) => r.id === req)?.text}`);
  if (req === 'GC_FirstDoom' || req === 'GC_StarsAreRight') gainElder(s, fid);
  if (req === 'BG_ShareAll') { const n = s.seats.length - 1; f.power += n; log(s, `Black Goat gains ${n} Power for sharing Areas with every enemy`); }
  if (req === 'WW_AnyTime') { const n = Math.min(3, s.seats.filter((x) => x !== fid && F(s, x).spellbooks.length === 6).length); if (n) gainElder(s, fid, n); }
  pushFront(s, { kind: 'chooseSpellbook', faction: fid, req });
}
function checkReqs(s: GameState) {
  const evs = s.events; s.events = [];
  for (const e of evs) if (s.seats.includes(e.faction)) grant(s, e.faction, e.req);
  for (const fid of s.seats) for (const r of FACTIONS[fid].reqs) if (!F(s, fid).reqsMet.includes(r.id) && reqMetNow(s, fid, r.id)) grant(s, fid, r.id);
}

// ---------------------------------------------------------------- driver

/** The Thousand Young: Black Goat's Monsters cost 1 less while Shub-Niggurath is in play. */
export const summonCost = (s: GameState, fid: FactionId, t: UnitType) =>
  t === 'GnophKeh' ? unitsOf(s, fid).filter((u) => u.type === t && u.loc === 'pool').length // as many as are left in the Pool
  : Math.max(0, UNIT_DEFS[t].cost - (has(s, fid, 'ThousandYoung') && gooInPlay(s, fid).some((u) => u.type === 'ShubNiggurath') ? 1 : 0));

/** Six Spellbooks allow Unlimited Battle; with two players, either player's six unlock it for both. */
export const unlimitedBattle = (s: GameState, fid: FactionId) => F(s, fid).spellbooks.length === 6 || (duel(s) && s.seats.some((x) => F(s, x).spellbooks.length === 6));

/** Nothing on the map and no Cultist to Recruit: no Action is possible at all. */
export const stranded = (s: GameState, fid: FactionId) => !mapUnits(s, fid).length && !unitsOf(s, fid).some((u) => u.loc === 'submerged' || (u.loc === 'pool' && kind(u) === 'cultist'));

function turnShouldEnd(s: GameState): boolean {
  const fid = s.current!, f = F(s, fid), ts = s.turnState;
  if (ts.ended) return true;
  if (s.opts?.manual && ts.acted) return false; // the player looks it over and ends the turn, or takes it back
  if (f.hibernating || f.power <= 0) return true;
  return ts.mainDone && !moreToDo(s, fid);
}

/** What somebody may do while another player is still choosing a Spellbook: nothing here fights, captures or eliminates, so no Spellbook could have changed it. */
const QUIET = new Set<Command['type']>(['move', 'buildGate', 'recruit', 'summon', 'awaken', 'controlGate', 'abandonGate', 'pass', 'endTurn', 'payForSpellbook', 'submerge', 'unsubmerge', 'hibernate', 'lethargy', 'cursedSlumber', 'wakeSlumber', 'iceAge', 'shriek', 'beyondOne']);
/** Set Spellbook choices aside so that the player whose turn it is can go on. */
function setAside(s: GameState) {
  if (!s.opts?.openPicks || s.phase !== 'action' || !s.current || s.battle || s.nexus || s.curse || s.pledges || s.ghroth || s.ending || s.settingUp) return;
  const waits = (p: Prompt): p is Extract<Prompt, { kind: 'chooseSpellbook' }> => p.kind === 'chooseSpellbook' && p.faction !== s.current && !p.due, rest = s.queue.filter((p) => !waits(p));
  if (rest.length === s.queue.length || rest.some((p) => p.kind !== 'action')) return;
  for (const p of s.queue) if (waits(p)) (s.picks ??= []).push({ faction: p.faction, req: p.req });
  s.queue = rest;
}
/** The choice can wait no longer: before that player's own turn, and before the Phase or the game ends. */
function callIn(s: GameState, fid?: FactionId): boolean {
  const due = (s.picks ?? []).filter((x) => !fid || x.faction === fid); if (!due.length) return false;
  s.picks = s.picks!.filter((x) => !due.includes(x)); if (!s.picks.length) delete s.picks;
  s.queue.unshift(...due.map((x) => ({ kind: 'chooseSpellbook', ...x, due: true }) as Prompt)); return true;
}
/** Everybody still choosing has to choose now. */
export function hurryPicks(state: GameState): GameState { const s = structuredClone(state); callIn(s); return s; }
function takeBook(s: GameState, fid: FactionId, sb: SpellbookId) {
  need(FACTIONS[fid].spellbooks.includes(sb) && !F(s, fid).spellbooks.includes(sb), 'invalid Spellbook');
  F(s, fid).spellbooks.push(sb); log(s, `${FACTIONS[fid].name} takes Spellbook: ${bookName(sb)}`);
}
/** Put back a Spellbook that was chosen while someone else was playing. Nothing has happened since that it could have changed. */
export function putBack(state: GameState, fid: FactionId, sb: SpellbookId, req: ReqId): GameState {
  const s = structuredClone(state), f = F(s, fid); if (!f.spellbooks.includes(sb)) return s;
  f.spellbooks = f.spellbooks.filter((x) => x !== sb); (s.picks ??= []).unshift({ faction: fid, req }); log(s, `${FACTIONS[fid].name} puts ${bookName(sb)} back`); return s;
}
/** The player whose turn it is has acted and can do nothing more with it, not even for free. */
export function spentTurn(s: GameState, fid: FactionId): boolean {
  const p = top(s), ts = s.turnState; if (p?.kind !== 'action' || p.faction !== fid || !(ts.acted || ts.mainDone)) return false;
  return (ts.mainDone || F(s, fid).power <= 0) && !moreToDo(s, fid);
}
/** After the main Action: is an Unlimited Action, or an empty Gate, still there for the taking? */
function moreToDo(s: GameState, fid: FactionId): boolean {
  const f = F(s, fid), ts = s.turnState;
  const canControl = s.gates.some((g) => !g.controller && unitsIn(s, g.area, fid).some((u) => canHoldGate(s, u)));
  const canBattle = f.power > 0 && unlimitedBattle(s, fid) && M(s).areas.some((a) => !ts.battled.includes(a) && battleTargets(s, fid, a).length > 0);
  // Fertility Cult: Black Goat may still Summon after her Action
  const canSummon = hasAbility(s, fid, 'BG') && controlledGates(s, fid).length > 0 && unitsOf(s, fid).some((u) => u.loc === 'pool' && kind(u) === 'monster' && summonCost(s, fid, u.type) <= f.power);
  return canControl || canBattle || canSummon;
}

function advance(s: GameState) {
  for (let guard = 0; guard < 10000; guard++) {
    if (s.phase === 'over') return;
    if (!s.battle && !s.settingUp && (!s.queue.length || top(s)!.kind === 'action')) checkReqs(s);
    setAside(s); if (s.queue.length) return;
    if (s.settingUp) { delete s.settingUp; gatherPower(s); continue; }
    if (s.ending) { endGame(s); return; }
    if (s.battle) { stepBattle(s); continue; }
    if (s.pledges) { stepPledges(s); continue; }
    if (s.ghroth) { stepGhroth(s); continue; }
    if (s.curse) { stepCurse(s); continue; }
    if (s.nexus) { resumeBattle(s); continue; }
    if (s.gather) { finishGather(s); continue; }
    if (s.deciding) { decideFirst(s); continue; }
    if (s.phase === 'doom') { stepDoom(s); continue; }
    if (s.phase === 'action') {
      if (s.current && !turnShouldEnd(s)) { push(s, { kind: 'action', faction: s.current }); return; }
      nextActor(s); continue;
    }
    return; // 'first' phase waits on its prompts
  }
  fail('engine loop guard tripped');
}

// ---------------------------------------------------------------- public API

export function activePrompt(s: GameState): Prompt | undefined { return top(s); }

/** The lists and tables a command cannot do without. */
const PARTS: Partial<Record<Command['type'], string[]>> = {
  move: ['moves'], submerge: ['units'], devolve: ['units'], absorb: ['eat'], abduct: ['nightgaunts'], invisibility: ['targets'], seekAndDestroy: ['horrors'], chooseVictims: ['units'],
  assign: ['results'], retreat: ['dest'], sacrificeTwo: ['units'], necrophagy: ['ghouls'], extraPain: ['units'], ghrothAssign: ['counts'], loseAcolytes: ['units'], shriek: ['byakhee'],
  screamingDead: ['undead'], curseSplit: ['split'], suffer: ['kills', 'pains'], berserk: ['units'],
};
const TABLES = new Set(['results', 'dest', 'counts', 'split']);
/** Commands also arrive over the network, so their shape is checked before the rules ever see them: no missing parts, no Unit named twice, no place or faction that is not in the game. */
function wellFormed(s: GameState, cmd: Command) {
  const bad = 'that command makes no sense', plain = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v), word = (v: unknown) => typeof v === 'string' && v.length <= 40;
  const simple = (v: unknown) => v === null || typeof v === 'boolean' || word(v) || (typeof v === 'number' && Number.isInteger(v) && Math.abs(v) <= 1000);
  need(plain(cmd) && word(cmd.type), bad);
  const lists = Object.hasOwn(PARTS, cmd.type) ? PARTS[cmd.type]! : [], c = cmd as { enemy?: FactionId; area?: AreaId; to?: AreaId } & Record<string, unknown>;
  for (const k of lists) need(c[k] !== undefined, bad);
  if (['beyondOne', 'shriek', 'screamingDead', 'heWhoMustNotBeNamed'].includes(cmd.type)) need(c.to !== undefined, bad);
  for (const [k, v] of Object.entries(cmd) as [string, unknown][]) {
    if (v === undefined) continue;
    if (TABLES.has(k)) need(plain(v) && Object.values(v).every((x) => simple(x) || (Array.isArray(x) && x.length <= 2 && x.every((r) => r === 'kill' || r === 'pain')) || (plain(x) && Object.keys(x).every((n) => n === 'kills' || n === 'pains'))), bad);
    else if (k === 'moves' || k === 'more') {
      need(Array.isArray(v) && v.length <= 60 && v.every((m) => plain(m) && Object.values(m).every(word)), bad);
      if (k === 'moves') need(new Set((v as { unit: string }[]).map((m) => m.unit)).size === (v as unknown[]).length, 'a Unit moves only once per Action');
    } else if (lists.includes(k) || k === 'sacrifice') { need(Array.isArray(v) && v.length <= 60 && v.every(word), bad); need(new Set(v as string[]).size === (v as string[]).length, 'the same Unit is named twice'); }
    else need(simple(v), bad);
  }
  if (['dreams', 'zingaya', 'battle', 'capture', 'captureMonster'].includes(cmd.type)) need(s.seats.includes(c.enemy as FactionId), 'choose an enemy');
  for (const a of [c.area, c.to]) if (a !== undefined) need(M(s).areas.includes(a), 'no such Area');
}

export function apply(state: GameState, fid: FactionId, cmd: Command): Result {
  const s: GameState = structuredClone(state);
  try {
    need(s.phase !== 'over', 'game is over');
    need(s.seats.includes(fid), 'not in game'); wellFormed(s, cmd);
    if (cmd.type === 'revealElderSigns') {
      need(F(s, fid).elderSigns.length > 0, 'you have no Elder Signs to reveal');
      revealAll(s, fid);
      // reaching 30 Doom ends the game when the current player's turn ends (nextActor), or with the Doom Phase
    } else if (cmd.type === 'oath' && top(s)?.kind !== 'oath') {
      need(!s.battle && ['action', 'ritual', 'firstPlayerTie', 'direction', 'bloodSacrifice', 'ascend', 'deathBelow', 'serpentReturn', 'nexus'].includes(top(s)?.kind ?? ''), 'the Oath waits until the end of an Action');
      swear(s, fid);
    } else if (cmd.type === 'dragonAscending') {
      need(!s.settingUp && unspent(s, fid, 'DragonAscending'), 'needs an unused Dragon Ascending');
      need(cmd.faction !== fid && s.seats.includes(cmd.faction), 'choose an enemy');
      need(!s.pledges && !s.ghroth && !['pledge', 'ghrothPledge', 'channel', 'eternal'].includes(top(s)?.kind ?? ''), 'settle the Power being spent first');
      if (top(s)?.kind === 'ascend') s.queue.shift();
      F(s, fid).power = F(s, cmd.faction).power; (F(s, fid).spent ??= []).push('DragonAscending');
      log(s, `Dragon Ascending: ${FACTIONS[fid].name} rises to ${F(s, fid).power} Power, as much as ${FACTIONS[cmd.faction].name}`);
      if (!F(s, fid).power) s.queue = s.queue.filter((p) => p.kind !== 'action' || p.faction !== fid); // nothing left to act with
    } else if (cmd.type === 'takeSpellbook') {
      need(fid === 'WW' && !s.settingUp && !F(s, fid).reqsMet.includes('WW_AnyTime'), 'not available');
      grant(s, fid, 'WW_AnyTime');
    } else if (cmd.type === 'devolve') {
      need(top(s)?.kind === 'action', 'Devolve only between Actions');
      doDevolve(s, fid, cmd.units);
    } else if (cmd.type === 'chooseSpellbook' && s.picks?.some((x) => x.faction === fid)) { // earlier than need be, while someone else plays
      takeBook(s, fid, cmd.spellbook); const i = s.picks.findIndex((x) => x.faction === fid); s.picks.splice(i, 1); if (!s.picks.length) delete s.picks;
    } else {
      if (cmd.type === 'endTurn' && s.opts?.openPicks && s.phase === 'action' && s.current === fid && top(s)?.kind === 'chooseSpellbook' && top(s)!.faction === fid && s.queue.every((x) => x.kind === 'action' || x.kind === 'chooseSpellbook')) {
        for (const x of s.queue) if (x.kind === 'chooseSpellbook') (s.picks ??= []).push({ faction: x.faction, req: x.req }); // hand the turn over and choose while the others play
        s.queue = [{ kind: 'action', faction: fid }];
      }
      const p = top(s);
      need(p && p.faction === fid, 'not your decision');
      const slow = p!.kind === 'action' && s.picks?.find((x) => x.faction !== fid);
      if (slow && !QUIET.has(cmd.type)) fail(`${FACTIONS[slow.faction].name} is still choosing a Spellbook. Wait for that first, or do something without a fight`);
      const ysCultists = s.seats.includes('YS') ? mapUnits(s, 'YS').filter((u) => kind(u) === 'cultist').length : 0;
      handle(s, fid, p!, cmd);
      // Passion: Yellow Sign gains 1 Power when its Cultists are eliminated by an enemy Action (once per Action)
      if (s.seats.includes('YS') && has(s, 'YS', 'Passion') && s.phase === 'action' && !s.turnState.passion && cmd.type !== 'oath'
        && mapUnits(s, 'YS').filter((u) => kind(u) === 'cultist').length < ysCultists) {
        s.turnState.passion = true; F(s, 'YS').power += 1; log(s, 'Passion: Yellow Sign gains 1 Power');
      }
    }
    advance(s);
    return { ok: true, state: s };
  } catch (e) {
    if (e instanceof RuleError) return { ok: false, error: e.message };
    throw e;
  }
}

/** Strip hidden information for a given viewer. */
export function viewFor(s: GameState, viewer: FactionId | null): GameState {
  const v = structuredClone(s);
  v.rng = 0;
  v.elderPool = v.elderPool.map(() => 0);
  for (const f of Object.values(v.f)) if (f.id !== viewer) f.elderSigns = f.elderSigns.map(() => 0);
  return v;
}

// ---------------------------------------------------------------- command handling

function handle(s: GameState, fid: FactionId, p: Prompt, cmd: Command) {
  const f = F(s, fid);
  switch (p.kind) {
    case 'action': return handleAction(s, fid, cmd);
    case 'setup': {
      need(cmd.type === 'setup' && p.areas.includes(cmd.area), 'choose one of the open Areas');
      const area = (cmd as { area: AreaId }).area;
      settle(s, fid, area); s.queue.shift(); offerStart(s);
      log(s, `${FACTIONS[fid].name} starts in ${AREAS[area].name}`);
      return;
    }
    case 'ascend': need(cmd.type === 'skip', 'use Dragon Ascending or decline'); s.queue.shift(); return;
    case 'nexus': {
      if (cmd.type === 'skip') { s.queue.shift(); return; }
      need(originatesIn(s, cmd, p.area), `Energy Nexus: the Action must begin in ${AREAS[p.area].name}`);
      handleAction(s, fid, cmd, true);
      if (cmd.type === 'controlGate' || cmd.type === 'abandonGate') push(s, p); // these come on top of the one Action
      return;
    }
    case 'deathBelow': case 'serpentReturn': {
      if (p.kind === 'deathBelow' && cmd.type === 'skip') { s.queue.shift(); return; }
      need(cmd.type === 'placeFree' && M(s).areas.includes(cmd.area), 'choose an Area');
      const area = (cmd as { area: AreaId }).area;
      if (p.kind === 'deathBelow') {
        need(unitsIn(s, area, fid).length > 0, 'choose an Area with one of your Units');
        placeUnit(s, poolUnit(s, fid, p.unit)!, area); log(s, `Death From Below: a ${UNIT_DEFS[p.unit].name} appears in ${AREAS[area].name}`);
      } else { placeUnit(s, U(s, p.unit), area); delete s.sorcery![p.unit]; log(s, `The Serpent Man returns to ${AREAS[area].name}`); }
      s.queue.shift(); return;
    }
    case 'curseSplit': {
      need(cmd.type === 'curseSplit', 'share out the results');
      const c = s.curse!, split = (cmd as Extract<Command, { type: 'curseSplit' }>).split; let k = 0, n = 0;
      for (const [x, v] of Object.entries(split)) {
        const here = unitsIn(s, c.area, x as FactionId).length;
        need(p.victims.includes(x as FactionId) && Number.isInteger(v!.kills) && Number.isInteger(v!.pains) && v!.kills >= 0 && v!.pains >= 0, 'invalid share');
        need(v!.kills + v!.pains <= here, `${FACTIONS[x as FactionId].name} has only ${here} Unit${here === 1 ? '' : 's'} there`);
        k += v!.kills; n += v!.pains;
      }
      const all = p.victims.reduce((a, x) => a + unitsIn(s, c.area, x).length, 0), kills = Math.min(c.kills, all), pains = Math.min(c.pains, all - kills);
      need(k === kills && n === pains, `share out ${kills} Kill${kills === 1 ? '' : 's'} and ${pains} Pain${pains === 1 ? '' : 's'}`);
      c.split = Object.fromEntries(Object.entries(split).map(([x, v]) => [x, { kills: v!.kills, pains: v!.pains }])); s.queue.shift(); return;
    }
    case 'curseSuffer': {
      need(cmd.type === 'suffer', 'choose who suffers');
      const { kills, pains } = cmd as Extract<Command, { type: 'suffer' }>, ids = [...kills, ...pains];
      need(kills.length === p.kills && pains.length === p.pains && new Set(ids).size === ids.length, `choose ${p.kills} to be Killed and ${p.pains} to be Pained`);
      for (const id of ids) { const u = U(s, id); need(u.faction === fid && u.loc === s.curse!.area, 'your Units in that Area'); }
      for (const id of kills) eliminate(s, s.units[id]);
      s.curse!.retreat.push(...pains); log(s, `Dread Curse: ${FACTIONS[fid].name} suffers ${kills.length} killed, ${pains.length} pained`);
      s.queue.shift(); return;
    }
    case 'curseRetreat': {
      need(cmd.type === 'retreat', 'choose where they flee');
      const dest = (cmd as Extract<Command, { type: 'retreat' }>).dest, ok = M(s).adj[s.curse!.area];
      for (const id of p.units) need(ok.includes(dest[id]), `bad retreat for ${id}`);
      for (const id of p.units) placeUnit(s, s.units[id], dest[id]);
      s.curse!.retreat = []; s.queue.shift(); return;
    }
    case 'chooseSpellbook': {
      need(cmd.type === 'chooseSpellbook', 'choose a Spellbook');
      takeBook(s, fid, (cmd as { spellbook: SpellbookId }).spellbook); s.queue.shift();
      return;
    }
    case 'oath': {
      need(cmd.type === 'oath', 'use the Oath or keep your High Priest');
      s.queue.shift();
      if ((cmd as { use?: boolean }).use !== false) { swear(s, fid); if (p.when === 'lastAction') s.oathAsked = false; }
      return;
    }
    case 'firstPlayerTie': {
      need(cmd.type === 'chooseFirst' && p.tied.includes(cmd.faction), 'choose one of the tied factions');
      s.first = (cmd as { faction: FactionId }).faction; s.queue.shift(); askDirection(s); return;
    }
    case 'direction': {
      need(cmd.type === 'direction', 'choose a direction');
      s.direction = (cmd as { dir: 1 | -1 }).dir === -1 ? -1 : 1; s.queue.shift(); startDoom(s); return;
    }
    case 'ritual': {
      need(cmd.type === 'ritual', 'decide on a Ritual');
      s.queue.shift();
      if ((cmd as { perform: boolean }).perform) performRitual(s, fid, !!(cmd as { descend?: boolean }).descend);
      return;
    }
    case 'pledge': {
      need(cmd.type === 'pledge', 'make a pledge');
      const pl = s.pledges!; const amt = (cmd as { amount: number }).amount;
      const sofar = Object.values(pl.offers).reduce((a, b) => a + (b ?? 0), 0);
      need(Number.isInteger(amt) && amt >= 0 && amt <= f.power && amt <= pl.roll - sofar, 'invalid pledge');
      pl.offers[fid] = amt; s.queue.shift(); return;
    }
    case 'chooseCaptive': return handleCaptive(s, fid, p, cmd);
    case 'ghrothPlace': {
      need(cmd.type === 'ghrothPlace', 'place an Acolyte');
      const c = cmd as { owner: FactionId; area: AreaId };
      need(s.seats.includes(c.owner) && M(s).areas.includes(c.area), 'pick a faction and an Area');
      const u = poolUnit(s, c.owner, 'Acolyte') ?? fail('that faction has no Acolyte in its pool');
      s.queue.shift(); placeUnit(s, u, c.area);
      log(s, `Ghroth fails: an Acolyte of ${FACTIONS[c.owner].name} appears in ${AREAS[c.area].name}`);
      return;
    }
    case 'bloodSacrifice': {
      need(cmd.type === 'bloodSacrifice', 'choose a Cultist or none');
      const id = (cmd as { unit: string | null }).unit;
      s.queue.shift();
      if (id) {
        const u = U(s, id); need(u.faction === fid && kind(u) === 'cultist' && onMap(u), 'your Cultist on the map');
        eliminate(s, u); gainElder(s, fid); log(s, 'Blood Sacrifice');
      }
      return;
    }
    case 'ghrothPledge': {
      need(cmd.type === 'ghrothPledge', 'pledge Cultists');
      const amt = (cmd as { amount: number }).amount;
      need(Number.isInteger(amt) && amt >= 0 && amt <= Math.min(p.need, cultistsOnMap(s, fid)), 'invalid pledge');
      s.ghroth!.offers[fid] = amt; s.queue.shift(); return;
    }
    case 'ghrothAssign': {
      need(cmd.type === 'ghrothAssign', 'assign the remaining losses');
      const g = s.ghroth!, counts = (cmd as { counts: Partial<Record<FactionId, number>> }).counts;
      let total = 0;
      for (const [x, n] of Object.entries(counts)) {
        need(x !== fid && s.seats.includes(x as FactionId) && Number.isInteger(n) && n! >= 0, 'invalid assignment');
        need((g.lose![x as FactionId] ?? 0) + n! <= cultistsOnMap(s, x as FactionId), 'they do not have that many Cultists');
        total += n!;
      }
      need(total === p.need, `assign exactly ${p.need}`);
      for (const [x, n] of Object.entries(counts)) g.lose![x as FactionId] = (g.lose![x as FactionId] ?? 0) + n!;
      s.queue.shift(); return;
    }
    case 'loseAcolytes': {
      need(cmd.type === 'loseAcolytes', 'choose Cultists to lose');
      const ids = (cmd as { units: string[] }).units;
      need(ids.length === p.count && new Set(ids).size === p.count, `choose ${p.count}`);
      for (const id of ids) { const u = U(s, id); need(u.faction === fid && kind(u) === 'cultist' && (onMap(u) || u.loc === 'slumber'), 'your Cultists on the map'); }
      for (const id of ids) eliminate(s, s.units[id]);
      log(s, `Ghroth: ${FACTIONS[fid].name} loses ${ids.length} Cultist${ids.length === 1 ? '' : 's'}`);
      s.queue.shift(); return;
    }
    default: return handleBattlePrompt(s, fid, p, cmd);
  }
}

/** Unspeakable Oath: the High Priest returns to the Pool and his Faction gains 2 Power. */
function swear(s: GameState, fid: FactionId) {
  const u = priestOf(s, fid) ?? fail('you have no High Priest on the map');
  eliminate(s, u); F(s, fid).power += 2;
  log(s, `Unspeakable Oath: ${FACTIONS[fid].name} sacrifices its High Priest for 2 Power`);
}

function performRitual(s: GameState, fid: FactionId, descend = false) {
  const f = F(s, fid), cost = ritualCostFor(s, fid);
  if (descend) { need(unspent(s, fid, 'DragonDescending'), 'needs an unused Dragon Descending'); (f.spent ??= []).push('DragonDescending'); }
  need(f.power >= cost, 'not enough Power');
  f.power -= cost;
  if (!s.ritual.instantDeath) {
    if (s.ritual.pos >= s.ritual.track.length - 1) s.ritual.instantDeath = true; else s.ritual.pos += 1;
  }
  const g = gateCount(s, fid) * (descend ? 2 : 1);
  f.doom += g;
  if (fid === 'SL') s.events.push({ faction: 'SL', req: 'SL_Ritual' });
  log(s, `${FACTIONS[fid].name} performs a Ritual of Annihilation (${cost} Power, +${g} Doom${descend ? ', doubled by Dragon Descending' : ''})${s.ritual.instantDeath ? ' - INSTANT DEATH' : ''}`);
  const goos = gooInPlay(s, fid).length;
  if (goos) gainElder(s, fid, goos);
}

function handleAction(s: GameState, fid: FactionId, cmd: Command, nexus = false) {
  const f = F(s, fid), ts = s.turnState;
  need(f.power > 0 || nexus || cmd.type === 'endTurn', 'no Power left: end your turn');
  need(!f.hibernating || cmd.type === 'endTurn', 'Hibernate: no more Actions this Phase');
  const main = () => { need(!ts.mainDone, 'you already took your Action'); ts.mainDone = true; ts.acted = true; };
  /** ends: the Areas this Action finishes in or acts upon, for Ice Age. */
  const pay = (n: number, ...ends: string[]) => { const ice = iceTax(s, fid, ends), t = n + ice; need(f.power >= t, `needs ${t} Power${ice ? ' (1 of it for the Ice Age)' : ''}`); f.power -= t; };
  const done = () => { s.queue.shift(); };

  if ('area' in cmd && cmd.area) need(M(s).areas.includes(cmd.area), 'bad area');
  if ('to' in cmd && cmd.to) need(M(s).areas.includes(cmd.to), 'bad destination');
  switch (cmd.type) {
    case 'pass': need(!duel(s) || stranded(s, fid), 'with two players you may not drop to 0 Power'); f.power = 0; ts.ended = true; log(s, `${FACTIONS[fid].name} passes`); return done();
    case 'endTurn': need(ts.mainDone || ts.chained || ts.battled.length > 0 || ts.acted, 'take an Action first'); ts.ended = true; return done();

    case 'recruit': {
      main();
      const type = cmd.unit ?? 'Acolyte'; need(UNIT_DEFS[type]?.kind === 'cultist', 'recruit a Cultist');
      const c = poolUnit(s, fid, type) ?? fail(type === 'Acolyte' ? 'no Cultists in pool' : 'no High Priest in pool');
      need(isArea(cmd.area), 'bad area');
      need(unitsIn(s, cmd.area, fid).length > 0 || mapUnits(s, fid).length === 0, 'need a Unit in that Area');
      pay(UNIT_DEFS[type].cost, cmd.area); placeUnit(s, c, cmd.area);
      log(s, `${FACTIONS[fid].name} recruits ${type === 'Acolyte' ? 'a Cultist' : 'its High Priest'} in ${AREAS[cmd.area].name}`);
      return done();
    }
    case 'summon': {
      // Fertility Cult (current faction card): Black Goat Summons as an Unlimited Action
      const cult = hasAbility(s, fid, 'BG');
      if (cult && !nexus) { need(f.power > 0, 'no Power'); ts.acted = true; } else main();
      const list = [{ unit: cmd.unit, area: cmd.area }, ...(cmd.more ?? [])];
      need(list.length === 1 || cult, 'only Black Goat summons several Monsters at once');
      pay(0, ...list.map((x) => x.area));
      for (const { unit, area } of list) {
        need(FACTIONS[fid].units.includes(unit) && UNIT_DEFS[unit].kind === 'monster', 'not your Monster');
        need(isArea(area) && summonSite(s, fid, area), has(s, fid, 'TheyBreakThrough') ? 'needs a Gate' : 'need a Gate you control');
        const m = poolUnit(s, fid, unit) ?? fail(`no ${unit} left in pool`);
        pay(summonCost(s, fid, unit)); placeUnit(s, m, area);
        log(s, `${FACTIONS[fid].name} summons ${UNIT_DEFS[unit].name} in ${AREAS[area].name}`);
      }
      return done();
    }
    case 'awaken': {
      main();
      const g = poolUnit(s, fid, cmd.unit) ?? fail('cannot Awaken that');
      need(UNIT_DEFS[cmd.unit].kind === 'goo', 'not a Great Old One');
      let cost = UNIT_DEFS[cmd.unit].cost;
      if (cmd.unit === 'Cthulhu') {
        need(cmd.area === 'SouthPacific' && isGate(s, 'SouthPacific'), 'Cthulhu awakens only at a Gate in the South Pacific');
        if (f.awakened.Cthulhu) cost = 4;
      } else if (cmd.unit === 'Nyarlathotep') {
        need(controllerOf(s, cmd.area) === fid, 'needs a Gate you control');
      } else if (cmd.unit === 'ShubNiggurath') {
        need(controllerOf(s, cmd.area) === fid, 'needs a Gate you control');
        const sac = cmd.sacrifice ?? [];
        need(sac.length === 2 && new Set(sac).size === 2, 'eliminate exactly 2 of your Cultists');
        for (const id of sac) { const u = U(s, id); need(u.faction === fid && kind(u) === 'cultist' && onMap(u), 'sacrifice Cultists on the map'); }
        need(f.power >= cost, `needs ${cost} Power`);
        for (const id of sac) eliminate(s, s.units[id]);
      } else if (cmd.unit === 'KingInYellow') {
        need(!isGate(s, cmd.area) && unitsIn(s, cmd.area, fid).length > 0, 'needs one of your Units in an Area with no Gate');
      } else if (cmd.unit === 'Hastur') {
        need(controllerOf(s, cmd.area) === fid && unitsIn(s, cmd.area, fid).some((u) => u.type === 'KingInYellow'), 'needs a Gate you control with the King in Yellow');
      } else if (cmd.unit === 'YogSothoth') {
        const sp = unitsIn(s, cmd.area, fid).find((u) => u.type === 'SpawnOfYog') ?? fail('needs a Spawn of Yog-Sothoth there');
        need(f.power >= cost, `needs ${cost} Power`); eliminate(s, sp, true);
      } else if (cmd.unit === 'Tsathoggua') {
        need(unitsIn(s, cmd.area, fid).some((u) => u.type === 'FormlessSpawn'), 'needs a Formless Spawn there');
        if (f.awakened.Tsathoggua && hasAbility(s, fid, 'GC')) cost = 4;
      } else if (cmd.unit === 'RhanTegoth') {
        need(POLES.includes(cmd.area), 'Rhan Tegoth appears in the Arctic Ocean or Antarctica');
      } else if (cmd.unit === 'Ithaqua') {
        need(f.awakened.RhanTegoth, 'Rhan Tegoth must have been Awakened first');
        need(POLES.includes(cmd.area) && isGate(s, cmd.area), 'needs a Gate in the Arctic Ocean or Antarctica');
        need(f.power >= cost, `needs ${cost} Power`);
        if (gateAt(s, cmd.area)) s.gates = s.gates.filter((x) => x.area !== cmd.area); else eliminate(s, yogAt(s)!); // replaces the Gate, or Yog-Sothoth when he is the only one
      } else fail('cannot Awaken that');
      pay(cost, cmd.area); placeUnit(s, g, cmd.area); f.awakened[cmd.unit] = true;
      log(s, `${FACTIONS[fid].name} AWAKENS ${UNIT_DEFS[cmd.unit].name} in ${AREAS[cmd.area].name}`);
      if (hasAbility(s, fid, 'GC')) gainElder(s, fid); // Immortal
      if (cmd.unit === 'Hastur') gainElder(s, fid); // YS Spellbook requirement: Awaken Hastur, also gain 1 Elder Sign
      const req: Partial<Record<UnitType, ReqId>> = { Cthulhu: 'GC_Awaken', Nyarlathotep: 'CC_Awaken', ShubNiggurath: 'BG_Awaken', KingInYellow: 'YS_AwakenKing', Hastur: 'YS_AwakenHastur', YogSothoth: 'OW_Awaken', Tsathoggua: 'SL_Awaken', RhanTegoth: 'WW_AwakenRhan', Ithaqua: 'WW_AwakenIthaqua' };
      if (req[cmd.unit]) s.events.push({ faction: fid, req: req[cmd.unit]! });
      return done();
    }
    case 'buildGate': {
      main();
      need(!gateAt(s, cmd.area), 'already a Gate there');
      const c = unitsIn(s, cmd.area, fid).find((u) => canHoldGate(s, u)) ?? fail('need a Cultist there');
      pay(3, cmd.area); s.gates.push({ area: cmd.area, controller: c.id });
      log(s, `${FACTIONS[fid].name} builds a Gate in ${AREAS[cmd.area].name}`);
      return done();
    }
    case 'move': {
      main();
      need(cmd.moves.length > 0, 'move at least one Unit');
      const ids = new Set<string>();
      for (const m of cmd.moves) {
        const u = U(s, m.unit);
        need(u.faction === fid && onMap(u), 'invalid Unit');
        need(!ids.has(u.id), 'a Unit moves once per Action'); ids.add(u.id);
        need(isArea(m.to), 'bad destination');
        need(moveTargets(s, u).has(m.to), `${u.type} cannot reach ${m.to}`);
      }
      // Arctic Wind: Units that start and finish with Ithaqua travel free
      const ith = has(s, fid, 'ArcticWind') ? cmd.moves.find((m) => s.units[m.unit].type === 'Ithaqua') : undefined;
      const paid = cmd.moves.filter((m) => m === ith || !ith || m.to !== ith.to || s.units[m.unit].loc !== s.units[ith.unit].loc).length;
      pay(paid, ...cmd.moves.map((m) => m.to));
      if (has(s, fid, 'Burrow') && paid + iceTax(s, fid, cmd.moves.map((m) => m.to)) >= 2) { f.power += 1; log(s, 'Burrow: Sleeper regains 1 Power'); }
      for (const m of cmd.moves) placeUnit(s, s.units[m.unit], m.to);
      log(s, `${FACTIONS[fid].name} moves ${cmd.moves.map((m) => `${UNIT_DEFS[s.units[m.unit].type].name} to ${AREAS[m.to].name}`).join(', ')}`);
      return done();
    }
    case 'capture': {
      main();
      const mine = unitsIn(s, cmd.area, fid), theirs = unitsIn(s, cmd.area, cmd.enemy);
      need(cmd.enemy !== fid && theirs.some((u) => kind(u) === 'cultist'), 'no enemy Cultist there');
      const myGoo = mine.some((u) => kind(u) === 'goo'), myMon = mine.some((u) => kind(u) === 'monster');
      const thGoo = theirs.some((u) => kind(u) === 'goo'), thMon = theirs.some((u) => kind(u) === 'monster');
      need(myGoo || myMon, 'needs one of your Monsters or your Great Old One there');
      const guard = theirs.find((u) => kind(u) === 'goo') ?? theirs.find((u) => kind(u) === 'monster');
      const ferox = cmd.enemy === 'WW' && inPlay(s, 'WW', 'Ithaqua');
      need(!ferox || myGoo, 'Ferox: while Ithaqua is in play only a Great Old One can capture Windwalker\'s Cultists');
      need((myGoo && !thGoo) || (!ferox && myMon && !thMon && !thGoo), `their ${guard ? UNIT_DEFS[guard.type].name : 'Unit'} protects the Cultists`);
      pay(1, cmd.area); done();
      push(s, { kind: 'chooseCaptive', faction: cmd.enemy, area: cmd.area, captor: fid, reason: 'capture' });
      return;
    }
    case 'dreams': {
      main();
      need(has(s, fid, 'Dreams'), 'needs Dreams');
      need(cmd.enemy !== fid && unitsIn(s, cmd.area, cmd.enemy).some((u) => u.type === 'Acolyte'), 'no enemy Acolyte there');
      need(!!poolUnit(s, fid, 'Acolyte'), 'no Acolyte in your pool');
      pay(2, cmd.area); done(); // Onslaught 3 errata: Dreams costs 2
      push(s, { kind: 'chooseCaptive', faction: cmd.enemy, area: cmd.area, captor: fid, reason: 'dreams' });
      return;
    }
    case 'payForSpellbook': {
      main();
      need(fid === 'CC', 'only Crawling Chaos');
      const want: ReqId[] = cmd.amount === 4 ? ['CC_Pay4'] : cmd.amount === 6 ? ['CC_Pay6'] : cmd.amount === 10 ? ['CC_Pay4', 'CC_Pay6'] : fail('pay 4, 6 or 10');
      need(want.every((r) => !f.reqsMet.includes(r)), 'already earned');
      pay(cmd.amount);
      for (const r of want) s.events.push({ faction: fid, req: r });
      return done();
    }
    case 'submerge': {
      main();
      need(has(s, fid, 'Submerge'), 'needs Submerge');
      const c = unitsOf(s, fid).find((u) => u.type === 'Cthulhu' && onMap(u)) ?? fail('Cthulhu not on the map');
      need(AREAS[c.loc as AreaId].ocean, 'Cthulhu must be in an Ocean Area');
      for (const id of cmd.units) { const u = U(s, id); need(u.faction === fid && u.loc === c.loc && u.id !== c.id, 'Unit must be with Cthulhu'); }
      pay(1);
      for (const id of [c.id, ...cmd.units]) placeUnit(s, s.units[id], 'submerged');
      log(s, `Cthulhu SUBMERGES with ${cmd.units.length} Units`);
      return done();
    }
    case 'unsubmerge': {
      main();
      need(unitsOf(s, fid).some((u) => u.type === 'Cthulhu' && u.loc === 'submerged'), 'Cthulhu is not submerged');
      need(isArea(cmd.area), 'bad area'); pay(0, cmd.area);
      for (const u of unitsOf(s, fid).filter((x) => x.loc === 'submerged')) placeUnit(s, u, cmd.area);
      log(s, `Cthulhu RISES in ${AREAS[cmd.area].name}`);
      return done();
    }
    case 'thousandForms': {
      main();
      need(has(s, fid, 'ThousandForms'), 'needs The Thousand Forms');
      need(gooInPlay(s, fid).some((u) => u.type === 'Nyarlathotep'), 'Nyarlathotep must be in play');
      need(!s.thousandFormsUsed, 'once per Action phase');
      s.thousandFormsUsed = true;
      const die = d6(s), roll = duel(s) ? Math.ceil(die / 2) : die; // two players: halved
      log(s, `Thousand Forms: rolled ${die}${duel(s) ? `, halved to ${roll}` : ''}`);
      s.pledges = { roll, offers: {}, remaining: order(s).filter((x) => x !== fid && F(s, x).power > 0) };
      return done();
    }
    case 'battle': {
      const unlimited = unlimitedBattle(s, fid) && !(ts.chained && !ts.mainDone); // nothing Unlimited fits between two chained Actions
      if (!unlimited) main(); else ts.acted = true;
      need(!ts.battled.includes(cmd.area), 'one Battle per Area per Action');
      need(s.seats.includes(cmd.enemy) && cmd.enemy !== fid && unitsIn(s, cmd.area, cmd.enemy).length > 0, 'no enemy Units there');
      need(combatOf(s, fid, cmd.area, cmd.enemy) >= 1, 'Battle requires at least 1 Combat die in this Area');
      pay(1, cmd.area); ts.battled.push(cmd.area);
      done();
      startBattle(s, fid, cmd.enemy, cmd.area);
      return;
    }
    case 'controlGate': {
      need(!(ts.chained && !ts.mainDone), 'your second Action comes immediately');
      const g = gateAt(s, cmd.area);
      need(g && !g.controller, 'no abandoned Gate there');
      const c = unitsIn(s, cmd.area, fid).find((u) => canHoldGate(s, u) && (!cmd.unit || u.id === cmd.unit)) ?? fail('need a Cultist there');
      g!.controller = c.id;
      log(s, `${FACTIONS[fid].name} takes control of the Gate in ${AREAS[cmd.area].name}`);
      return done();
    }
    case 'abandonGate': {
      need(!(ts.chained && !ts.mainDone), 'your second Action comes immediately');
      need(controllerOf(s, cmd.area) === fid, 'you do not control that Gate');
      gateAt(s, cmd.area)!.controller = null;
      return done();
    }
    // ---------------- Black Goat
    case 'avatar': {
      main();
      const shub = unitsOf(s, fid).find((u) => u.type === 'ShubNiggurath' && onMap(u)) ?? fail('Shub-Niggurath must be on the map');
      need(isArea(cmd.area) && cmd.area !== shub.loc && s.seats.includes(cmd.faction), 'bad target');
      need(unitsIn(s, cmd.area, cmd.faction).some((u) => kind(u) !== 'goo'), 'no Monster or Cultist of that faction there');
      pay(1, cmd.area, shub.loc); done();
      push(s, { kind: 'chooseCaptive', faction: cmd.faction, area: cmd.area, captor: fid, reason: 'avatar' });
      return;
    }
    case 'ghroth': {
      main();
      need(has(s, fid, 'Ghroth'), 'needs Ghroth');
      pay(2); done();
      const fungiAreas = new Set(mapUnits(s, fid).filter((u) => u.type === 'Fungi').map((u) => u.loc)).size;
      const roll = d6(s);
      log(s, `Ghroth: rolled ${roll} vs ${fungiAreas} Area(s) with Fungi`);
      if (roll <= fungiAreas) s.ghroth = { need: duel(s) ? Math.ceil(roll / 2) : roll, offers: {}, remaining: order(s).filter((x) => x !== fid && cultistsOnMap(s, x) > 0), lose: null };
      else if (s.seats.some((x) => poolUnit(s, x, 'Acolyte'))) push(s, { kind: 'ghrothPlace', faction: fid });
      return;
    }
    case 'sacrificeTwo': {
      main();
      need(fid === 'BG' && !f.reqsMet.includes('BG_Elim2'), 'not available');
      need(cmd.units.length === 2 && new Set(cmd.units).size === 2, 'eliminate exactly 2 Cultists');
      for (const id of cmd.units) { const u = U(s, id); need(u.faction === fid && kind(u) === 'cultist' && onMap(u), 'your Cultists on the map'); }
      for (const id of cmd.units) eliminate(s, s.units[id]);
      s.events.push({ faction: fid, req: 'BG_Elim2' });
      return done();
    }
    // ---------------- Yellow Sign
    case 'desecrate': {
      main();
      const king = unitsOf(s, fid).find((u) => u.type === 'KingInYellow' && onMap(u)) ?? fail('the King in Yellow must be on the map');
      const area = king.loc as AreaId;
      need(!s.desecrated.includes(area), 'already Desecrated');
      const thirdEye = has(s, fid, 'ThirdEye') && gooInPlay(s, fid).some((u) => u.type === 'Hastur');
      pay(thirdEye ? 1 : 2, area);
      const roll = d6(s), n = unitsIn(s, area, fid).length;
      s.lastDesecrate = { area, roll, target: n, success: roll <= n && s.desecrated.length < 12 };
      if (s.lastDesecrate.success) {
        s.desecrated.push(area);
        log(s, `The King DESECRATES ${AREAS[area].name} (rolled ${roll} vs ${n})`);
        const groups: [ReqId, AreaId[]][] = [
          ['YS_DesecrateEurasia', ['Europe', 'Asia', 'Scandinavia', 'Arabia', 'NorthAsia', 'SouthAsia']],
          ['YS_DesecrateAmericas', ['NorthAmerica', 'SouthAmerica']],
          ['YS_DesecrateSouth', ['Africa', 'WestAfrica', 'EastAfrica', 'Australia']],
        ];
        for (const [r, as] of groups) if (as.includes(area)) s.events.push({ faction: fid, req: r });
        if (thirdEye) gainElder(s, fid);
      } else log(s, `Desecration of ${AREAS[area].name} fails (rolled ${roll} vs ${n})`);
      const choices = unitsOf(s, fid).filter(u => u.loc === 'pool' && UNIT_DEFS[u.type].cost <= 2);
      if (choices.length || cmd.gain) {
        const free = choices.find(u => u.type === cmd.gain) ?? fail('choose an available Cultist or Monster');
        placeUnit(s, free, area);
      }
      return done();
    }
    case 'zingaya': {
      main();
      need(has(s, fid, 'Zingaya'), 'needs Zingaya');
      need(unitsIn(s, cmd.area, fid).some((u) => u.type === 'Undead'), 'needs an Undead there');
      need(cmd.enemy !== fid && unitsIn(s, cmd.area, cmd.enemy).some((u) => u.type === 'Acolyte'), 'no enemy Acolyte there');
      need(!!poolUnit(s, fid, 'Undead'), 'no Undead in your pool');
      pay(1, cmd.area); done();
      push(s, { kind: 'chooseCaptive', faction: cmd.enemy, area: cmd.area, captor: fid, reason: 'zingaya' });
      return;
    }
    case 'shriek': {
      main();
      need(has(s, fid, 'Shriek') && isArea(cmd.to), 'needs Shriek of the Byakhee');
      need(new Set(cmd.byakhee).size === cmd.byakhee.length, 'each Byakhee moves once');
      need(cmd.byakhee.length > 0, 'choose Byakhee');
      for (const id of cmd.byakhee) { const u = U(s, id); need(u.type === 'Byakhee' && u.faction === fid && onMap(u) && u.loc !== cmd.to, 'invalid Byakhee'); }
      pay(1, cmd.to);
      for (const id of cmd.byakhee) placeUnit(s, s.units[id], cmd.to);
      log(s, `Shriek of the Byakhee: ${cmd.byakhee.length} Byakhee to ${AREAS[cmd.to].name}`);
      return done();
    }
    case 'screamingDead': {
      need(!ts.chained, 'no second chained Action'); main();
      need(has(s, fid, 'ScreamingDead'), 'needs The Screaming Dead');
      const king = unitsOf(s, fid).find((u) => u.type === 'KingInYellow' && onMap(u)) ?? fail('the King must be on the map');
      need(M(s).adj[king.loc as AreaId].includes(cmd.to), 'move to an adjacent Area');
      need(new Set(cmd.undead).size === cmd.undead.length, 'each Undead moves once');
      for (const id of cmd.undead) { const u = U(s, id); need(u.type === 'Undead' && u.faction === fid && u.loc === king.loc, 'Undead must be with the King'); }
      pay(1, cmd.to);
      for (const id of [king.id, ...cmd.undead]) placeUnit(s, s.units[id], cmd.to);
      log(s, `The Screaming Dead march to ${AREAS[cmd.to].name}`);
      ts.chained = true; ts.mainDone = false; // may take a second, different Action
      return done();
    }
    case 'heWhoMustNotBeNamed': {
      need(!ts.chained, 'no second chained Action'); main();
      need(has(s, fid, 'HeWhoMustNotBeNamed'), 'needs He Who Must Not Be Named');
      const h = unitsOf(s, fid).find((u) => u.type === 'Hastur' && onMap(u)) ?? fail('Hastur must be on the map');
      need(h.loc !== cmd.to && isArea(cmd.to) && mapUnits(s).some((u) => u.loc === cmd.to && kind(u) === 'cultist'), 'Hastur goes to an Area with a Cultist');
      pay(1, cmd.to); placeUnit(s, h, cmd.to);
      log(s, `Hastur appears in ${AREAS[cmd.to].name}`);
      ts.chained = true; ts.mainDone = false;
      return done();
    }
    case 'grantDoom': {
      main();
      need(fid === 'YS' && !f.reqsMet.includes('YS_Grant3Doom'), 'not available');
      need(cmd.faction !== fid && s.seats.includes(cmd.faction), 'choose another faction');
      F(s, cmd.faction).doom += 3;
      log(s, `Yellow Sign grants 3 Doom to ${FACTIONS[cmd.faction].name}`);
      s.events.push({ faction: fid, req: 'YS_Grant3Doom' });
      return done();
    }
    // ---------------- Opener of the Way
    case 'beyondOne': {
      main();
      need(hasAbility(s, fid, 'OW'), 'needs The Beyond One');
      const u = U(s, cmd.unit); need(u.faction === fid && onMap(u) && UNIT_DEFS[u.type].cost >= 3, 'choose one of your Units with a Cost of 3 or more');
      const from = u.loc as AreaId, g = gateAt(s, from) ?? fail('there is no Gate in that Area');
      need(!mapUnits(s).some((x) => x.loc === from && x.faction !== fid && kind(x) === 'goo'), 'an enemy Great Old One holds that Gate in place');
      need(cmd.to !== from && !gateAt(s, cmd.to), 'go to an Area without a Gate');
      pay(1, cmd.to);
      const rider = g.controller; placeUnit(s, u, cmd.to); if (rider) placeUnit(s, s.units[rider], cmd.to);
      g.area = cmd.to; g.controller = rider;
      log(s, `The Beyond One: ${UNIT_DEFS[u.type].name} carries the Gate from ${AREAS[from].name} to ${AREAS[cmd.to].name}`);
      return done();
    }
    case 'dreadCurse': {
      main();
      need(has(s, fid, 'DreadCurse'), 'needs Dread Curse of Azathoth');
      const n = mapUnits(s, fid).filter((u) => u.type === 'Abomination' || u.type === 'SpawnOfYog').length;
      need(n > 0, 'needs an Abomination or Spawn of Yog-Sothoth in play');
      need(mapUnits(s).some((u) => u.loc === cmd.area && u.faction !== fid), 'no enemy Units there');
      pay(2, cmd.area);
      const dice = Array.from({ length: duel(s) ? Math.ceil(n / 2) : n }, () => d6(s)); // two players: half the dice
      s.curse = { area: cmd.area, dice, kills: dice.filter((x) => x === 6).length, pains: dice.filter((x) => x === 4 || x === 5).length, split: null, retreat: [] };
      log(s, `Dread Curse of Azathoth on ${AREAS[cmd.area].name}: rolled ${dice.join(', ')}`);
      return done();
    }
    // ---------------- Sleeper
    case 'bargain': {
      main();
      const req: ReqId = cmd.which === 'give1' ? 'SL_Give1' : cmd.which === 'give3' ? 'SL_Give3' : 'SL_Drain1';
      need(fid === 'SL' && !f.reqsMet.includes(req), 'not available');
      if (cmd.which === 'give3') need(cmd.faction && cmd.faction !== fid && s.seats.includes(cmd.faction), 'choose another player');
      pay(3);
      for (const x of s.seats) if (x !== fid) {
        if (cmd.which === 'give1') F(s, x).power += 1; else if (cmd.which === 'drain1') F(s, x).power = Math.max(0, F(s, x).power - 1); else if (x === cmd.faction) F(s, x).power += 3;
      }
      log(s, cmd.which === 'give1' ? 'Sleeper: each other player gains 1 Power' : cmd.which === 'drain1' ? 'Sleeper: each other player loses 1 Power' : `Sleeper: ${FACTIONS[cmd.faction!].name} gains 3 Power`);
      s.events.push({ faction: fid, req });
      return done();
    }
    case 'lethargy': {
      main();
      const t = gooInPlay(s, fid).find((u) => u.type === 'Tsathoggua') ?? fail('Tsathoggua must be in play');
      need(nexus || duel(s) || s.seats.some((x) => x !== fid && F(s, x).power > 0 && !F(s, x).hibernating), 'everyone else is done: take a real Action or pass'); // publisher's FAQ
      pay(0, t.loc); log(s, 'Lethargy: Sleeper does nothing');
      return done();
    }
    case 'ancientSorcery': {
      main();
      need(has(s, fid, 'AncientSorcery'), 'needs Ancient Sorcery');
      const u = U(s, cmd.unit); need(u.faction === fid && u.type === 'SerpentMan' && onMap(u), 'choose a Serpent Man on the map');
      need(cmd.faction !== fid && s.seats.includes(cmd.faction), 'choose an enemy faction');
      pay(1); placeUnit(s, u, 'sorcery'); (s.sorcery ??= {})[u.id] = cmd.faction;
      log(s, `Ancient Sorcery: Sleeper borrows the Unique Ability of ${FACTIONS[cmd.faction].name}`);
      return done();
    }
    case 'captureMonster': {
      main();
      need(has(s, fid, 'CaptureMonster'), 'needs Capture Monster');
      need(unitsIn(s, cmd.area, fid).some((u) => u.type === 'Tsathoggua'), 'Tsathoggua must be there');
      const theirs = unitsIn(s, cmd.area, cmd.enemy), guard = theirs.find((u) => kind(u) === 'goo');
      need(cmd.enemy !== fid && theirs.some((u) => kind(u) === 'monster'), 'no enemy Monster there');
      need(!guard, `their ${guard ? UNIT_DEFS[guard.type].name : ''} protects the Monsters`);
      pay(1, cmd.area); done();
      push(s, { kind: 'chooseCaptive', faction: cmd.enemy, area: cmd.area, captor: fid, reason: 'captureMonster' });
      return;
    }
    case 'cursedSlumber': {
      main();
      need(has(s, fid, 'CursedSlumber'), 'needs Cursed Slumber');
      need(!s.slumber, 'only one Gate may slumber at a time');
      need(controllerOf(s, cmd.area) === fid, 'you do not control that Gate');
      const u = s.units[gateAt(s, cmd.area)!.controller!];
      pay(1); s.gates = s.gates.filter((g) => g.area !== cmd.area); placeUnit(s, u, 'slumber'); s.slumber = { controller: u.id };
      log(s, `Cursed Slumber: the Gate in ${AREAS[cmd.area].name} and its Cultist leave the map`);
      return done();
    }
    case 'wakeSlumber': {
      main();
      need(s.slumber && fid === 'SL', 'no Gate is slumbering'); need(!gateAt(s, cmd.area), 'choose an Area without a Gate');
      pay(1, cmd.area);
      const who = s.slumber!.controller; s.slumber = null; if (who) placeUnit(s, s.units[who], cmd.area);
      s.gates.push({ area: cmd.area, controller: who }); log(s, `Cursed Slumber: the Gate returns in ${AREAS[cmd.area].name}`);
      return done();
    }
    // ---------------- Windwalker
    case 'hibernate': {
      main();
      need(hasAbility(s, fid, 'WW'), 'needs Hibernate');
      const n = Math.min(f.power, s.seats.filter((x) => x !== fid).reduce((k, x) => k + gooInPlay(s, x).length, 0));
      f.power += n; f.hibernating = true; ts.ended = true;
      log(s, `${FACTIONS[fid].name} HIBERNATES with ${f.power} Power (+${n})`);
      return done();
    }
    case 'iceAge': {
      main();
      need(has(s, fid, 'IceAge'), 'needs Ice Age'); need(s.iceAge !== cmd.area, 'the token is already there');
      pay(1); s.iceAge = cmd.area; log(s, `ICE AGE falls on ${AREAS[cmd.area].name}`);
      return done();
    }
    case 'sacrificeIthaqua': {
      main();
      need(fid === 'WW' && duel(s) && !f.reqsMet.includes('WW_RivalSix'), 'only in a two-player game');
      eliminate(s, gooInPlay(s, fid).find((u) => u.type === 'Ithaqua') ?? fail('Ithaqua must be in play'));
      log(s, 'Windwalker sacrifices Ithaqua'); s.events.push({ faction: 'WW', req: 'WW_RivalSix' });
      return done();
    }
    default: fail(`${cmd.type} is not an Action`);
  }
}

/** Energy Nexus: does this Action begin in the Area about to be fought over? */
function originatesIn(s: GameState, cmd: Command, area: AreaId): boolean {
  switch (cmd.type) {
    case 'move': return cmd.moves.every((m) => s.units[m.unit]?.loc === area);
    case 'summon': return cmd.area === area && (cmd.more ?? []).every((x) => x.area === area);
    case 'recruit': case 'awaken': case 'buildGate': case 'battle': case 'capture': case 'captureMonster': case 'cursedSlumber': case 'wakeSlumber': case 'controlGate': case 'abandonGate': return cmd.area === area;
    case 'ancientSorcery': case 'beyondOne': return s.units[cmd.unit]?.loc === area;
    case 'lethargy': case 'bargain': case 'hibernate': return true; // not tied to the map
    default: return false;
  }
}

/** Dread Curse of Azathoth: Opener shares out the results, each victim picks who suffers, Opener picks where the Pained go. No Battle abilities. */
function stepCurse(s: GameState) {
  const c = s.curse!;
  if (!c.split) {
    const victims = s.seats.filter((x) => x !== 'OW' && unitsIn(s, c.area, x).length > 0);
    if (c.kills + c.pains === 0 || !victims.length) { s.curse = null; return; }
    if (victims.length > 1) { push(s, { kind: 'curseSplit', faction: 'OW', victims }); return; }
    const n = unitsIn(s, c.area, victims[0]).length, kills = Math.min(c.kills, n);
    c.split = { [victims[0]]: { kills, pains: Math.min(c.pains, n - kills) } };
  }
  for (const [x, v] of Object.entries(c.split)) {
    delete c.split[x as FactionId];
    if (v!.kills + v!.pains > 0) { push(s, { kind: 'curseSuffer', faction: x as FactionId, ...v! }); return; }
  }
  if (c.retreat.length) { push(s, { kind: 'curseRetreat', faction: 'OW', units: c.retreat }); return; }
  s.curse = null;
}

const cultistsOnMap = (s: GameState, fid: FactionId) => mapUnits(s, fid).filter((u) => kind(u) === 'cultist').length;

function stepGhroth(s: GameState) {
  const g = s.ghroth!;
  const sum = () => Object.values(g.offers).reduce((a, b) => a + (b ?? 0), 0);
  if (!g.lose) {
    const next = g.remaining.shift();
    if (next && sum() < g.need) { push(s, { kind: 'ghrothPledge', faction: next, need: g.need - sum() }); return; }
    g.lose = { ...g.offers };
    const avail = s.seats.filter((x) => x !== 'BG').reduce((a, x) => a + cultistsOnMap(s, x) - (g.offers[x] ?? 0), 0);
    const short = Math.min(g.need - sum(), avail);
    if (short > 0) { push(s, { kind: 'ghrothAssign', faction: 'BG', need: short }); return; }
  }
  for (const [x, n] of Object.entries(g.lose)) {
    if (!n) continue;
    delete g.lose[x as FactionId];
    const k = Math.min(n, cultistsOnMap(s, x as FactionId));
    if (k > 0) { push(s, { kind: 'loseAcolytes', faction: x as FactionId, count: k }); return; }
  }
  s.ghroth = null;
}

function doDevolve(s: GameState, fid: FactionId, ids: string[]) {
  need(has(s, fid, 'Devolve'), 'needs Devolve');
  need(ids.length > 0, 'choose Acolytes');
  for (const id of ids) {
    const u = U(s, id);
    need(u.faction === fid && u.type === 'Acolyte' && onMap(u), 'only your Acolytes on the map');
    const d = poolUnit(s, fid, 'DeepOne') ?? fail('no Deep Ones in pool');
    const area = u.loc;
    eliminate(s, u, true); placeUnit(s, d, area);
  }
  log(s, `Great Cthulhu devolves ${ids.length} Cultist(s)`);
}

function handleCaptive(s: GameState, fid: FactionId, p: Extract<Prompt, { kind: 'chooseCaptive' }>, cmd: Command) {
  need(cmd.type === 'chooseCaptive', 'choose a Cultist');
  const u = U(s, (cmd as { unit: string }).unit);
  const valid = p.reason === 'dreams' || p.reason === 'zingaya' ? u.type === 'Acolyte' : p.reason === 'avatar' ? kind(u) !== 'goo' : kind(u) === (p.reason === 'captureMonster' ? 'monster' : 'cultist');
  need(u.faction === fid && u.loc === p.area && valid, 'invalid Cultist');
  s.queue.shift();
  if (p.reason === 'capture' || p.reason === 'captureMonster') {
    placeUnit(s, u, 'captured'); u.capturedBy = p.captor; bounty(s, u);
    log(s, `${FACTIONS[p.captor].name} captures a ${FACTIONS[fid].name} ${kind(u) === 'cultist' ? 'Cultist' : UNIT_DEFS[u.type].name}`);
    if (p.captor === 'CC') s.events.push({ faction: 'CC', req: 'CC_Capture' });
  } else if (p.reason === 'avatar') {
    const shub = unitsOf(s, p.captor).find((x) => x.type === 'ShubNiggurath' && onMap(x))!;
    const from = shub.loc;
    placeUnit(s, u, from); placeUnit(s, shub, p.area);
    log(s, `Avatar: Shub-Niggurath swaps places with a ${FACTIONS[fid].name} ${UNIT_DEFS[u.type].name}`);
  } else if (p.reason === 'zingaya') {
    eliminate(s, u, true);
    placeUnit(s, poolUnit(s, p.captor, 'Undead')!, p.area);
    log(s, `Zingaya: a ${FACTIONS[fid].name} Acolyte rises as Undead`);
  } else {
    const g = s.gates.find((x) => x.controller === u.id);
    eliminate(s, u, true);
    const mine = poolUnit(s, p.captor, 'Acolyte')!;
    placeUnit(s, mine, p.area);
    if (g) g.controller = mine.id;
    log(s, `Dreams: a ${FACTIONS[fid].name} Acolyte becomes Great Cthulhu's`);
  }
}

function stepPledges(s: GameState) {
  const pl = s.pledges!;
  const next = pl.remaining.shift();
  const sofar = Object.values(pl.offers).reduce((a, b) => a + (b ?? 0), 0);
  if (next && sofar < pl.roll) { push(s, { kind: 'pledge', faction: next, roll: pl.roll, source: 'CC' }); return; }
  if (sofar >= pl.roll) {
    for (const [x, amt] of Object.entries(pl.offers)) F(s, x as FactionId).power -= amt ?? 0;
    log(s, `Thousand Forms: enemies lose ${pl.roll} Power between them`);
  } else {
    F(s, 'CC').power += pl.roll;
    log(s, `Thousand Forms: Crawling Chaos gains ${pl.roll} Power`);
  }
  s.pledges = null;
}

// ---------------------------------------------------------------- battle

export function battleTargets(s: GameState, fid: FactionId, area: AreaId): FactionId[] {
  return s.seats.filter((e) => e !== fid && unitsIn(s, area, e).length > 0 && combatOf(s, fid, area, e) >= 1);
}

function startBattle(s: GameState, a: FactionId, d: FactionId, area: AreaId) {
  // Energy Nexus: just before the Battle, Sleeper may take one Action from this Area. A Battle fought that way cannot open another.
  if (!s.nexus && s.seats.includes('SL') && has(s, 'SL', 'EnergyNexus') && unitsIn(s, area, 'SL').some((u) => u.type === 'Wizard')) {
    s.nexus = { attacker: a, defender: d, area, saved: s.turnState };
    s.turnState = { mainDone: false, battled: [], acted: false, ended: false, chained: false, passion: false };
    log(s, `Energy Nexus: Sleeper may act before the Battle in ${AREAS[area].name}`);
    push(s, { kind: 'nexus', faction: 'SL', area }); return;
  }
  openBattle(s, a, d, area);
}
function resumeBattle(s: GameState) {
  const n = s.nexus!; s.nexus = null; s.turnState = n.saved;
  if (unitsIn(s, n.area, n.attacker).length && unitsIn(s, n.area, n.defender).length) openBattle(s, n.attacker, n.defender, n.area);
  else log(s, `No Battle takes place in ${AREAS[n.area].name}`);
}
function openBattle(s: GameState, a: FactionId, d: FactionId, area: AreaId) {
  s.battle = {
    area, attacker: a, defender: d, step: 'pre', preTurn: 'A', preUsed: { [a]: [], [d]: [] } as unknown as BattleState['preUsed'],
    exempt: [], absorb: {}, enemyLosses: { [a]: 0, [d]: 0 } as unknown as BattleState['enemyLosses'], rolls: {}, results: {}, assigned: {}, pained: {},
    goosHit: [], nyarlIn: false, retreatQueue: [], necroGhouls: [], necroDone: false, extraPain: 0, extraQueue: [],
  };
  log(s, `BATTLE in ${AREAS[area].name}: ${FACTIONS[a].name} attacks ${FACTIONS[d].name}`);
}

const sideFaction = (b: BattleState, side: Side) => (side === 'A' ? b.attacker : b.defender);
const otherSide = (side: Side): Side => (side === 'A' ? 'D' : 'A');
const sideOf = (b: BattleState, fid: FactionId): Side => (fid === b.attacker ? 'A' : 'D');
const inBattle = (s: GameState, b: BattleState, fid: FactionId) => unitsIn(s, b.area, fid).filter((u) => !b.exempt.includes(u.id));

export function preOptions(s: GameState, fid: FactionId): string[] {
  const b = s.battle; if (!b) return [];
  const used = b.preUsed[fid] ?? [];
  const enemy = fid === b.attacker ? b.defender : b.attacker;
  const mine = inBattle(s, b, fid), theirs = inBattle(s, b, enemy);
  const enemyNonGoo = theirs.some((u) => kind(u) !== 'goo');
  const o: string[] = [];
  if (fid === 'GC') {
    if (!used.includes('devour') && mine.some((u) => u.type === 'Cthulhu') && enemyNonGoo) o.push('devour');
    if (!used.includes('absorb') && has(s, fid, 'Absorb') && mine.some((u) => u.type === 'Shoggoth') && mine.filter((u) => kind(u) !== 'goo').length > 1) o.push('absorb');
  }
  if (fid === 'CC') {
    if (!used.includes('abduct') && has(s, fid, 'Abduct') && mine.some((u) => u.type === 'Nightgaunt') && enemyNonGoo) o.push('abduct');
    if (!used.includes('invisibility') && has(s, fid, 'Invisibility') && mine.some((u) => u.type === 'FlyingPolyp')) o.push('invisibility');
    if (!used.includes('seekAndDestroy') && has(s, fid, 'SeekAndDestroy') && mapUnits(s, fid).some((u) => u.type === 'HuntingHorror' && u.loc !== b.area)) o.push('seekAndDestroy');
  }
  if (fid === 'WW' && !used.includes('howl') && has(s, fid, 'Howl') && mine.some((u) => u.type === 'Wendigo') && theirs.length) o.push('howl');
  return o;
}

/** Turn dice into Kills and Pains. Demand Sacrifice may have softened the Kills against Sleeper. */
function tally(b: BattleState) {
  for (const side of ['A', 'D'] as Side[]) {
    const r = b.rolls[side]!, victim = sideFaction(b, otherSide(side)), k = r.filter((x) => x === 6).length, n = r.filter((x) => x === 4 || x === 5).length;
    b.results[otherSide(side)] = b.mercy && victim === 'SL' ? { kills: 0, pains: k + n } : { kills: k, pains: n };
  }
}
function record(s: GameState, b: BattleState) {
  s.lastRoll = { sequence: (s.lastRoll?.sequence ?? 0) + 1, area: b.area, attacker: b.attacker, defender: b.defender, attack: [...b.rolls.A!], defense: [...b.rolls.D!] };
  log(s, `Rolls: ${FACTIONS[b.attacker].name} [${b.rolls.A!.join(',')}] vs ${FACTIONS[b.defender].name} [${b.rolls.D!.join(',')}]`);
}

function stepBattle(s: GameState) {
  const b = s.battle!;
  if (b.step === 'pre') {
    if (b.preTurn !== 'roll') {
      const fid = sideFaction(b, b.preTurn);
      if (fid === 'SL' && !b.preUsed.SL.includes('demand') && has(s, 'SL', 'DemandSacrifice') && inPlay(s, 'SL', 'Tsathoggua') && inBattle(s, b, 'SL').length) {
        b.preUsed.SL.push('demand'); push(s, { kind: 'demand', faction: sideFaction(b, otherSide(b.preTurn)) }); return;
      }
      if (preOptions(s, fid).length) { push(s, { kind: 'preBattle', faction: fid }); return; }
      b.preTurn = b.preTurn === 'A' ? 'D' : 'roll';
      return;
    }
    // roll
    b.nyarlIn = s.seats.includes('CC') && [b.attacker, b.defender].includes('CC') && inBattle(s, b, 'CC').some((u) => u.type === 'Nyarlathotep');
    const empty = !inBattle(s, b, b.attacker).length || !inBattle(s, b, b.defender).length; // a side vanished before the roll: no dice
    for (const side of ['A', 'D'] as Side[]) {
      const fid = sideFaction(b, side), opp = sideFaction(b, otherSide(side));
      b.rolls[side] = Array.from({ length: empty ? 0 : combatOf(s, fid, b.area, opp, b.exempt, b.absorb) }, () => d6(s));
      if (fid === 'SL' && b.rolls[side]!.length >= 6) s.events.push({ faction: 'SL', req: 'SL_Roll6' });
      if (fid === 'OW' && has(s, fid, 'MillionFavoredOnes')) b.favored = inBattle(s, b, fid).filter((u) => PROMOTION[u.type]).map((u) => u.id);
    }
    tally(b); record(s, b);
    b.step = 'channel';
    return;
  }
  if (b.step === 'channel') {
    const side: Side | null = b.attacker === 'OW' ? 'A' : b.defender === 'OW' ? 'D' : null;
    const misses = side ? b.rolls[side]!.filter((x) => x <= 3).length : 0;
    if (misses && has(s, 'OW', 'ChannelPower') && F(s, 'OW').power > 0) { push(s, { kind: 'channel', faction: 'OW', misses }); return; }
    b.step = 'assign';
    return;
  }
  if (b.step === 'assign') {
    for (const side of ['A', 'D'] as Side[]) {
      if (b.assigned[side]) continue;
      const fid = sideFaction(b, side), r = b.results[side]!;
      if (r.kills + r.pains === 0 || inBattle(s, b, fid).length === 0) { b.assigned[side] = true; b.pained[side] = []; continue; }
      push(s, { kind: 'assign', faction: vengeanceBy(s, b, side) ?? fid, side }); return;
    }
    b.step = 'berserk';
    return;
  }
  if (b.step === 'berserk') {
    b.step = 'necro';
    if (b.berserk) {
      const foe = b.attacker === 'WW' ? b.defender : b.attacker, count = Math.min(b.berserk, mapUnits(s, foe).filter((u) => kind(u) !== 'goo').length);
      if (count) push(s, { kind: 'berserk', faction: foe, count });
    }
    return;
  }
  if (b.step === 'necro') {
    b.step = 'extraPain';
    if (s.seats.includes('BG') && has(s, 'BG', 'Necrophagy') && necroCandidates(s, b).length) { push(s, { kind: 'necrophagy', faction: 'BG' }); return; }
    return;
  }
  if (b.step === 'extraPain') {
    while (b.extraPain > 0 && b.extraQueue.length) {
      const side = b.extraQueue.shift()!;
      const n = Math.min(b.extraPain, extraPainCandidates(s, b, side).length);
      if (n > 0) { push(s, { kind: 'extraPain', faction: sideFaction(b, side), side, count: n }); return; }
    }
    b.step = 'harbinger';
    return;
  }
  if (b.step === 'harbinger') {
    if (b.nyarlIn && b.goosHit.length) {
      const id = b.goosHit.shift()!; const g = s.units[id];
      const base = (g.type === 'Cthulhu' || (g.type === 'Tsathoggua' && hasAbility(s, g.faction, 'GC'))) && F(s, g.faction).awakened[g.type] ? 4 : UNIT_DEFS[g.type].cost;
      push(s, { kind: 'harbinger', faction: 'CC', goo: g.type, power: Math.ceil(base / 2) });
      return;
    }
    b.step = 'retreatOrder';
    return;
  }
  if (b.step === 'retreatOrder') {
    const mad = s.seats.find((x) => has(s, x, 'Madness'));
    const both = (b.pained.A?.length ?? 0) > 0 && (b.pained.D?.length ?? 0) > 0;
    b.step = 'retreat';
    if (mad && both) { push(s, { kind: 'retreatOrder', faction: mad }); return; }
    b.retreatQueue = ['A', 'D'];
    return;
  }
  if (b.step === 'retreat') {
    while (b.retreatQueue.length) {
      const side = b.retreatQueue[0];
      const fid = sideFaction(b, side);
      const pained = (b.pained[side] ?? []).filter((id) => s.units[id].loc === b.area);
      if (!pained.length) { b.retreatQueue.shift(); continue; }
      if (!retreatDests(s, b, side).length) {
        const eligible = pained.filter((id) => !(s.units[id].type === 'Nyarlathotep' && has(s, fid, 'Emissary')));
        b.retreatQueue.shift();
        b.pained[side] = [];
        if (eligible.length === 1) { eliminate(s, s.units[eligible[0]]); log(s, `${FACTIONS[fid].name} is surrounded and loses a Unit`); }
        else if (eligible.length > 1) { b.pained[side] = eligible; push(s, { kind: 'surrounded', faction: fid, side }); return; }
        continue;
      }
      const mad = s.seats.find((x) => has(s, x, 'Madness'));
      push(s, { kind: 'retreat', faction: mad ?? fid, side });
      return;
    }
    b.step = 'million';
    return;
  }
  if (b.step === 'million') {
    if (promotable(s).length) { push(s, { kind: 'promote', faction: 'OW' }); return; }
    b.step = 'cannibal';
    return;
  }
  if (b.step === 'cannibal') {
    b.step = 'done';
    if (s.seats.includes('WW') && has(s, 'WW', 'Cannibalism') && b.slain?.some((x) => x !== 'WW') && (poolUnit(s, 'WW', 'Wendigo') || poolUnit(s, 'WW', 'Acolyte'))) push(s, { kind: 'cannibalism', faction: 'WW' });
    return;
  }
  if (b.step === 'done') {
    finishBattle(s);
  }
}

/** The Million Favored Ones: what each survivor becomes. */
const PROMOTION: Partial<Record<UnitType, UnitType>> = { Acolyte: 'Mutant', Mutant: 'Abomination', Abomination: 'SpawnOfYog', SpawnOfYog: 'Mutant' };
export function promotable(s: GameState): Unit[] {
  return (s.battle?.favored ?? []).map((id) => s.units[id]).filter((u) => onMap(u) && !!poolUnit(s, 'OW', PROMOTION[u.type]!));
}

/** Hastur's Vengeance: Yellow Sign assigns results suffered by the enemy side. */
function vengeanceBy(s: GameState, b: BattleState, side: Side): FactionId | null {
  const enemy = sideFaction(b, otherSide(side));
  return enemy === 'YS' && inBattle(s, b, 'YS').some((u) => u.type === 'Hastur') ? 'YS' : null;
}
function necroCandidates(s: GameState, b: BattleState): Unit[] {
  const involved = new Set([b.attacker, b.defender].includes('BG') ? inBattle(s, b, 'BG').map((u) => u.id) : []);
  return mapUnits(s, 'BG').filter((u) => u.type === 'Ghoul' && !involved.has(u.id));
}
export function extraPainCandidates(s: GameState, b: BattleState, side: Side): Unit[] {
  const pained = new Set(b.pained[side] ?? []);
  return inBattle(s, b, sideFaction(b, side)).filter((u) => !pained.has(u.id) && !b.necroGhouls.includes(u.id) && !(u.type === 'RhanTegoth' && b.eternal));
}

function retreatDests(s: GameState, b: BattleState, side: Side): AreaId[] {
  const enemy = sideFaction(b, otherSide(side));
  return M(s).adj[b.area].filter((a) => unitsIn(s, a, enemy).length === 0);
}

function finishBattle(s: GameState) {
  const b = s.battle!;
  if ([b.attacker, b.defender].includes('GC')) {
    const n = b.enemyLosses.GC ?? 0, met = F(s, 'GC').reqsMet;
    const grants: ReqId[] = n >= 3 ? ['GC_Kill1', 'GC_Kill2'] : n === 2 ? [met.includes('GC_Kill2') ? 'GC_Kill1' : 'GC_Kill2'] : n === 1 ? ['GC_Kill1'] : [];
    for (const r of grants) s.events.push({ faction: 'GC', req: r });
  }
  log(s, 'Battle over');
  s.battle = null;
}

function handleBattlePrompt(s: GameState, fid: FactionId, p: Prompt, cmd: Command) {
  const b = s.battle ?? fail('no battle');
  const enemy = fid === b.attacker ? b.defender : b.attacker;
  switch (p.kind) {
    case 'preBattle': {
      const opts = preOptions(s, fid);
      if (cmd.type === 'preDone') { s.queue.shift(); b.preTurn = b.preTurn === 'A' ? 'D' : 'roll'; return; }
      need(opts.includes(cmd.type), `${cmd.type} not available`);
      b.preUsed[fid].push(cmd.type);
      s.queue.shift(); // re-offered by stepBattle while options remain
      if (cmd.type === 'devour') {
        log(s, 'Cthulhu DEVOURS');
        push(s, { kind: 'chooseVictims', faction: enemy, count: 1, reason: 'devour', source: fid });
      } else if (cmd.type === 'absorb') {
        const sh = U(s, cmd.shoggoth);
        need(sh.type === 'Shoggoth' && sh.loc === b.area && sh.faction === fid && !b.exempt.includes(sh.id), 'pick your Shoggoth in the Battle');
        need(cmd.eat.length > 0, 'absorb at least one Unit');
        for (const id of cmd.eat) {
          const u = U(s, id);
          need(u.faction === fid && u.loc === b.area && kind(u) !== 'goo' && u.id !== sh.id && !b.exempt.includes(u.id), 'invalid Unit to absorb');
        }
        for (const id of cmd.eat) eliminate(s, s.units[id]);
        b.absorb[sh.id] = (b.absorb[sh.id] ?? 0) + 3 * cmd.eat.length;
        log(s, `Shoggoth ABSORBS ${cmd.eat.length} Units`);
      } else if (cmd.type === 'abduct') {
        need(cmd.nightgaunts.length > 0, 'choose Nightgaunts');
        for (const id of cmd.nightgaunts) { const u = U(s, id); need(u.type === 'Nightgaunt' && u.faction === fid && u.loc === b.area && !b.exempt.includes(id), 'invalid Nightgaunt'); }
        for (const id of cmd.nightgaunts) eliminate(s, s.units[id]);
        log(s, `${cmd.nightgaunts.length} Nightgaunt(s) ABDUCT`);
        push(s, { kind: 'chooseVictims', faction: enemy, count: cmd.nightgaunts.length, reason: 'abduct', source: fid });
      } else if (cmd.type === 'invisibility') {
        const polyps = inBattle(s, b, fid).filter((u) => u.type === 'FlyingPolyp').length;
        need(cmd.targets.length > 0 && cmd.targets.length <= polyps, `choose up to ${polyps} Units`);
        for (const id of cmd.targets) { const u = U(s, id); need(u.loc === b.area && kind(u) !== 'goo' && [fid, enemy].includes(u.faction) && !b.exempt.includes(id), 'invalid target'); }
        b.exempt.push(...cmd.targets);
        log(s, `Flying Polyps make ${cmd.targets.length} Units INVISIBLE`);
      } else if (cmd.type === 'howl') {
        log(s, 'The Wendigos HOWL'); push(s, { kind: 'howl', faction: enemy });
      } else if (cmd.type === 'seekAndDestroy') {
        for (const id of cmd.horrors) { const u = U(s, id); need(u.type === 'HuntingHorror' && u.faction === fid && onMap(u), 'invalid Hunting Horror'); }
        for (const id of cmd.horrors) placeUnit(s, s.units[id], b.area);
        log(s, `${cmd.horrors.length} Hunting Horror(s) SEEK AND DESTROY`);
      }
      return;
    }
    case 'chooseVictims': {
      need(cmd.type === 'chooseVictims', 'choose Units');
      const pool = inBattle(s, b, fid).filter((u) => kind(u) !== 'goo');
      const n = Math.min(p.count, pool.length);
      const ids = (cmd as { units: string[] }).units;
      need(ids.length === n && new Set(ids).size === n && ids.every((id) => pool.some((u) => u.id === id)), `choose ${n} of your Monsters/Cultists in the Battle`);
      for (const id of ids) eliminate(s, s.units[id]);
      if (p.reason === 'devour') b.enemyLosses[p.source] = (b.enemyLosses[p.source] ?? 0) + n;
      s.queue.shift();
      return;
    }
    case 'demand': {
      need(cmd.type === 'demand', 'choose what Tsathoggua takes');
      s.queue.shift();
      if ((cmd as { choice: string }).choice === 'elder') { log(s, 'Demand Sacrifice'); gainElder(s, 'SL'); }
      else { b.mercy = true; log(s, 'Demand Sacrifice: Kills against Sleeper count as Pains in this Battle'); }
      return;
    }
    case 'howl': {
      need(cmd.type === 'howl', 'choose a Unit to retreat');
      const { unit, to } = cmd as Extract<Command, { type: 'howl' }>, u = U(s, unit ?? '');
      need(inBattle(s, b, fid).some((x) => x.id === u.id), 'one of your Units in the Battle');
      need(to && M(s).adj[b.area].includes(to), 'choose an adjacent Area');
      placeUnit(s, u, to!); log(s, `Howl: ${UNIT_DEFS[u.type].name} flees to ${AREAS[to!].name}`);
      s.queue.shift(); return;
    }
    case 'channel': {
      need(cmd.type === 'channel', 'reroll or keep the dice');
      s.queue.shift();
      if (!(cmd as { use: boolean }).use) { b.step = 'assign'; return; }
      F(s, fid).power -= 1;
      const side = sideOf(b, fid); b.rolls[side] = b.rolls[side]!.map((x) => (x <= 3 ? d6(s) : x));
      log(s, `Channel Power: ${FACTIONS[fid].name} rerolls ${p.misses} missed dice`); tally(b); record(s, b);
      return;
    }
    case 'eternal': {
      need(cmd.type === 'eternal', 'pay for Eternal or accept the result');
      const rhan = inBattle(s, b, fid).find((u) => u.type === 'RhanTegoth')!, side = sideOf(b, fid);
      s.queue.shift();
      if ((cmd as { pay: boolean }).pay) {
        need(F(s, fid).power >= 1, 'needs 1 Power'); F(s, fid).power -= 1;
        log(s, `Eternal: Rhan Tegoth ignores the ${p.result === 'kill' ? 'Kill' : 'Pain'}`); if (p.result === 'kill') bounty(s, rhan, true);
      } else strikeRhan(s, b, side, rhan, p.result);
      return;
    }
    case 'berserk': {
      need(cmd.type === 'berserk', 'choose who is lost to Berserkergang');
      const ids = (cmd as { units: string[] }).units;
      need(ids.length === p.count && new Set(ids).size === p.count, `choose ${p.count}`);
      for (const id of ids) { const u = U(s, id); need(u.faction === fid && onMap(u) && kind(u) !== 'goo', 'one of your Monsters or Cultists'); }
      for (const id of ids) eliminate(s, s.units[id]);
      log(s, `Berserkergang: ${FACTIONS[fid].name} loses ${ids.length} more`); s.queue.shift(); return;
    }
    case 'promote': {
      need(cmd.type === 'promote', 'promote a Unit or finish');
      const id = (cmd as { unit: string | null }).unit; s.queue.shift();
      if (id === null) { b.favored = []; return; }
      const u = promotable(s).find((x) => x.id === id) ?? fail('that Unit cannot be promoted'), area = u.loc as AreaId, was = u.type, into = PROMOTION[was]!;
      eliminate(s, u, true); b.favored = b.favored!.filter((x) => x !== id && onMap(s.units[x])); // one that died in the Battle is not promoted when it is born again
      const born = was === 'SpawnOfYog' ? unitsOf(s, fid).filter((x) => x.type === 'Mutant' && x.loc === 'pool') : [poolUnit(s, fid, into)!];
      for (const x of born) placeUnit(s, x, area);
      log(s, `Million Favored Ones: ${UNIT_DEFS[was].name} becomes ${born.length > 1 ? `${born.length} Mutants` : UNIT_DEFS[into].name}`);
      return;
    }
    case 'cannibalism': {
      need(cmd.type === 'cannibalism', 'choose a Wendigo, an Acolyte or neither');
      const t = (cmd as Extract<Command, { type: 'cannibalism' }>).unit; s.queue.shift();
      if (!t) return;
      need(t === 'Wendigo' || t === 'Acolyte', 'a Wendigo or an Acolyte');
      placeUnit(s, poolUnit(s, fid, t) ?? fail(`no ${t} in your Pool`), b.area); log(s, `Cannibalism: a new ${UNIT_DEFS[t].name} in ${AREAS[b.area].name}`);
      return;
    }
    case 'assign': return handleAssign(s, sideFaction(b, p.side), b, p.side, cmd);
    case 'necrophagy': {
      need(cmd.type === 'necrophagy', 'choose Ghouls (or none)');
      const ids = (cmd as { ghouls: string[] }).ghouls;
      const ok = new Set(necroCandidates(s, b).map((u) => u.id));
      need(ids.every((id) => ok.has(id)) && new Set(ids).size === ids.length, 'invalid Ghoul');
      for (const id of ids) placeUnit(s, s.units[id], b.area);
      b.necroGhouls = ids; b.extraPain = ids.length; b.extraQueue = ['A', 'D'];
      if (ids.length) log(s, `NECROPHAGY: ${ids.length} Ghoul(s) feast`);
      s.queue.shift(); return;
    }
    case 'extraPain': {
      need(cmd.type === 'extraPain', 'choose Units to retreat');
      const ids = (cmd as { units: string[] }).units;
      const ok = new Set(extraPainCandidates(s, b, p.side).map((u) => u.id));
      need(ids.length === p.count && new Set(ids).size === ids.length && ids.every((id) => ok.has(id)), `choose ${p.count} Units`);
      const rhan = ids.map((id) => s.units[id]).find((u) => u.type === 'RhanTegoth');
      b.pained[p.side] = [...(b.pained[p.side] ?? []), ...ids.filter((id) => id !== rhan?.id)];
      s.queue.shift(); if (rhan) hitRhan(s, b, p.side, rhan, 'pain'); return;
    }
    case 'harbinger': {
      need(cmd.type === 'harbinger', 'choose Power or Elder Signs');
      s.queue.shift();
      if ((cmd as { choice: string }).choice === 'elder') gainElder(s, fid, 2);
      else { F(s, fid).power += p.power; log(s, `Harbinger: +${p.power} Power`); }
      return;
    }
    case 'retreatOrder': {
      need(cmd.type === 'retreatOrder', 'choose which side retreats first');
      const first = (cmd as { first: Side }).first === 'D' ? 'D' : 'A';
      b.retreatQueue = [first, otherSide(first)]; s.queue.shift();
      return;
    }
    case 'retreat': {
      need(cmd.type === 'retreat', 'choose retreat destinations');
      const dest = (cmd as { dest: Record<string, AreaId> }).dest;
      const pained = (b.pained[p.side] ?? []).filter((id) => s.units[id].loc === b.area);
      const ok = retreatDests(s, b, p.side);
      for (const id of pained) need(ok.includes(dest[id]), `bad retreat for ${id}`);
      for (const id of pained) placeUnit(s, s.units[id], dest[id]);
      b.retreatQueue.shift(); s.queue.shift();
      return;
    }
    case 'surrounded': {
      need(cmd.type === 'surrendered', 'choose a Unit to lose');
      const id = (cmd as { unit: string }).unit;
      need((b.pained[p.side] ?? []).includes(id), 'choose one of your Pained Units');
      eliminate(s, s.units[id]); b.pained[p.side] = []; s.queue.shift();
      log(s, `${FACTIONS[fid].name} is surrounded and loses a Unit`);
      return;
    }
    default: fail('unexpected prompt');
  }
}

function handleAssign(s: GameState, fid: FactionId /* owner of the units */, b: BattleState, side: Side, cmd: Command) {
  need(cmd.type === 'assign', 'assign Battle results');
  const res = (cmd as { results: Record<string, ('kill' | 'pain')[]> }).results;
  const units = inBattle(s, b, fid);
  const enemy = sideFaction(b, otherSide(side));
  const enemyGoo = inBattle(s, b, enemy).some((u) => kind(u) === 'goo');
  const regen = (u: Unit) => u.type === 'Starspawn' && has(s, fid, 'Regenerate');
  const convertsKill = (u: Unit) => u.type === 'Nyarlathotep' && has(s, fid, 'Emissary') && !enemyGoo;
  const cap = (u: Unit) => (regen(u) ? 2 : 1);
  const { kills, pains } = b.results[side]!;

  let kAssigned = 0, pAssigned = 0;
  for (const [id, rs] of Object.entries(res)) {
    const u = units.find((x) => x.id === id) ?? fail(`${id} is not in the Battle`);
    need(rs.length <= cap(u), `${u.type} takes at most ${cap(u)} result(s)`);
    kAssigned += rs.filter((r) => r === 'kill').length; pAssigned += rs.filter((r) => r === 'pain').length;
  }
  const killCap = units.reduce((a, u) => a + cap(u), 0);
  need(kAssigned === Math.min(kills, killCap), `assign ${Math.min(kills, killCap)} Kills`);
  const dead = (u: Unit) => { const k = (res[u.id] ?? []).filter((r) => r === 'kill').length; return !convertsKill(u) && (regen(u) ? k >= 2 : k >= 1); };
  const painCap = units.filter((u) => !dead(u)).reduce((a, u) => a + cap(u) - (res[u.id] ?? []).filter((r) => r === 'kill').length, 0);
  need(pAssigned === Math.min(pains, painCap), `assign ${Math.min(pains, painCap)} Pain(s)`);

  const pained: string[] = [];
  for (const u of units) {
    const rs = res[u.id] ?? [];
    if (!rs.length) continue;
    if (kind(u) === 'goo' && enemy === 'CC') b.goosHit.push(u.id);
    if (dead(u)) b.enemyLosses[enemy] = (b.enemyLosses[enemy] ?? 0) + 1;
    if (u.type === 'RhanTegoth') continue; // Eternal, below
    if (dead(u)) {
      eliminate(s, u); (b.slain ??= []).push(fid);
      if (u.type === 'GnophKeh' && has(s, fid, 'Berserkergang')) b.berserk = (b.berserk ?? 0) + 1;
    }
    else { pained.push(u.id); if (rs.includes('kill')) bounty(s, u, true); } // it would have died
  }
  b.pained[side] = pained; b.assigned[side] = true; s.queue.shift();
  log(s, `${FACTIONS[fid].name}: ${units.filter(dead).length} killed, ${pained.length} pained`);
  const rhan = units.find((u) => u.type === 'RhanTegoth' && res[u.id]?.length);
  if (rhan) hitRhan(s, b, side, rhan, res[rhan.id][0]);
}

/** Eternal: Windwalker may pay 1 Power to cancel the one result Rhan Tegoth can receive in a Battle. */
function hitRhan(s: GameState, b: BattleState, side: Side, u: Unit, result: 'kill' | 'pain') {
  b.eternal = 'done';
  if (F(s, u.faction).power >= 1) push(s, { kind: 'eternal', faction: u.faction, result }); else strikeRhan(s, b, side, u, result);
}
function strikeRhan(s: GameState, b: BattleState, side: Side, u: Unit, result: 'kill' | 'pain') {
  if (result === 'kill') { eliminate(s, u); (b.slain ??= []).push(u.faction); } else b.pained[side] = [...(b.pained[side] ?? []), u.id];
}

