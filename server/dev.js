// Node 24 adapter for local multiplayer development. Production uses D1.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
export function tableDev() {
  return {
    name: 'table-dev',
    configureServer(server) {
      const sql = new DatabaseSync(':memory:');
      sql.exec(readFileSync(resolve('drizzle/0000_tables.sql'), 'utf8'));
      const db = { prepare: query => ({ bind: (...args) => ({
        first: () => sql.prepare(query).get(...args),
        run: () => ({ meta: sql.prepare(query).run(...args) }),
      }) }) };
      server.httpServer?.once('close', () => sql.close());
      server.middlewares.use('/api/table', async (req,res,next) => {
        try {
          const worker = await server.ssrLoadModule('/@fs/' + resolve('server/index.js'));
          let body = '';
          for await (const chunk of req) {
            body += chunk;
            if (body.length > 10000) { res.writeHead(413).end(); return; }
          }
          const response = await worker.default.fetch(new Request('http://localhost/api/table', {
            method:req.method, headers:req.headers, body:body || undefined
          }), { DB:db });
          res.writeHead(response.status, Object.fromEntries(response.headers));
          res.end(await response.text());
        } catch (err) { next(err); }
      });
    },
  };
}
