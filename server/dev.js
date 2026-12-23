// Node 24 adapter for local multiplayer development. The hosted server is worker.js.
import { DatabaseSync } from 'node:sqlite';
import { resolve } from 'node:path';
export function tableDev() {
  return {
    name: 'table-dev',
    configureServer(server) {
      const sql = new DatabaseSync(':memory:');
      sql.exec('CREATE TABLE IF NOT EXISTS tables_v1 (id TEXT PRIMARY KEY, rev INTEGER NOT NULL, payload TEXT NOT NULL, updated INTEGER NOT NULL)');
      const db = { prepare: query => ({ bind: (...args) => ({
        first: () => sql.prepare(query).get(...args),
        run: () => ({ meta: sql.prepare(query).run(...args) }),
      }) }) };
      const seen = new Map(); // without live connections, whoever asked in the last few seconds is here
      server.httpServer?.once('close', () => sql.close());
      server.middlewares.use('/api/table', async (req,res,next) => {
        try {
          const worker = await server.ssrLoadModule('/@fs/' + resolve('server/index.js'));
          let body = '';
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 10000) { res.writeHead(413).end(); return; }
          }
          const response = await worker.receive(new Request('http://localhost/api/table', {
            method:req.method, headers:req.headers, body:body || undefined
          }), (input) => {
            if (input.action !== 'peek') seen.set(input.token, Date.now());
            return worker.table(db, input, undefined, new Set([...seen].filter(([, at]) => Date.now() - at < 15000).map(([k]) => k)));
          });
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(await response.text());
        } catch (err) { next(err); }
      });
    },
  };
}
