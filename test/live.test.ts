import { it, expect } from 'vitest';
import { activePrompt } from '../src/engine/engine';
import * as bot from '../src/engine/bot';
const B = process.env.SITE ?? '', W = B.replace(/^http/, 'ws');
// Plays a whole three-player game against a running server: SITE=https://... npx vitest run test/live.test.ts
it.skipIf(!B)('plays online', async () => {
  const keys: any = {}; const seats = ['GC', 'WW', 'SL']; for (const f of seats) keys[f] = crypto.randomUUID().replaceAll('-', '');
  const ask = async (b: any) => { const r = await fetch(B + '/api/table', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }); return { status: r.status, ...(await r.json() as any) }; };
  expect((await ask({})).status).toBe(400); expect((await ask({ action: 'poll', token: keys.GC, room: 'f'.repeat(32) })).status).toBe(404);
  let r = await ask({ action: 'create', token: keys.GC, seat: 'GC', seats, options: { highPriests: true } }); const room = r.room; expect(r.me).toBe('GC');
  const heard: number[] = []; const ws = new WebSocket(`${W}/ws/${room}`); ws.onmessage = (e) => heard.push(Number(e.data)); await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  r = await ask({ action: 'join', token: keys.WW, room, seat: 'WW', revision: 0 }); expect(r.state).toBeUndefined();
  const both = await Promise.all(['a', 'b'].map((x) => ask({ action: 'join', token: x.repeat(32), room, seat: 'SL', revision: 1 }))); expect(both.map((x) => x.status).sort()).toEqual([200, 409]); keys.SL = both[0].status === 200 ? 'a'.repeat(32) : 'b'.repeat(32);
  r = both.find((x) => x.status === 200)!; let n = 0, bad = 0, rev = r.revision, state = r.state; const t0 = Date.now(), cap = Number(process.env.MOVES ?? 400); let choose: any = (bot as any).botMove ?? (bot as any).choose ?? (bot as any).decide;
  if (!choose) throw new Error(Object.keys(bot).join());
  while (n < cap && state.phase !== 'over') {
    const f = activePrompt(state)!.faction!; const mine = await ask({ action: 'poll', token: keys[f], room, revision: -1 }); state = mine.state; rev = mine.revision; const who = activePrompt(state)?.faction ?? f;
    for (const o of seats) if (o !== who) expect((state.f[o]?.elderSigns ?? []).every((x: number) => x === 0)).toBe(true);
    const cmd = choose(state, 'normal'); const next = await ask({ action: 'play', token: keys[who], room, revision: rev, cmd }); if (next.status !== 200) { bad++; if (bad > 5) throw new Error(JSON.stringify([next, cmd])); continue; } state = next.state; rev = next.revision; n++;
  }
  await new Promise((ok) => setTimeout(ok, 500)); console.info(['moves', n, 'refused', bad, 'turn', state.turn, state.phase, 'pushes', heard.length, 'last', heard.at(-1), 'rev', rev, 'ms/move', Math.round((Date.now() - t0) / n)].join(' ')); expect(heard.at(-1)).toBe(rev); ws.close();
}, 280000);
