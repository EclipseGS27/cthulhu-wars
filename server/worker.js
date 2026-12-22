// The hosted server, on Cloudflare: every table is a room of its own (a Durable Object) holding the game and its players' live connections.
// The rules run here. A browser only ever sends a move and receives its own seat's view.
import { DurableObject } from 'cloudflare:workers';
import { SCHEMA, fail, receive, table, valid } from './index.js';

const KEEP = 60 * 24 * 3600e3; // a table nobody has touched for this long is cleared away

export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  async fetch(req) {
    if (req.headers.get('Upgrade') === 'websocket') {
      if (this.ctx.getWebSockets().length >= 24) return new Response('table is full', { status: 429 });
      const [mine, theirs] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(theirs);
      return new Response(null, { status: 101, webSocket: mine });
    }
    const sql = this.ctx.storage.sql, input = await req.json(), changes = input.action !== 'poll';
    if (input.action === 'create') sql.exec(SCHEMA);
    else if (!sql.exec("SELECT 1 FROM sqlite_master WHERE name='tables_v1'").toArray().length) return fail('Table not found', 404);
    const db = { prepare: (q) => ({ bind: (...a) => ({ first: async () => sql.exec(q, ...a).toArray()[0], run: async () => ({ meta: { changes: sql.exec(q, ...a).rowsWritten } }) }) }) };
    const res = await table(db, input, input.room);
    if (changes && res.ok) {
      await this.ctx.storage.setAlarm(Date.now() + KEEP);
      const { revision } = await res.clone().json(); for (const ws of this.ctx.getWebSockets()) try { ws.send(String(revision)); } catch { /* gone */ } // only a number: each browser then asks for its own view
    }
    return res;
  }
  webSocketMessage() { /* players speak through /api/table */ }
  webSocketClose(ws) { try { ws.close(); } catch { /* gone */ } }
  async alarm() { for (const ws of this.ctx.getWebSockets()) ws.close(1000, 'table cleared'); await this.ctx.storage.deleteAll(); }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url), room = (id) => env.ROOMS.get(env.ROOMS.idFromName(id));
    if (url.pathname === '/api/table') return receive(req, (input) => {
      if (input.action === 'create') input.room = crypto.randomUUID().replaceAll('-', '');
      if (!valid(input.token)) return fail('Missing seat key');
      if (!valid(input.room)) return fail('Invalid invitation');
      return room(input.room).fetch('https://room/', { method: 'POST', body: JSON.stringify(input) });
    });
    if (url.pathname.startsWith('/ws/')) {
      const id = url.pathname.slice(4);
      return valid(id) && req.headers.get('Upgrade') === 'websocket' ? room(id).fetch(req) : new Response('not a table', { status: 400 });
    }
    return env.ASSETS.fetch(req);
  },
};
