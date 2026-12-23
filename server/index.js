import { activePrompt, createGame, apply, hurryPicks, putBack, viewFor } from '../src/engine/engine.ts';
import { botMove, nextBook } from '../src/engine/bot.ts';

const ALL = ['GC','CC','BG','YS','OW','SL','WW'];
export const valid = x => typeof x === 'string' && /^[a-f0-9]{32}$/.test(x);
/** Reads and checks a request body, then hands it on. */
export async function receive(req, use) {
  if (req.method !== 'POST' || !req.headers.get('content-type')?.startsWith('application/json')) return fail('JSON required',405);
  try {
    const body = await req.text();
    if (body.length > 10000) return fail('Request too large',413);
    return await use(JSON.parse(body) ?? {});
  } catch (error) {
    if (error instanceof TypeError || error instanceof SyntaxError) return fail('Invalid request');
    return fail('Table service unavailable',503);
  }
}
export const reply = (body, status=200) => Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export const fail = (error,status=400) => reply({error},status);
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LEVELS = ['easy','normal','hard'];
/** A table's name for people: six letters, easy to read out. */
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(24)).filter(n=>n < 248).slice(0,6),n=>LETTERS[n % 31]).join('').padEnd(6,'X');
/** The table's id. A code always leads to the same id, so nothing has to keep a list of codes. Old invites carry the id itself. */
export async function tableId(room) {
  if (valid(room)) return room;
  if (typeof room !== 'string' || !/^[A-HJ-NP-Z2-9]{6}$/.test(room)) return null;
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('cthulhu-wars:' + room)));
  return Array.from(hash.slice(0,16),n=>n.toString(16).padStart(2,'0')).join('');
}
const tidy = (x,max) => typeof x === 'string' ? x.replace(/[\p{C}\s]+/gu,' ').trim().slice(0,max) : '';
const inOrder = list => ALL.filter(f=>list.includes(f));
export const SCHEMA = 'CREATE TABLE IF NOT EXISTS tables_v1 (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL)';

/** Before the game: who sits where. Returns what is wrong, or nothing. */
function lobby(data, token, me, input) {
  const {action,seat,bot,size,options,on} = input, host = data.host === token;
  const free = f => ALL.includes(f) && !data.players[f] && !data.bots[f], count = () => Object.keys(data.players).length + Object.keys(data.bots).length;
  const settle = () => { data.seats = inOrder([...Object.keys(data.players),...Object.keys(data.bots)]); };
  if (action === 'join') { // take a faction, or change to another one
    if (!free(seat)) return 'That faction is taken';
    if (!me && count() >= data.size) return 'The table is full';
    if (me) delete data.players[me];
    data.players[seat] = token; data.ready = data.ready.filter(f=>f !== me); data.host ??= token;
  } else if (action === 'leave') {
    if (!me) return 'You have no seat here';
    delete data.players[me]; data.ready = data.ready.filter(f=>f !== me);
    if (host) data.host = data.players[inOrder(Object.keys(data.players))[0]];
  } else if (action === 'ready') {
    if (!me) return 'Choose a faction first';
    data.ready = data.ready.filter(f=>f !== me); if (on) data.ready.push(me);
  } else if (!host) return 'Only the host can do that';
  else if (action === 'bot') { // bot: a level seats one or changes it, nothing removes it
    if (bot === undefined || bot === null) delete data.bots[seat];
    else {
      if (!LEVELS.includes(bot) || !data.bots[seat] && !free(seat)) return 'That faction is taken';
      if (!data.bots[seat] && count() >= data.size) return 'The table is full';
      data.bots[seat] = bot;
    }
  } else if (action === 'kick') {
    if (!data.players[seat] || seat === me) return 'Nobody to remove';
    delete data.players[seat]; data.ready = data.ready.filter(f=>f !== seat);
  } else if (action === 'rules') { // changed rules need a fresh yes from everyone
    if (size !== undefined) { if (![2,3,4].includes(size) || size < count()) return 'Free a seat first'; data.size = size; }
    if (options) data.options.highPriests = options.highPriests === true;
    data.ready = [];
  } else if (action === 'start') {
    settle();
    if (data.seats.length !== data.size) return 'Fill every seat first';
    if (inOrder(Object.keys(data.players)).some(f=>f !== me && !data.ready.includes(f))) return 'Somebody is not ready';
    data.options = {highPriests:data.options.highPriests === true, duel:data.size === 2, manual:true, openPicks:true};
    data.state = createGame(data.seats,crypto.getRandomValues(new Uint32Array(1))[0],data.options); data.event = undefined;
  } else return 'Unknown request';
  settle();
}

/** What a player may take back: their own decisions since the last dice, drawn Elder Sign or finished turn, as long as nobody else has decided anything since. A bot's answer does not count as somebody else's. */
const stackOf = data => Array.isArray(data.back) ? data.back : (data.back?.states ?? []).map(state=>({f:data.back.f,state})); // tables from before kept one player's states only
function lastOwn(data, me) {
  const back = stackOf(data); let i = back.length - 1;
  while (i >= 0 && back[i].f !== me && data.bots[back[i].f]) i--;
  return i >= 0 && back[i].f === me ? i : -1;
}
const chance = (a, b) => a.rng !== b.rng || a.elderPool.length !== b.elderPool.length || a.lastRoll?.sequence !== b.lastRoll?.sequence;

/** One request about one table. db: anything with prepare().bind().first()/run() over SCHEMA. newId: the id a created table must take. here: the seat keys connected right now, if known. */
export async function table(db, input, newId, here) {
  const {action,room,token,seat,revision,cmd} = input;
  if (!valid(token)) return fail('Missing seat key');
  let id, rev = 0, data;
  const now = Date.now();
  if (action === 'create') {
    if (!ALL.includes(seat) || ![2,3,4].includes(input.size)) return fail('Choose a faction and two to four seats');
    const code = newId ? input.code : newCode(); id = newId ?? await tableId(code);
    data = {code, size:input.size, seats:[seat], players:{[seat]:token}, host:token, names:{[token]:tidy(input.name,18)}, bots:{}, ready:[], chat:[], wins:{}, mark:0,
      options:{highPriests: input.options?.highPriests === true}};
    await db.prepare('INSERT INTO tables_v1 VALUES (?,0,?,?)').bind(id,JSON.stringify(data),now).run();
  } else {
    id = await tableId(room);
    if (!id) return fail('Invalid invitation');
    const row = await db.prepare('SELECT rev,payload FROM tables_v1 WHERE id=?').bind(id).first();
    if (!row) return fail('Table not found',404);
    rev = row.rev;
    data = JSON.parse(row.payload);
    data = {names:{},bots:{},ready:[],chat:[],wins:{},mark:rev,size:data.seats.length,host:data.players[inOrder(Object.keys(data.players))[0]],...data}; // tables from before lobbies
    if (!data.state) data.seats = inOrder([...Object.keys(data.players),...Object.keys(data.bots)]);
    const me = data.seats.find(f=>data.players[f] === token), old = data.state;
    if (action === 'peek') { /* a look from the list of tables */ }
    else if (action === 'poll') { if (revision === rev && (me || !old)) return reply({unchanged:true,here:seated(data,here)}); }
    else {
      const current = Number.isInteger(revision) && revision >= (data.soft ?? data.mark) && revision <= rev; // talk, and a Spellbook chosen meanwhile, do not get in the way of a move
      let moved = false, soft = false;
      if (action === 'name') { data.names[token] = tidy(input.name,18); if (Object.keys(data.names).length > 40) return fail('Too many names'); }
      else if (action === 'say') {
        const text = tidy(input.text,160);
        if (!me || !text) return fail(me ? 'Nothing to say' : 'Choose a faction first');
        if (data.chat.filter(c=>c.f === me && now - c.at < 10000).length >= 6) return fail('Slow down a little');
        data.chat = [...data.chat,{n:(data.chat.at(-1)?.n ?? 0) + 1,f:me,name:data.names[token] ?? '',text,at:now}].slice(-60);
      } else if (!old) {
        if (input.name !== undefined) data.names[token] = tidy(input.name,18);
        const wrong = lobby(data,token,me,input); if (wrong) return fail(wrong);
        moved = !!data.state;
      } else if (!me) return fail('Join a seat first',403);
      else if (action === 'stand') { // a player who is gone: the host lets a bot play on until they return
        const boss = data.seats.find(f=>data.players[f] === data.host);
        if (!data.players[seat] || seat === me || data.bots[seat] || (data.host !== token && seat !== boss)) return fail('Only the host can do that');
        if (here?.has(data.players[seat])) return fail('That player is here');
        data.bots[seat] = 'normal';
      } else if (action === 'sit') { if (!data.bots[me]) return fail('You are already playing'); delete data.bots[me]; }
      else if (action === 'again') {
        if (old.phase !== 'over') return fail('The game is not over');
        data.state = data.event = data.back = data.until = data.appeal = data.pick = data.soft = undefined; data.ready = []; for (const f of Object.keys(data.players)) delete data.bots[f]; moved = true;
      } else {
        if (!current) return fail('Table changed. Refreshing…',409);
        const p = activePrompt(old);
        moved = action !== 'ask' && action !== 'answer';
        const rewind = () => { const {f,state,back} = data.appeal; data.state = state; data.back = back.map(x=>x.state ? x : {f,state:x}); data.pick = undefined; data.event = data.until = data.appeal = undefined; data.rewound = rev + 1; moved = true; };
        if (action === 'late') { // The Thousand Forms: the minute is over, and whoever has not offered Power offers none
          if (p?.kind !== 'pledge' || !data.until || now < data.until) return fail('There is still time');
          for (let q; (q = activePrompt(data.state))?.kind === 'pledge';) data.state = apply(data.state,q.faction,{type:'pledge',amount:0}).state;
          data.back = data.until = data.appeal = undefined; data.event = {f:me,cmd:{type:'pass'}};
        } else if (action === 'undo') { // only your own move, only while your turn is still open, and never past dice or a drawn Elder Sign
          let i = lastOwn(data,me); const pick = data.pick;
          if (pick?.f === me) { data.state = putBack(old,me,pick.book,pick.req); data.back = stackOf(data).map(x=>({f:x.f,state:putBack(x.state,me,pick.book,pick.req)})); data.pick = undefined; data.event = {f:me,cmd:{type:'pass'},pick:true}; soft = true; }
          else {
            if (i < 0) return fail('There is nothing to take back');
            data.back = stackOf(data); while (i > 0 && data.back[i - 1].f === me && activePrompt(data.back[i].state)?.kind === 'chooseCaptive') i--; // a choice with one answer plays itself: go back past it
            data.state = data.back[i].state; data.back = data.back.slice(0,i); data.event = data.appeal = data.until = undefined; data.rewound = rev + 1;
          }
        } else if (action === 'ask') { // the turn is over: whoever plays next may let you have your last move back, as long as they have not moved
          const q = data.appeal; if (q?.f !== me) return fail('It is too late to take that back');
          if (q.stage !== 'open') return fail('You have already asked');
          if (data.bots[q.by]) rewind(); else q.stage = 'asked';
        } else if (action === 'answer') {
          const q = data.appeal; if (q?.by !== me || q.stage !== 'asked') return fail('Nobody is asking');
          if (input.on === true) rewind(); else q.stage = 'refused';
        } else if (action === 'play' || action === 'step') { // step: one decision of whichever bot is up. The players' browsers set the pace.
          let who = me, move = cmd, result;
          if (action === 'step') {
            who = p?.faction; if (!who || !data.bots[who]) return fail('No bot is waiting');
            move = botMove(old,data.bots[who]); result = apply(old,who,move);
            for (let i = 0; i < 6 && !result.ok; i++) { move = botMove(old,'easy'); result = apply(old,who,move); }
            if (!result.ok) { move = {type:'pass'}; result = apply(old,who,move); }
          } else {
            if (data.bots[me]) return fail('A bot is playing your seat');
            if (!cmd || typeof cmd.type !== 'string' || JSON.stringify(cmd).length > 6000) return fail('Invalid move');
            result = apply(old,me,cmd);
          }
          if (!result.ok) return fail(result.error);
          const next = activePrompt(result.state), aside = move.type === 'chooseSpellbook' && !(p?.kind === 'chooseSpellbook' && p.faction === who);
          if (aside) { // chosen while somebody else is playing: their turn, and what they may take back, stay as they are
            const req = old.picks.find(x=>x.faction === who).req;
            data.back = stackOf(data).map(x=>{ const r = x.state.picks?.some(y=>y.faction === who) ? apply(x.state,who,move) : {ok:false}; return r.ok ? {f:x.f,state:r.state} : x; });
            if (data.appeal) { const r = data.appeal.state.picks?.some(y=>y.faction === who) ? apply(data.appeal.state,who,move) : {ok:false}; if (r.ok) data.appeal.state = r.state; }
            data.state = result.state; data.pick = {f:who,book:move.spellbook,req}; data.event = {f:who,cmd:{type:'pass'},pick:true}; soft = true;
          } else {
          // ending the turn hands the table over; until the next player moves, they can hand it back. Dice and drawn Elder Signs stay, as ever.
          const over = p?.kind === 'action' && p.faction === who && next?.kind === 'action' && next.faction !== who && ['endTurn','pass'].includes(move.type) && old.rng === result.state.rng && old.elderPool.length === result.state.elderPool.length;
          const all = stackOf(data), kept = lastOwn(data,who) >= 0 ? all.filter(x=>x.f === who) : [], last = move.type === 'endTurn' && kept.length > 0; // giving back the button alone would change nothing
          data.appeal = over && !data.bots[who] ? {f:who,by:next.faction,stage:'open',state:last ? kept.at(-1).state : old,back:last ? kept.slice(0,-1) : kept} : undefined;
          data.back = ['endTurn','pass'].includes(move.type) || chance(old,result.state) ? [] : [...all,{f:who,state:old}].slice(-12);
          data.pick = undefined;
          data.until = next?.kind === 'pledge' ? data.until ?? now + 60000 : undefined;
          data.state = result.state;
          data.state.log = data.state.log.slice(-200);
          data.event = {f:who,cmd: ['buildGate','summon','desecrate','dreadCurse'].includes(move.type)
            ? {type:move.type,area:move.area,unit:move.unit} : {type:'pass'}};
          }
          if (old.phase !== 'over' && data.state.phase === 'over') for (const f of data.state.winners ?? []) { const t = data.players[f] ?? f; data.wins[t] = (data.wins[t] ?? 0) + 1; }
        } else return fail('Unknown request');
      }
      // a bot never keeps the table waiting for its Spellbook
      for (let i = 0, x; i < 12 && (x = data.state?.picks?.find(y=>data.bots[y.faction])); i++) { const r = apply(data.state,x.faction,nextBook(data.state,x.faction)); if (!r.ok) break; data.state = r.state; }
      if (data.state?.picks && data.bots[activePrompt(data.state)?.faction]) data.state = hurryPicks(data.state); // bots do not know how to play around it
      if (moved) { data.soft = soft ? data.soft ?? data.mark : undefined; data.was = data.mark; data.mark = rev + 1; }
      const saved = await db.prepare('UPDATE tables_v1 SET rev=rev+1,payload=?,updated=? WHERE id=? AND rev=?')
        .bind(JSON.stringify(data),now,id,rev).run();
      if (!saved.meta.changes) return fail('Another player acted. Refreshing…',409);
      rev++;
    }
  }
  const me = data.seats.find(f=>data.players[f] === token), taken = data.seats.filter(f=>data.players[f]), each = make => Object.fromEntries(taken.map(f=>[f,make(data.players[f])]));
  return reply({room:data.code ?? id,revision:rev,game:data.mark,was:data.was,stage:!data.state ? 'lobby' : data.state.phase === 'over' ? 'over' : 'play',
    size:data.size,seats:data.seats,taken,me,host:taken.find(f=>data.players[f] === data.host),names:each(t=>data.names[t] ?? ''),wins:each(t=>data.wins[t] ?? 0),
    ready:data.ready,bots:data.bots,here:seated(data,here),priests:data.options.highPriests === true,
    ...(data.state ? {turn:data.state.turn,waiting:activePrompt(data.state)?.faction} : {}),
    ...(action === 'peek' ? {} : {chat:me || !data.state ? data.chat : [],
      state:me && data.state ? viewFor(data.state,me) : undefined,event:me ? data.event : undefined,
      undo:me && data.state ? data.pick?.f === me ? 1 : lastOwn(data,me) + 1 : 0, left:data.until ? Math.max(0,data.until-now) : undefined,
      appeal:me && data.appeal ? {f:data.appeal.f,by:data.appeal.by,stage:data.appeal.stage} : undefined, rewound:data.rewound !== undefined && data.rewound === data.mark})});
}
/** Which factions have their player connected right now. */
export const seated = (data, here) => here && Object.keys(data.players).filter(f=>here.has(data.players[f]));
