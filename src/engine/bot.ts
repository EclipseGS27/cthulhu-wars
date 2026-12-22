// Computer opponent. Looks one Action ahead, scores the position, and takes the best result.
// It plays fair: anything decided by dice is judged by its odds, never by peeking at the seeded RNG,
// and enemy Elder Signs only ever count as "one hidden sign", never by value.
import { activePrompt, apply, battleTargets, combatOf, M, moveTargets, preOptions, type Command } from './engine';
import { FACTIONS, UNIT_DEFS, type FactionId, type ReqId, type SpellbookId, type UnitType } from './data';
import { AREAS, isArea, type AreaId } from './map';
import type { GameState, Prompt, Side, Unit } from './types';

export type BotLevel = 'easy' | 'normal' | 'hard';
export const BOT_LEVELS: BotLevel[] = ['easy', 'normal', 'hard'];
const NOISE: Record<BotLevel, number> = { easy: 4.5, normal: 1.2, hard: 0 };

const SIGN = 1.67; // average Elder Sign value: (18x1 + 12x2 + 6x3) / 36
const BOOK = 5;
const POWER = 0.45;

const kind = (u: Unit) => UNIT_DEFS[u.type].kind;
const onMap = (s: GameState, f?: FactionId) => Object.values(s.units).filter((u) => isArea(u.loc) && (!f || u.faction === f));
const inArea = (s: GameState, a: AreaId, f?: FactionId) => onMap(s, f).filter((u) => u.loc === a);
const gateOf = (s: GameState, a: AreaId) => s.gates.find((g) => g.area === a);
const owner = (s: GameState, a: AreaId): FactionId | null => { const g = gateOf(s, a); return g?.controller ? s.units[g.controller].faction : null; };
const gatesOf = (s: GameState, f: FactionId) => s.gates.filter((g) => g.controller && s.units[g.controller].faction === f);
const holdsGate = (s: GameState, u: Unit) => s.gates.some((g) => g.controller === u.id);
const has = (s: GameState, f: FactionId, b: SpellbookId) => s.f[f].spellbooks.includes(b);
const unmet = (s: GameState, f: FactionId, r: ReqId) => !s.f[f].reqsMet.includes(r);
const ritualCost = (s: GameState) => (s.ritual.instantDeath ? 10 : s.ritual.track[s.ritual.pos]);
const gooWorth: Partial<Record<UnitType, number>> = { Cthulhu: 9, Nyarlathotep: 10, ShubNiggurath: 9, Hastur: 10, KingInYellow: 6 };
const worth = (s: GameState, u: Unit) => (kind(u) === 'goo' ? gooWorth[u.type]! : kind(u) === 'cultist' ? 1.6 + (holdsGate(s, u) ? 3 : 0) : 0.75 * UNIT_DEFS[u.type].cost + 0.25);

const GLYPHS: [ReqId, AreaId[]][] = [
  ['YS_DesecrateEurasia', ['Europe', 'Asia', 'Arabia', 'NorthAsia', 'SouthAsia']],
  ['YS_DesecrateAmericas', ['NorthAmerica', 'SouthAmerica']],
  ['YS_DesecrateSouth', ['Africa', 'WestAfrica', 'EastAfrica', 'Australia']],
];

/** Can `by` capture one of `of`'s Cultists in this Area right now? */
function canCapture(s: GameState, a: AreaId, by: FactionId, of: FactionId) {
  const mine = inArea(s, a, by), theirs = inArea(s, a, of);
  if (!theirs.some((u) => kind(u) === 'cultist')) return false;
  const goo = (us: Unit[]) => us.some((u) => kind(u) === 'goo'), mon = (us: Unit[]) => us.some((u) => kind(u) === 'monster');
  return (goo(mine) && !goo(theirs)) || (mon(mine) && !mon(theirs) && !goo(theirs));
}

/** How good the position is for one faction, ignoring everyone else's score. */
function standing(s: GameState, f: FactionId): number {
  const st = s.f[f], units = onMap(s, f), gates = gatesOf(s, f), power = st.power;
  // Doom is worthless without all six Spellbooks, so missing ones get urgent as the end approaches.
  const book = BOOK + Math.max(0, Math.max(...s.seats.map((x) => s.f[x].doom)) - 10) * 0.3;
  let v = st.doom * 1.15 + st.elderSigns.length * SIGN * 1.15 + st.spellbooks.length * book + power * POWER;
  // a Spellbook about to be handed over is as good as owned
  v += s.queue.filter((p) => p.kind === 'chooseSpellbook' && p.faction === f).length * book;
  v += s.queue.filter((p) => p.kind === 'chooseCaptive' && p.captor === f && p.reason === 'capture').length * (f === 'CC' && unmet(s, 'CC', 'CC_Capture') ? BOOK + 1.5 : 1.5);
  v += Object.values(s.units).filter((u) => u.loc === 'captured' && u.capturedBy === f).length * 1.2;
  v += gates.length * 4.6;
  for (const u of units) v += kind(u) === 'cultist' ? 1.6 : worth(s, u);
  for (const u of Object.values(s.units)) if (u.faction === f && u.loc === 'submerged') v += worth(s, u) * 0.9;

  const areas = new Set(units.map((u) => u.loc as AreaId));
  for (const a of areas) {
    const here = units.filter((u) => u.loc === a), cultists = here.filter((u) => kind(u) === 'cultist');
    const g = gateOf(s, a), guard = here.some((u) => kind(u) !== 'cultist');
    const enemies = s.seats.filter((e) => e !== f && inArea(s, a, e).length);
    if (cultists.length && !g) { // somewhere to build
      const quiet = enemies.every((e) => !canCapture(s, a, e, f));
      if (quiet) v += power >= 3 ? 1.5 : 0.25;
      v -= (cultists.length - 1) * 0.35;
    }
    if (g && !g.controller && cultists.length) v += 3.6;
    if (owner(s, a) === f) {
      if (guard) v += 1.1;
      if (cultists.length > 1) v += 0.35;
    }
    for (const e of enemies) {
      const live = s.f[e].power > 0 ? 1 : 0.25;
      if (canCapture(s, a, e, f)) v -= (owner(s, a) === f && cultists.length === 1 ? 4.5 : 1.8) * live;
      if (canCapture(s, a, f, e) && power > 0) v += (owner(s, a) === e ? 2.6 : 1.3) + (f === 'CC' && unmet(s, 'CC', 'CC_Capture') ? 2 : 0);
      const m = combatOf(s, f, a, e), t = combatOf(s, e, a, f);
      if (t > m + 2) v -= Math.min(3, (t - m) * 0.35) * live;
    }
  }
  return v + ambitions(s, f, areas, units, power);
}

/** Pulls each faction toward its own unmet Spellbook requirements. */
function ambitions(s: GameState, f: FactionId, areas: Set<AreaId>, units: Unit[], power: number): number {
  let v = 0;
  const gates = gatesOf(s, f), first = (t: UnitType) => !s.f[f].awakened[t];
  if (f === 'GC') {
    if (unmet(s, f, 'GC_OceanGates')) v += Math.min(3, gates.filter((g) => AREAS[g.area].ocean).length) * 0.9;
    if (first('Cthulhu') && gateOf(s, 'SouthPacific')) v += power >= 10 ? 2 : 0.5;
  }
  if (f === 'CC') {
    if (unmet(s, f, 'CC_Gates3Power12')) v += Math.min(3, gates.length) * 0.8;
    if (unmet(s, f, 'CC_Gates4Power15')) v += Math.min(4, gates.length) * 0.6;
  }
  if (f === 'BG') {
    const goal = unmet(s, f, 'BG_Areas4') ? 4 : unmet(s, f, 'BG_Areas6') ? 6 : unmet(s, f, 'BG_Areas8') ? 8 : 0;
    if (goal) v += Math.min(goal, areas.size) * 0.9;
    if (unmet(s, f, 'BG_ShareAll')) v += s.seats.filter((e) => e !== f && onMap(s, e).some((u) => areas.has(u.loc as AreaId))).length * 0.8;
  }
  if (f === 'YS') {
    v += s.desecrated.filter((a) => areas.has(a)).length * 1.5 + s.desecrated.length * 0.4;
    const king = units.find((u) => u.type === 'KingInYellow');
    if (king) {
      const a = king.loc as AreaId, n = Math.min(6, units.filter((u) => u.loc === a).length);
      if (!s.desecrated.includes(a)) {
        const wanted = GLYPHS.some(([r, as]) => unmet(s, f, r) && as.includes(a));
        v += (n / 6) * (wanted ? 4 : 1.2);
      } else if (GLYPHS.some(([r]) => unmet(s, f, r))) {
        // otherwise drift toward the nearest glyph still needed
        const want = new Set(GLYPHS.filter(([r]) => unmet(s, f, r)).flatMap(([, as]) => as).filter((x) => !s.desecrated.includes(x)));
        if (M(s).adj[a].some((b) => want.has(b))) v += 0.6;
      }
      if (first('Hastur') && owner(s, a) === f) v += power >= 10 ? 2.5 : 0.8;
    }
  }
  return v;
}

function score(s: GameState, f: FactionId): number {
  if (s.phase === 'over') return s.winners?.includes(f) ? 1000 : -1000;
  const rivals = s.seats.filter((x) => x !== f).map((x) => standing(s, x));
  return standing(s, f) - 0.25 * Math.max(...rivals) - (0.15 * rivals.reduce((a, b) => a + b, 0)) / rivals.length;
}

// ---------------------------------------------------------------- dice, by expectation

/** Expected value lost by `victims` when `dice` are rolled at them. The owner gives up the cheapest first. */
function expectedLoss(s: GameState, victims: Unit[], dice: number) {
  const vals = victims.map((u) => worth(s, u)).sort((a, b) => a - b);
  let k = dice / 6, loss = 0;
  for (const v of vals) { const take = Math.min(1, k); loss += v * take; k -= take; if (k <= 0) break; }
  const survivors = Math.max(0, victims.length - dice / 6), pains = Math.min(survivors, dice / 3);
  return loss + pains * 0.5;
}
function battleValue(s: GameState, f: FactionId, a: AreaId, e: FactionId) {
  const mine = inArea(s, a, f), theirs = inArea(s, a, e);
  const m = combatOf(s, f, a, e), t = combatOf(s, e, a, f);
  let v = expectedLoss(s, theirs, m) - expectedLoss(s, mine, t) - POWER;
  if (owner(s, a) === e && m / 2 >= theirs.length) v += 3; // likely to clear the Gate
  if (owner(s, a) === f && t / 2 >= mine.length) v -= 3;
  if (f === 'GC') {
    const eat = mine.some((u) => u.type === 'Cthulhu') ? 1 : 0;
    const kill = eat || 1 - Math.pow(5 / 6, m);
    if (eat) v += 1.5;
    if (unmet(s, f, 'GC_Kill1')) v += BOOK * kill;
    if (unmet(s, f, 'GC_Kill2') && theirs.length > 1) v += BOOK * Math.min(1, (m / 6 + eat) / 2) * 0.8;
  }
  if (f === 'CC' && mine.some((u) => u.type === 'Nyarlathotep') && theirs.some((u) => kind(u) === 'goo') && m / 2 >= theirs.length) v += 4;
  return v;
}

// ---------------------------------------------------------------- the Action prompt

function* actions(s: GameState, f: FactionId): Generator<Command> {
  const areas = M(s).areas, enemies = s.seats.filter((x) => x !== f), units = onMap(s, f), power = s.f[f].power;
  const mineIn = [...new Set(units.map((u) => u.loc as AreaId))];
  for (const a of areas) { yield { type: 'controlGate', area: a }; }
  if (s.turnState.mainDone) return;
  for (const a of mineIn.length ? mineIn : areas) yield { type: 'recruit', area: a };
  for (const a of mineIn) yield { type: 'buildGate', area: a };
  for (const g of gatesOf(s, f)) for (const t of FACTIONS[f].units) if (UNIT_DEFS[t].kind === 'monster') yield { type: 'summon', unit: t, area: g.area };
  for (const t of FACTIONS[f].units) if (UNIT_DEFS[t].kind === 'goo') {
    const spare = units.filter((u) => u.type === 'Acolyte').sort((x, y) => Number(holdsGate(s, x)) - Number(holdsGate(s, y))).slice(0, 2).map((u) => u.id);
    for (const a of mineIn) yield { type: 'awaken', unit: t, area: a, sacrifice: t === 'ShubNiggurath' ? spare : undefined };
  }
  for (const a of mineIn) for (const e of enemies) {
    yield { type: 'capture', area: a, enemy: e };
    yield { type: 'zingaya', area: a, enemy: e };
  }
  if (has(s, f, 'Dreams')) for (const a of areas) for (const e of enemies) yield { type: 'dreams', area: a, enemy: e };

  // Moves: one Unit of each sort from each Area, then whole warbands.
  const seen = new Set<string>();
  for (const u of units) {
    const key = `${u.loc}|${u.type}|${holdsGate(s, u)}`;
    if (seen.has(key)) continue; seen.add(key);
    for (const to of moveTargets(s, u)) {
      yield { type: 'move', moves: [{ unit: u.id, to }] };
      if (kind(u) === 'cultist' && power >= 2) { // a Cultist with an escort
        const escort = units.find((x) => x.loc === u.loc && kind(x) === 'monster');
        if (escort) yield { type: 'move', moves: [{ unit: u.id, to }, { unit: escort.id, to }] };
      }
    }
  }
  for (const a of mineIn) {
    const band = units.filter((u) => u.loc === a && kind(u) !== 'cultist');
    if (band.length < 2) continue;
    const party = band.sort((x, y) => worth(s, y) - worth(s, x)).slice(0, Math.max(0, power - 1));
    if (party.length < 2) continue;
    for (const to of moveTargets(s, party[0])) yield { type: 'move', moves: party.map((u) => ({ unit: u.id, to })) };
  }

  if (f === 'CC') for (const amount of [4, 6, 10] as const) yield { type: 'payForSpellbook', amount };
  if (f === 'BG') {
    yield { type: 'sacrificeTwo', units: units.filter((u) => u.type === 'Acolyte').sort((x, y) => Number(holdsGate(s, x)) - Number(holdsGate(s, y))).slice(0, 2).map((u) => u.id) };
    for (const a of areas) for (const e of enemies) if (owner(s, a) === e && inArea(s, a, e).length === 1) yield { type: 'avatar', area: a, faction: e };
  }
  if (f === 'YS') {
    for (const e of enemies) yield { type: 'grantDoom', faction: e };
    const king = units.find((u) => u.type === 'KingInYellow');
    if (king && has(s, f, 'ScreamingDead')) for (const to of M(s).adj[king.loc as AreaId]) yield { type: 'screamingDead', to, undead: units.filter((u) => u.type === 'Undead' && u.loc === king.loc).map((u) => u.id) };
    const by = units.filter((u) => u.type === 'Byakhee');
    if (by.length && has(s, f, 'Shriek')) for (const to of areas) yield { type: 'shriek', to, byakhee: by.filter((u) => u.loc !== to).map((u) => u.id) };
    if (has(s, f, 'HeWhoMustNotBeNamed')) for (const to of areas) yield { type: 'heWhoMustNotBeNamed', to };
  }
  if (f === 'GC') for (const a of areas) yield { type: 'unsubmerge', area: a };
}

function chooseActionCmd(state: GameState, f: FactionId, level: BotLevel, rnd: () => number): Command {
  const s: GameState = { ...state, log: [] }; // the log only slows down cloning
  const base = score(s, f), power = s.f[f].power, noise = () => rnd() * NOISE[level];
  let best: Command = s.turnState.mainDone || s.turnState.battled.length ? { type: 'endTurn' } : { type: 'pass' };
  let bestV = best.type === 'pass' ? -power * POWER - 0.6 : 0.05;
  const offer = (cmd: Command, v: number) => { if (v > bestV) { bestV = v; best = cmd; } };

  for (const cmd of actions(s, f)) {
    const r = apply(s, f, cmd);
    if (!r.ok) continue;
    offer(cmd, score(r.state, f) - base + noise());
  }
  // Dice: judged by the odds, and only then checked for legality.
  const legal = (cmd: Command) => apply(s, f, cmd).ok;
  const free = s.f[f].spellbooks.length === 6;
  if (!s.turnState.mainDone || free) for (const a of M(s).areas) if (!s.turnState.battled.includes(a)) for (const e of battleTargets(s, f, a)) {
    const cmd: Command = { type: 'battle', area: a, enemy: e }, v = battleValue(s, f, a, e) + noise();
    if (v > bestV && legal(cmd)) offer(cmd, v);
  }
  if (!s.turnState.mainDone) {
    if (f === 'YS') {
      const king = onMap(s, f).find((u) => u.type === 'KingInYellow');
      if (king && !s.desecrated.includes(king.loc as AreaId)) {
        const a = king.loc as AreaId, p = Math.min(6, inArea(s, a, f).length) / 6;
        const wanted = GLYPHS.some(([q, as]) => unmet(s, f, q) && as.includes(a));
        const cost = has(s, f, 'ThirdEye') ? 1 : 2;
        // the free Unit arrives whether or not the roll succeeds
        const gain = (['Byakhee', 'Undead', 'Acolyte'] as UnitType[]).find((t) => legal({ type: 'desecrate', gain: t }));
        const cmd: Command = gain ? { type: 'desecrate', gain } : { type: 'desecrate' };
        if (legal(cmd)) offer(cmd, p * (2 + (wanted ? BOOK : 0) - (wanted ? 4 * p : 1.2 * p)) + (gain ? 1.6 : 0) - cost * POWER + noise());
      }
    }
    if (f === 'CC' && legal({ type: 'thousandForms' })) offer({ type: 'thousandForms' }, 1.6 + noise());
    if (f === 'BG' && has(s, f, 'Ghroth')) {
      const n = new Set(onMap(s, f).filter((u) => u.type === 'Fungi').map((u) => u.loc)).size;
      if (n >= 2 && legal({ type: 'ghroth' })) offer({ type: 'ghroth' }, (n / 6) * n * 1.6 - 2 * POWER + noise());
    }
  }
  return best;
}

// ---------------------------------------------------------------- every other decision

const SHELF: Record<FactionId, SpellbookId[]> = {
  GC: ['Absorb', 'Dreams', 'Regenerate', 'YhaNthlei', 'Devolve', 'Submerge'],
  CC: ['ThousandForms', 'SeekAndDestroy', 'Abduct', 'Emissary', 'Invisibility', 'Madness'],
  BG: ['RedSign', 'ThousandYoung', 'BloodSacrifice', 'Frenzy', 'Necrophagy', 'Ghroth'],
  YS: ['Passion', 'Shriek', 'Zingaya', 'ScreamingDead', 'ThirdEye', 'HeWhoMustNotBeNamed'],
};

function wantsRitual(s: GameState, f: FactionId): boolean {
  const cost = ritualCost(s), st = s.f[f], gates = gatesOf(s, f).length;
  const goos = Object.values(s.units).filter((u) => u.faction === f && kind(u) === 'goo' && (isArea(u.loc) || u.loc === 'submerged')).length;
  const total = (x: FactionId, bonus = 0) => s.f[x].doom + s.f[x].elderSigns.length * SIGN + bonus;
  const mine = total(f, gates + goos * SIGN);
  const threats = s.seats.filter((x) => x !== f && s.f[x].spellbooks.length === 6);
  const ends = cost === 10 && !s.ritual.instantDeath;
  if (ends) return st.spellbooks.length === 6 && threats.every((x) => total(x) <= mine);
  // The game stops this phase if someone is at 30: squeeze out every point, unless it hands over the win.
  if (s.seats.some((x) => s.f[x].doom >= 30)) return true;
  if (st.doom + gates >= 30 && st.spellbooks.length < 6) return false;
  const nextGoo = FACTIONS[f].units.find((t) => UNIT_DEFS[t].kind === 'goo' && !st.awakened[t]);
  if (nextGoo && st.power >= UNIT_DEFS[nextGoo].cost && st.power - cost < UNIT_DEFS[nextGoo].cost) return false;
  return (gates + goos * SIGN) * 1.15 >= cost * 0.62 && st.power - cost >= 2;
}

/** Share out Kills and Pains, cheapest Units first. `mean` picks the dearest instead (Vengeance). */
function assign(s: GameState, side: Side, mean: boolean): Command {
  const b = s.battle!, f = side === 'A' ? b.attacker : b.defender, enemy = side === 'A' ? b.defender : b.attacker;
  const units = inArea(s, b.area, f).filter((u) => !b.exempt.includes(u.id)).sort((x, y) => (worth(s, x) - worth(s, y)) * (mean ? -1 : 1));
  const enemyGoo = inArea(s, b.area, enemy).some((u) => !b.exempt.includes(u.id) && kind(u) === 'goo');
  const cap = (u: Unit) => (u.type === 'Starspawn' && has(s, f, 'Regenerate') ? 2 : 1);
  const immune = (u: Unit) => u.type === 'Nyarlathotep' && has(s, f, 'Emissary') && !enemyGoo;
  const out: Record<string, ('kill' | 'pain')[]> = {};
  let { kills, pains } = b.results[side]!;
  const kc = (u: Unit) => (out[u.id] ?? []).filter((x) => x === 'kill').length;
  const give = (u: Unit, r: 'kill' | 'pain') => { (out[u.id] ??= []).push(r); };
  for (let pass = 1; pass <= 2; pass++) for (const u of units) if (kills > 0 && cap(u) >= pass && kc(u) === pass - 1) { give(u, 'kill'); kills--; }
  for (const u of units) {
    if (kc(u) >= cap(u) && !immune(u)) continue;
    while (pains > 0 && (out[u.id]?.length ?? 0) < cap(u)) { give(u, 'pain'); pains--; }
  }
  return { type: 'assign', results: out };
}

/** The command a computer player gives for the prompt it is facing. */
export function botMove(s: GameState, level: BotLevel = 'normal', rnd: () => number = Math.random): Command {
  const p = activePrompt(s) as Exclude<Prompt, { kind: 'gameOver' }>, f = p.faction;
  const cheap = (us: Unit[]) => [...us].sort((x, y) => worth(s, x) - worth(s, y));
  const b = s.battle, fighting = (x: FactionId) => (b ? inArea(s, b.area, x).filter((u) => !b.exempt.includes(u.id)) : []);
  switch (p.kind) {
    case 'action': return chooseActionCmd(s, f, level, rnd);
    case 'chooseSpellbook': return { type: 'chooseSpellbook', spellbook: SHELF[f].find((x) => !has(s, f, x))! };
    case 'firstPlayerTie': return { type: 'chooseFirst', faction: p.tied.includes(f) ? f : p.tied[0] };
    case 'direction': return { type: 'direction', dir: rnd() < 0.5 ? 1 : -1 };
    case 'ritual': return { type: 'ritual', perform: wantsRitual(s, f) };
    case 'pledge': { // refusing hands Crawling Chaos the whole roll, so pay a fair share
      const left = p.roll - Object.values(s.pledges!.offers).reduce((a, x) => a + (x ?? 0), 0);
      const payers = s.pledges!.remaining.length + 1;
      return { type: 'pledge', amount: Math.max(0, Math.min(s.f[f].power, left, Math.ceil(left / payers))) };
    }
    case 'chooseCaptive': {
      const ok = inArea(s, p.area, f).filter((u) => (p.reason === 'avatar' ? kind(u) !== 'goo' : p.reason === 'capture' ? kind(u) === 'cultist' : u.type === 'Acolyte'));
      return { type: 'chooseCaptive', unit: cheap(ok)[0].id };
    }
    case 'ghrothPlace': {
      const mine = Object.values(s.units).some((u) => u.faction === f && u.type === 'Acolyte' && u.loc === 'pool');
      const who = mine ? f : s.seats.find((x) => Object.values(s.units).some((u) => u.faction === x && u.type === 'Acolyte' && u.loc === 'pool'))!;
      const open = M(s).areas.find((a) => { const g = gateOf(s, a); return g && !g.controller; });
      return { type: 'ghrothPlace', owner: who, area: open ?? M(s).areas.find((a) => !gateOf(s, a) && !onMap(s).some((u) => u.loc === a)) ?? M(s).areas[0] };
    }
    case 'bloodSacrifice': {
      const spare = onMap(s, f).filter((u) => kind(u) === 'cultist' && !holdsGate(s, u));
      return { type: 'bloodSacrifice', unit: spare.length > 1 ? spare[0].id : null };
    }
    case 'ghrothPledge': return { type: 'ghrothPledge', amount: Math.min(p.need, onMap(s, f).filter((u) => u.type === 'Acolyte').length, Math.ceil(p.need / (s.ghroth!.remaining.length + 1))) };
    case 'ghrothAssign': {
      const counts: Partial<Record<FactionId, number>> = {}, lose = s.ghroth!.lose!;
      let left = p.need;
      for (const x of s.seats.filter((y) => y !== f).sort((x, y) => standing(s, y) - standing(s, x))) {
        const n = Math.min(left, onMap(s, x).filter((u) => u.type === 'Acolyte').length - (lose[x] ?? 0));
        if (n > 0) { counts[x] = n; left -= n; }
      }
      return { type: 'ghrothAssign', counts };
    }
    case 'loseAcolytes': return { type: 'loseAcolytes', units: cheap(onMap(s, f).filter((u) => u.type === 'Acolyte')).slice(0, p.count).map((u) => u.id) };

    // battle
    case 'preBattle': {
      const o = preOptions(s, f), mine = fighting(f), enemy = f === b!.attacker ? b!.defender : b!.attacker;
      if (o.includes('devour')) return { type: 'devour' };
      if (o.includes('seekAndDestroy') && combatOf(s, enemy, b!.area, f) <= 5) {
        const horrors = onMap(s, f).filter((u) => u.type === 'HuntingHorror' && u.loc !== b!.area).map((u) => u.id);
        return { type: 'seekAndDestroy', horrors };
      }
      if (o.includes('invisibility')) {
        const n = mine.filter((u) => u.type === 'FlyingPolyp').length;
        const t = fighting(enemy).filter((u) => kind(u) === 'monster').sort((x, y) => UNIT_DEFS[y.type].combat - UNIT_DEFS[x.type].combat).slice(0, n);
        if (t.length) return { type: 'invisibility', targets: t.map((u) => u.id) };
      }
      if (o.includes('abduct') && fighting(enemy).some((u) => kind(u) !== 'goo')) return { type: 'abduct', nightgaunts: mine.filter((u) => u.type === 'Nightgaunt').slice(0, 1).map((u) => u.id) };
      if (o.includes('absorb')) {
        const sh = mine.find((u) => u.type === 'Shoggoth')!;
        const food = cheap(mine.filter((u) => (u.type === 'DeepOne' || u.type === 'Acolyte') && !holdsGate(s, u) && u.id !== sh.id)).slice(0, 1);
        if (food.length) return { type: 'absorb', shoggoth: sh.id, eat: food.map((u) => u.id) };
      }
      return { type: 'preDone' };
    }
    case 'chooseVictims': return { type: 'chooseVictims', units: cheap(fighting(f).filter((u) => kind(u) !== 'goo')).slice(0, p.count).map((u) => u.id) };
    case 'assign': return assign(s, p.side, (p.side === 'A' ? b!.attacker : b!.defender) !== f);
    case 'necrophagy': return { type: 'necrophagy', ghouls: [] };
    case 'extraPain': return { type: 'extraPain', units: cheap(fighting(f).filter((u) => !(b!.pained[p.side] ?? []).includes(u.id) && !b!.necroGhouls.includes(u.id))).slice(0, p.count).map((u) => u.id) };
    case 'harbinger': return { type: 'harbinger', choice: p.power >= 5 && s.f[f].power < 3 ? 'power' : 'elder' };
    case 'retreatOrder': return { type: 'retreatOrder', first: b!.attacker === f ? 'D' : 'A' };
    case 'retreat': {
      const side = p.side, runner = side === 'A' ? b!.attacker : b!.defender, foe = side === 'A' ? b!.defender : b!.attacker;
      const open = M(s).adj[b!.area].filter((a) => !inArea(s, a, foe).length);
      // home: toward friends and Gates. Madness on an enemy: as far from both as possible.
      const appeal = (a: AreaId) => (owner(s, a) === runner ? 3 : 0) + Math.min(3, inArea(s, a, runner).length) + (gateOf(s, a) && !gateOf(s, a)!.controller ? 4 : 0);
      const to = [...open].sort((x, y) => (appeal(y) - appeal(x)) * (runner === f ? 1 : -1))[0];
      return { type: 'retreat', dest: Object.fromEntries((b!.pained[side] ?? []).filter((id) => s.units[id].loc === b!.area).map((id) => [id, to])) };
    }
    case 'surrounded': return { type: 'surrendered', unit: cheap((b!.pained[p.side] ?? []).map((id) => s.units[id]))[0].id };
  }
}
