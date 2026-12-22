// Packs the game for the host: node server/build.mjs, after npm run build. Leaves host/worker.js and host/client/.
import { rolldown } from 'rolldown';
import { cpSync, rmSync, writeFileSync } from 'node:fs';
rmSync('host', { recursive: true, force: true });
await (await rolldown({ input: 'server/worker.js', platform: 'neutral', external: ['cloudflare:workers'] })).write({ file: 'host/worker.js', format: 'esm' });
cpSync('dist', 'host/client', { recursive: true });
const day = 'Cache-Control: public, max-age=86400', year = 'Cache-Control: public, max-age=31536000, immutable';
writeFileSync('host/client/_headers', `/*\n  X-Robots-Tag: noindex, nofollow\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: no-referrer\n/assets/*\n  ${year}\n${['models', 'music', 'hud', 'units', 'sfx', 'fx'].map((d) => `/${d}/*\n  ${day}`).join('\n')}\n`);
writeFileSync('host/client/robots.txt', 'User-agent: *\nDisallow: /\n');
