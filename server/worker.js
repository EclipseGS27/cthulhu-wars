// The hosted server, on Cloudflare: every table is a room of its own (a Durable Object) holding the game and its players' live connections.
// The rules run here. A browser only ever sends a move and receives its own seat's view.
import { DurableObject } from 'cloudflare:workers';
import { SCHEMA, fail, newCode, receive, seated, table, tableId, valid } from './index.js';

const KEEP = 60 * 24 * 3600e3; // a table nobody has touched for this long is cleared away

export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async fetch(req) {
    if (req.headers.get('Upgrade') === 'websocket') {
      if (this.ctx.getWebSockets().length >= 24) return new Response('table is full', { status: 429 });
      const [mine, theirs] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(theirs);
      return new Response(null, { status: 101, webSocket: mine });
    }
    const sql = this.ctx.storage.sql, input = await req.json(), changes = !['poll', 'peek'].includes(input.action);
    if (input.action === 'create') sql.exec(SCHEMA);
    else if (!sql.exec("SELECT 1 FROM sqlite_master WHERE name='tables_v1'").toArray().length) return fail('Table not found', 404);
    const db = { prepare: (q) => ({ bind: (...a) => ({ first: async () => sql.exec(q, ...a).toArray()[0], run: async () => ({ meta: { changes: sql.exec(q, ...a).rowsWritten } }) }) }) };
    const res = await table(db, input, input.id, this.here());
    if (changes && res.ok) {
      await this.ctx.storage.setAlarm(Date.now() + KEEP);
      const { revision } = await res.clone().json(); for (const ws of this.ctx.getWebSockets()) try { ws.send(String(revision)); } catch { /* gone */ } // only a number: each browser then asks for its own view
    }
    return res;
  }
  /** The seat keys with a live connection. They never leave this room. */
  here(except) { return new Set(this.ctx.getWebSockets().filter((ws) => ws !== except).map((ws) => ws.deserializeAttachment()).filter(Boolean)); }
  /** Tells every browser which factions are here. */
  tell(except) {
    try {
      const row = this.ctx.storage.sql.exec('SELECT payload FROM tables_v1').toArray()[0]; if (!row) return;
      const text = JSON.stringify({ here: seated(JSON.parse(row.payload), this.here(except)) });
      for (const ws of this.ctx.getWebSockets()) if (ws !== except) try { ws.send(text); } catch { /* gone */ }
    } catch { /* no table here */ }
  }
  webSocketMessage(ws, text) { // moves and talk go through /api/table; this line only says whose seat it is
    const key = typeof text === 'string' && text.startsWith('me:') ? text.slice(3) : '';
    if (valid(key) && ws.deserializeAttachment() !== key) { ws.serializeAttachment(key); this.tell(); }
  }
  webSocketClose(ws) { try { ws.close(); } catch { /* gone */ } this.tell(ws); }
  webSocketError(ws) { this.tell(ws); }
  async alarm() { for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'table cleared'); await this.ctx.storage.deleteAll(); }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), room = (id) => env.ROOMS.get(env.ROOMS.idFromName(id));
    if (url.pathname === '/api/table') return receive(req, async (input) => {
      if (input.action === 'create') input.room = input.code = newCode();
      if (!valid(input.token)) return fail('Missing seat key');
      input.id = await tableId(input.room);
      if (!input.id) return fail('Invalid invitation');
      return room(input.id).fetch('https://room/', { method: 'POST', body: JSON.stringify(input) });
    });
    if (url.pathname.startsWith('/ws/')) {
      const id = await tableId(url.pathname.slice(4));
      return id && req.headers.get('Upgrade') === 'websocket' ? room(id).fetch(req) : new Response('not a table', { status: 400 });
    }
    return env.ASSETS.fetch(req);
  },
};
