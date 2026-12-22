import { activePrompt, createGame, apply, viewFor } from '../src/engine/engine.ts';

const factions = ['GC','CC','BG','YS','OW','SL','WW'];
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
/** One request about one table. db: anything with prepare().bind().first()/run() over SCHEMA. newId: the id a created table must take. */
export const SCHEMA = 'CREATE TABLE IF NOT EXISTS tables_v1 (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL)';
export async function table(db, input, newId) {
  const {action,room,token,seat,seats,revision,cmd,options} = input;
  if (!valid(token)) return fail('Missing seat key');
  let id = room, rev = 0, data;
  const now = Date.now();
  if (action === 'create') {
    if (!Array.isArray(seats) || seats.length < 2 || seats.length > 4 || new Set(seats).size !== seats.length ||
        !seats.every(f=>factions.includes(f)) || !seats.includes(seat)) return fail('Select 2–4 factions');
    id = newId ?? crypto.randomUUID().replaceAll('-','');
    data = {seats, players:{[seat]:token}, options:{highPriests: options?.highPriests === true, duel: seats.length === 2, manual: true}};
    await db.prepare('INSERT INTO tables_v1 VALUES (?,0,?,?)').bind(id,JSON.stringify(data),now).run();
  } else {
    if (!valid(id)) return fail('Invalid invitation');
    const row = await db.prepare('SELECT rev,payload FROM tables_v1 WHERE id=?').bind(id).first();
    if (!row) return fail('Table not found',404);
    rev = row.rev;
    data = JSON.parse(row.payload);
    const me = data.seats.find(f=>data.players[f] === token);
    if (action === 'poll' && revision === rev && me) return reply({unchanged:true});
    if (action === 'late') { // The Thousand Forms: the minute is over, and whoever has not offered Power offers none
      const p = data.state && activePrompt(data.state);
      if (!me || p?.kind !== 'pledge' || !data.until || now < data.until) return fail('There is still time');
    }
    if (['join','play','undo','late'].includes(action)) {
      if (revision !== rev) return fail('Table changed. Refreshing…',409);
      if (action === 'join') {
        if (me || !data.seats.includes(seat) || data.players[seat]) return fail('Seat unavailable');
        data.players[seat] = token;
        if (data.seats.every(f=>data.players[f])) data.state = createGame(data.seats,crypto.getRandomValues(new Uint32Array(1))[0],data.options);
      } else if (action === 'undo') { // only your own move, only while your turn is still open, and never past dice or a drawn Elder Sign
        if (!me || data.back?.f !== me || !data.back.states.length) return fail('There is nothing to take back');
        data.state = data.back.states.pop(); data.event = undefined;
      } else if (action === 'late') {
        for (let p; (p = activePrompt(data.state))?.kind === 'pledge';) data.state = apply(data.state,p.faction,{type:'pledge',amount:0}).state;
        data.back = data.until = undefined; data.event = {f:me,cmd:{type:'pass'}};
      } else {
        if (!me || !data.state) return fail('Join a seat first',403);
        if (!cmd || typeof cmd.type !== 'string' || JSON.stringify(cmd).length > 6000) return fail('Invalid move');
        const result = apply(data.state,me,cmd);
        if (!result.ok) return fail(result.error);
        const old = data.state, was = activePrompt(old), next = activePrompt(result.state);
        const mine = was?.kind === 'action' && next?.kind === 'action' && was.faction === me && next.faction === me;
        if (!mine || old.rng !== result.state.rng || old.elderPool.length !== result.state.elderPool.length || old.lastRoll?.sequence !== result.state.lastRoll?.sequence) data.back = undefined;
        else data.back = {f:me,states:[...(data.back?.states ?? []),old].slice(-12)};
        data.until = next?.kind === 'pledge' ? data.until ?? now + 60000 : undefined;
        data.state = result.state;
        data.state.log = data.state.log.slice(-200);
        data.event = {f:me,cmd: ['buildGate','summon','desecrate','dreadCurse'].includes(cmd.type)
          ? {type:cmd.type,area:cmd.area,unit:cmd.unit} : {type:'pass'}};
      }
      const saved = await db.prepare('UPDATE tables_v1 SET rev=rev+1,payload=?,updated=? WHERE id=? AND rev=?')
        .bind(JSON.stringify(data),now,id,rev).run();
      if (!saved.meta.changes) return fail('Another player acted. Refreshing…',409);
      rev++;
    }
  }
  const me = data.seats.find(f=>data.players[f] === token);
  return reply({room:id,revision:rev,seats:data.seats,taken:Object.keys(data.players),me,
    state:me && data.state ? viewFor(data.state,me) : undefined,event:me ? data.event : undefined,
    undo:me && data.back?.f === me ? data.back.states.length : 0, left:data.until ? Math.max(0,data.until-now) : undefined});
}
