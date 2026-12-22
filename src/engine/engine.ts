import { ELDER_SIGN_MIX, FACTIONS, ritualTrack, UNIT_DEFS, type FactionId, type ReqId, type SpellbookId, type UnitType } from './data';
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
  | { type: 'ritual'; perform: boolean }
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
  | { type: 'grantDoom'; faction: FactionId };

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
    first: seats.includes('GC') ? 'GC' : seats[0], direction: 1,
    ritual: { track: ritualTrack(opts.duel && seats.length === 2 ? 4 : seats.length), pos: 0, instantDeath: false },
    elderPool: [], current: null, turnState: { mainDone: false, battled: [], acted: false, ended: false, chained: false, passion: false },
    desecrated: [], ghroth: null,
    thousandFormsUsed: false, pledges: null, battle: null, queue: [], doomRitualQueue: [], doomSpecialsDone: false,
    events: [], log: [], winners: null,
  };
  for (const [v, n] of Object.entries(ELDER_SIGN_MIX)) for (let i = 0; i < n; i++) s.elderPool.push(Number(v));
  for (let i = s.elderPool.length - 1; i > 0; i--) { const j = Math.floor(rand(s) * (i + 1)); [s.elderPool[i], s.elderPool[j]] = [s.elderPool[j], s.elderPool[i]]; }
  for (const fid of seats) {
    const def = FACTIONS[fid], start = def.start[s.map];
    s.f[fid] = { id: fid, power: 0, doom: 0, elderSigns: [], revealed: 0, spellbooks: [], reqsMet: [], awakened: {} };
    for (const t of unitTypes(s, fid)) for (let i = 0; i < UNIT_DEFS[t].count; i++) {
      const id = `${fid}-${t}-${i + 1}`;
      s.units[id] = { id, faction: fid, type: t, loc: t === 'Acolyte' ? start : 'pool' };
    }
    s.gates.push({ area: start, controller: `${fid}-Acolyte-1` });
  }
  log(s, `Game created: ${seats.map((x) => FACTIONS[x].name).join(', ')}`);
  gatherPower(s);
  advance(s);
  return s;
}

// ---------------------------------------------------------------- helpers

const log = (s: GameState, m: string) => { s.log.push(m); };
/** Every kind of Unit a faction owns in this game. */
export const unitTypes = (s: GameState, fid: FactionId): UnitType[] => (s.opts?.highPriests ? ['Acolyte', 'HighPriest', ...FACTIONS[fid].units.slice(1)] : FACTIONS[fid].units);
const duel = (s: GameState) => !!s.opts?.duel;
const rival = (s: GameState, fid: FactionId) => s.seats.find((x) => x !== fid)!;
export const priestOf = (s: GameState, fid: FactionId) => Object.values(s.units).find((u) => u.faction === fid && u.type === 'HighPriest' && isArea(u.loc));
export const M = (s: GameState): MapDef => MAPS[s.map];
const F = (s: GameState, id: FactionId): FactionState => s.f[id] ?? fail(`faction ${id} not in game`);
const has = (s: GameState, id: FactionId, b: SpellbookId) => !!s.f[id]?.spellbooks.includes(b);
const kind = (u: Unit) => UNIT_DEFS[u.type].kind;
const onMap = (u: Unit): u is Unit & { loc: AreaId } => isArea(u.loc);
const unitsOf = (s: GameState, fid: FactionId) => Object.values(s.units).filter((u) => u.faction === fid);
/** Only ordinary Move uses Flight. Retreat and spellbooks have separate destinations. */
export function moveTargets(s: GameState, u: Unit): Set<AreaId> {
  if (!onMap(u) || !M(s).areas.includes(u.loc)) return new Set();
  return within(M(s), u.loc, u.faction === 'CC' ? 2 : 1);
}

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
const U = (s: GameState, id: string): Unit => s.units[id] ?? fail(`no unit ${id}`);
const ritualCost = (s: GameState) => (s.ritual.instantDeath ? 10 : s.ritual.track[s.ritual.pos]);

function releaseGate(s: GameState, unitId: string) {
  for (const g of s.gates) if (g.controller === unitId) g.controller = null;
}
function placeUnit(s: GameState, u: Unit, loc: Unit['loc']) {
  if (u.loc !== loc) releaseGate(s, u.id);
  u.loc = loc;
  if (loc !== 'captured') delete u.capturedBy;
}
/** Return a Unit to its Pool. In two-player games the enemy gains Doom equal to its cost, unless it is only being replaced. */
function eliminate(s: GameState, u: Unit, replaced = false) { placeUnit(s, u, 'pool'); if (!replaced) bounty(s, u); }
/** Two-Player Rules: a lost Unit's (average) Power cost; half of it, rounded up, if the Unit escaped death. */
function bounty(s: GameState, u: Unit, escaped = false) {
  if (!duel(s)) return;
  const cost = u.type === 'Cthulhu' ? 7 : UNIT_DEFS[u.type].cost, n = escaped ? Math.ceil((u.type === 'Cthulhu' ? 4 : cost) / 2) : cost, e = rival(s, u.faction);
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
        total += mapUnits(s, fid).filter((x) => kind(x) === 'cultist').length + controlledGates(s, fid).length
          + (has(s, fid, 'RedSign') ? mapUnits(s, fid).filter((x) => x.type === 'DarkYoung').length : 0);
        break;
      case 'Hastur': total += ritualCost(s); break;
      default: total += UNIT_DEFS[u.type].combat + (absorb[u.id] ?? 0);
    }
  }
  if (n('Undead') > 0) total += n('Undead') - 1;
  if (n('Byakhee') > 0) total += n('Byakhee') + 1;
  return total;
}

// ---------------------------------------------------------------- phases

function gatherPower(s: GameState) {
  const abandoned = s.gates.filter((g) => !g.controller).length;
  s.decay = 0;
  for (const fid of s.seats) {
    const f = F(s, fid);
    let p = mapUnits(s, fid).filter((u) => kind(u) === 'cultist').length + 2 * controlledGates(s, fid).length + abandoned;
    const captives = Object.values(s.units).filter((u) => u.loc === 'captured' && u.capturedBy === fid);
    for (const c of captives) placeUnit(s, c, 'pool');
    p += captives.length;
    if (has(s, fid, 'RedSign')) p += mapUnits(s, fid).filter((u) => u.type === 'DarkYoung').length;
    if (fid === 'YS') p += s.desecrated.filter((a) => unitsIn(s, a, fid).length > 0).length; // Feast
    if (has(s, fid, 'YhaNthlei') && gooInPlay(s, fid).some((u) => u.type === 'Cthulhu')) {
      p += s.gates.filter((g) => AREAS[g.area].ocean && g.controller && s.units[g.controller].faction !== fid).length;
    }
    f.power = p;
  }
  // Unspeakable Oath may be used in this Phase, before the Minimum Power Rule and the First Player are settled
  s.phase = 'first';
  s.gather = {};
  for (const fid of s.seats) if (priestOf(s, fid)) push(s, { kind: 'oath', faction: fid, when: 'gather' });
}

function finishGather(s: GameState) {
  delete s.gather;
  const max = Math.max(...s.seats.map((x) => F(s, x).power));
  for (const fid of s.seats) F(s, fid).power = Math.max(F(s, fid).power, Math.ceil(max / 2));
  log(s, `Turn ${s.turn} Gather Power: ${s.seats.map((x) => `${x} ${F(s, x).power}`).join(', ')}`);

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
  if (!duel(s)) for (const fid of s.seats) F(s, fid).doom += controlledGates(s, fid).length; // two players: no Doom for merely holding Gates
  s.doomRitualQueue = order(s);
  s.doomSpecialsDone = false;
}

function stepDoom(s: GameState) {
  while (s.doomRitualQueue.length) {
    const fid = s.doomRitualQueue.shift()!;
    if (F(s, fid).power + (priestOf(s, fid) ? 2 : 0) >= ritualCost(s)) { push(s, { kind: 'ritual', faction: fid }); return; }
  }
  if (!s.doomSpecialsDone) {
    s.doomSpecialsDone = true;
    if (s.seats.includes('GC')) {
      if (s.turn === 2) s.events.push({ faction: 'GC', req: 'GC_FirstDoom' });
      if (F(s, 'GC').spellbooks.length === 5) s.events.push({ faction: 'GC', req: 'GC_StarsAreRight' });
    }
    if (s.seats.includes('BG') && has(s, 'BG', 'BloodSacrifice') && gooInPlay(s, 'BG').some((u) => u.type === 'ShubNiggurath')
      && mapUnits(s, 'BG').some((u) => kind(u) === 'cultist')) push(s, { kind: 'bloodSacrifice', faction: 'BG' });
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
  if (s.current && s.seats.some((x) => F(s, x).doom >= 30)) return endGame(s); // Doom revealed during the turn that just ended
  const ord = order(s), n = ord.length;
  const idx = s.current ? ord.indexOf(s.current) : -1;
  s.turnState = { mainDone: false, battled: [], acted: false, ended: false, chained: false, passion: false };
  for (let k = 1; k <= n; k++) {
    const cand = ord[(idx + k) % n];
    if (F(s, cand).power > 0) {
      s.current = cand;
      if (duel(s) && k === 2) s.decay = (s.decay ?? 0) + 1; // the other player had no Power: Decay grows
      if (duel(s) && s.decay) {
        const f = F(s, cand); f.power = Math.max(0, f.power - s.decay);
        log(s, `Decay ${s.decay}: ${FACTIONS[cand].name} pays ${f.power ? s.decay : 'the last of its'} Power`);
        if (!f.power) continue;
      }
      return;
    }
  }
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
  const gates = controlledGates(s, fid).length;
  switch (req) {
    case 'GC_OceanGates':
      return controlledGates(s, fid).filter((g) => AREAS[g.area].ocean).length >= 3 || s.gates.filter((g) => AREAS[g.area].ocean).length >= 4;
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
    default: return false; // event-driven
  }
}

function checkReqs(s: GameState) {
  const grant = (fid: FactionId, req: ReqId) => {
    const f = F(s, fid);
    if (f.reqsMet.includes(req)) return;
    f.reqsMet.push(req);
    log(s, `${FACTIONS[fid].name} meets: ${FACTIONS[fid].reqs.find((r) => r.id === req)?.text}`);
    if (req === 'GC_FirstDoom' || req === 'GC_StarsAreRight') gainElder(s, fid);
    if (req === 'BG_ShareAll') { const n = s.seats.length - 1; f.power += n; log(s, `Black Goat gains ${n} Power for sharing Areas with every enemy`); }
    pushFront(s, { kind: 'chooseSpellbook', faction: fid, req });
  };
  const evs = s.events; s.events = [];
  for (const e of evs) if (s.seats.includes(e.faction)) grant(e.faction, e.req);
  for (const fid of s.seats) for (const r of FACTIONS[fid].reqs) if (!F(s, fid).reqsMet.includes(r.id) && reqMetNow(s, fid, r.id)) grant(fid, r.id);
}

// ---------------------------------------------------------------- driver

/** The Thousand Young: Black Goat's Monsters cost 1 less while Shub-Niggurath is in play. */
const summonCost = (s: GameState, fid: FactionId, t: UnitType) =>
  Math.max(0, UNIT_DEFS[t].cost - (has(s, fid, 'ThousandYoung') && gooInPlay(s, fid).some((u) => u.type === 'ShubNiggurath') ? 1 : 0));

/** Six Spellbooks allow Unlimited Battle; with two players, either player's six unlock it for both. */
const unlimitedBattle = (s: GameState, fid: FactionId) => F(s, fid).spellbooks.length === 6 || (duel(s) && s.seats.some((x) => F(s, x).spellbooks.length === 6));

function turnShouldEnd(s: GameState): boolean {
  const fid = s.current!, f = F(s, fid), ts = s.turnState;
  if (ts.ended || f.power <= 0) return true;
  if (!ts.mainDone) return false;
  // main action done: hold the turn open only if an Unlimited Action is meaningfully available
  const canControl = s.gates.some((g) => !g.controller && unitsIn(s, g.area, fid).some((u) => canHoldGate(s, u)));
  const canBattle = unlimitedBattle(s, fid) && M(s).areas.some((a) => !ts.battled.includes(a) && battleTargets(s, fid, a).length > 0);
  // Fertility Cult: Black Goat may still Summon after her Action
  const canSummon = fid === 'BG' && controlledGates(s, fid).length > 0 && unitsOf(s, fid).some((u) => u.loc === 'pool' && kind(u) === 'monster' && summonCost(s, fid, u.type) <= f.power);
  return !(canControl || canBattle || canSummon);
}

function advance(s: GameState) {
  for (let guard = 0; guard < 10000; guard++) {
    if (s.phase === 'over') return;
    if (!s.battle && (!s.queue.length || top(s)!.kind === 'action')) checkReqs(s);
    if (s.queue.length) return;
    if (s.battle) { stepBattle(s); continue; }
    if (s.pledges) { stepPledges(s); continue; }
    if (s.ghroth) { stepGhroth(s); continue; }
    if (s.gather) { finishGather(s); continue; }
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

export function apply(state: GameState, fid: FactionId, cmd: Command): Result {
  const s: GameState = structuredClone(state);
  try {
    need(s.phase !== 'over', 'game is over');
    need(s.seats.includes(fid), 'not in game');
    if (cmd.type === 'revealElderSigns') {
      revealAll(s, fid);
      // reaching 30 Doom ends the game when the current player's turn ends (nextActor), or with the Doom Phase
    } else if (cmd.type === 'oath' && top(s)?.kind !== 'oath') {
      need(!s.battle && ['action', 'ritual', 'firstPlayerTie', 'direction', 'bloodSacrifice'].includes(top(s)?.kind ?? ''), 'the Oath waits until the end of an Action');
      swear(s, fid);
    } else if (cmd.type === 'devolve') {
      need(top(s)?.kind === 'action', 'Devolve only between Actions');
      doDevolve(s, fid, cmd.units);
    } else {
      const p = top(s);
      need(p && p.faction === fid, 'not your decision');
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
    case 'chooseSpellbook': {
      need(cmd.type === 'chooseSpellbook', 'choose a Spellbook');
      const sb = (cmd as { spellbook: SpellbookId }).spellbook;
      need(FACTIONS[fid].spellbooks.includes(sb) && !f.spellbooks.includes(sb), 'invalid Spellbook');
      f.spellbooks.push(sb); s.queue.shift();
      log(s, `${FACTIONS[fid].name} takes Spellbook: ${sb}`);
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
      if ((cmd as { perform: boolean }).perform) performRitual(s, fid);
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
      for (const id of ids) { const u = U(s, id); need(u.faction === fid && kind(u) === 'cultist' && onMap(u), 'your Cultists on the map'); }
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

function performRitual(s: GameState, fid: FactionId) {
  const f = F(s, fid), cost = ritualCost(s);
  need(f.power >= cost, 'not enough Power');
  f.power -= cost;
  if (!s.ritual.instantDeath) {
    if (s.ritual.pos >= s.ritual.track.length - 1) s.ritual.instantDeath = true; else s.ritual.pos += 1;
  }
  const g = controlledGates(s, fid).length;
  f.doom += g;
  log(s, `${FACTIONS[fid].name} performs a Ritual of Annihilation (${cost} Power, +${g} Doom)${s.ritual.instantDeath ? ' - INSTANT DEATH' : ''}`);
  const goos = gooInPlay(s, fid).length;
  if (goos) gainElder(s, fid, goos);
}

function handleAction(s: GameState, fid: FactionId, cmd: Command) {
  const f = F(s, fid), ts = s.turnState;
  need(f.power > 0, 'no Power');
  const main = () => { need(!ts.mainDone, 'you already took your Action'); ts.mainDone = true; ts.acted = true; };
  const pay = (n: number) => { need(f.power >= n, `needs ${n} Power`); f.power -= n; };
  const done = () => { s.queue.shift(); };

  if ('area' in cmd) need(M(s).areas.includes(cmd.area), 'bad area');
  if ('to' in cmd) need(M(s).areas.includes(cmd.to), 'bad destination');
  switch (cmd.type) {
    case 'pass': need(!duel(s), 'with two players you may not drop to 0 Power'); f.power = 0; ts.ended = true; log(s, `${FACTIONS[fid].name} passes`); return done();
    case 'endTurn': need(ts.mainDone || ts.chained || ts.battled.length > 0 || ts.acted, 'take an Action first'); ts.ended = true; return done();

    case 'recruit': {
      main();
      const type = cmd.unit ?? 'Acolyte'; need(UNIT_DEFS[type]?.kind === 'cultist', 'recruit a Cultist');
      const c = poolUnit(s, fid, type) ?? fail(type === 'Acolyte' ? 'no Cultists in pool' : 'no High Priest in pool');
      need(isArea(cmd.area), 'bad area');
      need(unitsIn(s, cmd.area, fid).length > 0 || mapUnits(s, fid).length === 0, 'need a Unit in that Area');
      pay(UNIT_DEFS[type].cost); placeUnit(s, c, cmd.area);
      log(s, `${FACTIONS[fid].name} recruits ${type === 'Acolyte' ? 'a Cultist' : 'its High Priest'} in ${AREAS[cmd.area].name}`);
      return done();
    }
    case 'summon': {
      // Fertility Cult (current faction card): Black Goat Summons as an Unlimited Action
      if (fid === 'BG') { need(f.power > 0, 'no Power'); ts.acted = true; } else main();
      const list = [{ unit: cmd.unit, area: cmd.area }, ...(cmd.more ?? [])];
      need(list.length === 1 || fid === 'BG', 'only Black Goat summons several Monsters at once');
      for (const { unit, area } of list) {
        need(FACTIONS[fid].units.includes(unit) && UNIT_DEFS[unit].kind === 'monster', 'not your Monster');
        need(isArea(area) && controllerOf(s, area) === fid, 'need a Gate you control');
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
        need(cmd.area === 'SouthPacific' && !!gateAt(s, 'SouthPacific'), 'Cthulhu awakens only at a Gate in the South Pacific');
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
        need(!gateAt(s, cmd.area) && unitsIn(s, cmd.area, fid).length > 0, 'needs one of your Units in an Area with no Gate');
      } else if (cmd.unit === 'Hastur') {
        need(controllerOf(s, cmd.area) === fid && unitsIn(s, cmd.area, fid).some((u) => u.type === 'KingInYellow'), 'needs a Gate you control with the King in Yellow');
      } else fail('cannot Awaken that');
      pay(cost); placeUnit(s, g, cmd.area); f.awakened[cmd.unit] = true;
      log(s, `${FACTIONS[fid].name} AWAKENS ${UNIT_DEFS[cmd.unit].name} in ${AREAS[cmd.area].name}`);
      if (fid === 'GC') gainElder(s, fid); // Immortal
      if (cmd.unit === 'Hastur') gainElder(s, fid); // YS Spellbook requirement: Awaken Hastur, also gain 1 Elder Sign
      const req: Partial<Record<UnitType, ReqId>> = { Cthulhu: 'GC_Awaken', Nyarlathotep: 'CC_Awaken', ShubNiggurath: 'BG_Awaken', KingInYellow: 'YS_AwakenKing', Hastur: 'YS_AwakenHastur' };
      if (req[cmd.unit]) s.events.push({ faction: fid, req: req[cmd.unit]! });
      return done();
    }
    case 'buildGate': {
      main();
      need(!gateAt(s, cmd.area), 'already a Gate there');
      const c = unitsIn(s, cmd.area, fid).find((u) => canHoldGate(s, u)) ?? fail('need a Cultist there');
      pay(3); s.gates.push({ area: cmd.area, controller: c.id });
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
      pay(cmd.moves.length);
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
      need((myGoo && !thGoo) || (myMon && !thMon && !thGoo), `their ${guard ? UNIT_DEFS[guard.type].name : 'Unit'} protects the Cultists`);
      pay(1); done();
      push(s, { kind: 'chooseCaptive', faction: cmd.enemy, area: cmd.area, captor: fid, reason: 'capture' });
      return;
    }
    case 'dreams': {
      main();
      need(has(s, fid, 'Dreams'), 'needs Dreams');
      need(cmd.enemy !== fid && unitsIn(s, cmd.area, cmd.enemy).some((u) => u.type === 'Acolyte'), 'no enemy Acolyte there');
      need(!!poolUnit(s, fid, 'Acolyte'), 'no Acolyte in your pool');
      pay(2); done(); // Onslaught 3 errata: Dreams costs 2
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
      need(isArea(cmd.area), 'bad area');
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
      pay(1); ts.battled.push(cmd.area);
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
      pay(1); done();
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
      pay(thirdEye ? 1 : 2);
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
      pay(1); done();
      push(s, { kind: 'chooseCaptive', faction: cmd.enemy, area: cmd.area, captor: fid, reason: 'zingaya' });
      return;
    }
    case 'shriek': {
      main();
      need(has(s, fid, 'Shriek') && isArea(cmd.to), 'needs Shriek of the Byakhee');
      need(new Set(cmd.byakhee).size === cmd.byakhee.length, 'each Byakhee moves once');
      need(cmd.byakhee.length > 0, 'choose Byakhee');
      for (const id of cmd.byakhee) { const u = U(s, id); need(u.type === 'Byakhee' && u.faction === fid && onMap(u) && u.loc !== cmd.to, 'invalid Byakhee'); }
      pay(1);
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
      pay(1);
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
      pay(1); placeUnit(s, h, cmd.to);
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
    default: fail(`${cmd.type} is not an Action`);
  }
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
  const valid = p.reason === 'dreams' || p.reason === 'zingaya' ? u.type === 'Acolyte' : p.reason === 'avatar' ? kind(u) !== 'goo' : kind(u) === 'cultist';
  need(u.faction === fid && u.loc === p.area && valid, 'invalid Cultist');
  s.queue.shift();
  if (p.reason === 'capture') {
    placeUnit(s, u, 'captured'); u.capturedBy = p.captor; bounty(s, u);
    log(s, `${FACTIONS[p.captor].name} captures a ${FACTIONS[fid].name} Cultist`);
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
  return o;
}

function stepBattle(s: GameState) {
  const b = s.battle!;
  if (b.step === 'pre') {
    if (b.preTurn !== 'roll') {
      const fid = sideFaction(b, b.preTurn);
      if (preOptions(s, fid).length) { push(s, { kind: 'preBattle', faction: fid }); return; }
      b.preTurn = b.preTurn === 'A' ? 'D' : 'roll';
      return;
    }
    // roll
    b.nyarlIn = s.seats.includes('CC') && [b.attacker, b.defender].includes('CC') && inBattle(s, b, 'CC').some((u) => u.type === 'Nyarlathotep');
    for (const side of ['A', 'D'] as Side[]) {
      const fid = sideFaction(b, side), opp = sideFaction(b, otherSide(side));
      const n = combatOf(s, fid, b.area, opp, b.exempt, b.absorb);
      const rolls = Array.from({ length: n }, () => d6(s));
      b.rolls[side] = rolls;
      b.results[otherSide(side)] = { kills: rolls.filter((r) => r === 6).length, pains: rolls.filter((r) => r === 4 || r === 5).length };
    }
    s.lastRoll = { sequence:(s.lastRoll?.sequence ?? 0)+1, area:b.area, attacker:b.attacker, defender:b.defender, attack:[...b.rolls.A!], defense:[...b.rolls.D!] };
    log(s, `Rolls: ${FACTIONS[b.attacker].name} [${b.rolls.A!.join(',')}] vs ${FACTIONS[b.defender].name} [${b.rolls.D!.join(',')}]`);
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
    b.step = 'necro';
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
      const base = g.type === 'Cthulhu' && F(s, g.faction).awakened.Cthulhu ? 4 : UNIT_DEFS[g.type].cost;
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
    finishBattle(s);
  }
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
function extraPainCandidates(s: GameState, b: BattleState, side: Side): Unit[] {
  const pained = new Set(b.pained[side] ?? []);
  return inBattle(s, b, sideFaction(b, side)).filter((u) => !pained.has(u.id) && !b.necroGhouls.includes(u.id));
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
      b.pained[p.side] = [...(b.pained[p.side] ?? []), ...ids];
      s.queue.shift(); return;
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
    if (dead(u)) { eliminate(s, u); b.enemyLosses[enemy] = (b.enemyLosses[enemy] ?? 0) + 1; }
    else { pained.push(u.id); if (rs.includes('kill')) bounty(s, u, true); } // it would have died
  }
  b.pained[side] = pained; b.assigned[side] = true; s.queue.shift();
  log(s, `${FACTIONS[fid].name}: ${units.filter(dead).length} killed, ${pained.length} pained`);
}

