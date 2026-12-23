// Online play: the hub, the table before the game, and the panel beside it. Pure markup, like menu.ts. main.ts talks to the server.
import { FACTIONS, type FactionId } from '../src/engine/data';
import type { BotLevel } from '../src/engine/bot';
import { sting } from './audio';
import { GUIDE } from './factions';
import { patron } from './ledger';
import { seal } from './seals';
import { ALL, head, menu, priests, seg, type MenuCtx } from './menu';

export interface Talk { n: number; f: FactionId; name: string; text: string }
/** What the server last said about the table, apart from the game itself. */
export interface Net {
  code: string; stage: '' | 'lobby' | 'play' | 'over'; size: number; seats: FactionId[]; taken: FactionId[]; me?: FactionId; host?: FactionId;
  names: Partial<Record<FactionId, string>>; wins: Partial<Record<FactionId, number>>; ready: FactionId[]; bots: Partial<Record<FactionId, BotLevel>>;
  here?: FactionId[]; priests: boolean; chat: Talk[];
  /** A finished turn that the next player could still hand back. */
  appeal?: { f: FactionId; by: FactionId; stage: 'open' | 'asked' | 'refused' };
}
const blank = (): Net => ({ code: '', stage: '', size: 0, seats: [], taken: [], names: {}, wins: {}, ready: [], bots: {}, priests: false, chat: [], me: undefined, host: undefined, here: undefined, appeal: undefined });
export const net: Net = blank();
export const clearNet = () => Object.assign(net, blank());

/** A table this browser has a seat at. */
export interface Past { room: string; who: string[]; seats: FactionId[]; me?: FactionId; stage: string; turn?: number; mine?: boolean; at: number }
const LIST = 'cw-tables';
export const myTables = (): Past[] => { try { const d = JSON.parse(localStorage.getItem(LIST) ?? '[]'); return Array.isArray(d) ? d.filter((t) => t?.room && Array.isArray(t.seats) && Array.isArray(t.who)) : []; } catch { return []; } };
export function keepTable(t: Past | string) { // a string forgets that table
  const room = typeof t === 'string' ? t : t.room, list = myTables().filter((x) => x.room !== room);
  try { localStorage.setItem(LIST, JSON.stringify((typeof t === 'string' ? list : [t, ...list]).sort((a, b) => b.at - a.at).slice(0, 8))); } catch { /* no storage */ }
}

export interface OnlineCtx {
  name: string; act: (action: string, extra?: object) => void; host: (seat: FactionId, size: number) => void; join: (text: string) => void;
  leave: () => void; copy: (what: 'link' | 'code') => void; copied: string; note: string; say: () => void; forget: (room: string) => void;
}
export const hub = { size: 3, seat: 'GC' as FactionId };

const esc = (x: string) => x.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const LEVEL: Record<BotLevel, string> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
/** Who plays a faction, in words. */
export const whoIs = (f: FactionId) => net.bots[f] ? (net.taken.includes(f) ? `Bot for ${esc(net.names[f] || 'player')}` : 'Bot') : esc(net.names[f] || 'Player');
export const isHere = (f: FactionId) => !!net.bots[f] || !net.here || net.here.includes(f);
export const dot = (f: FactionId) => net.bots[f] ? '' : `<i class="dot ${isHere(f) ? 'in' : ''}" title="${isHere(f) ? 'Connected' : 'Not connected'}"></i>`;
const pretty = (code: string) => code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : '';

const talk = (x: OnlineCtx, C: (f: FactionId) => string, on: MenuCtx['on'], may: boolean) => `<div class="talk"><div class="lines">${net.chat.slice().reverse().map((c) => `<p style="--c:${C(c.f)}"><b>${esc(c.name || FACTIONS[c.f].name)}</b> ${esc(c.text)}</p>`).join('') || '<p class="quiet">Nothing said yet.</p>'}</div>
  <div class="sayRow"><input id="sayIn" class="vell" type="text" maxlength="160" autocomplete="off" placeholder="${may ? 'Say something' : 'Choose a faction to talk'}" aria-label="Message" ${may ? '' : 'disabled'}><button class="plaque sm" ${may ? on(x.say) : 'disabled'}>Send</button></div></div>`;
const nameTag = (x: OnlineCtx) => `<label class="nameTag"><span>Your name</span><input id="nameIn" class="vell" type="text" maxlength="18" autocomplete="nickname" spellcheck="false" placeholder="Name yourself" value="${esc(x.name)}"></label>`;

const SIZES: [number, string, string][] = [[2, 'Two', 'A duel, with the two-player rules. 13 Areas.'], [3, 'Three', '13 Areas and a shorter Ritual track.'], [4, 'Four', 'The full Earth. 17 Areas.']];
export function onlineHub(x: MenuCtx) {
  const o = x.online, list = myTables();
  const row = (t: Past) => `<div class="tRow ${t.mine ? 'mine' : ''}"><div class="tSeals">${t.seats.map((f) => `<span class="${f === t.me ? 'me' : ''}" style="--c:${x.C(f)}" title="${FACTIONS[f].name}">${seal(f)}</span>`).join('')}</div>
    <div class="tWho"><b>${t.who.map(esc).join(', ')}</b><p>${t.stage === 'gone' ? 'This table was cleared away' : t.stage === 'lobby' ? 'Gathering players' : t.stage === 'over' ? 'Finished' : `Turn ${t.turn ?? 1} · ${t.mine ? 'Waiting for you' : 'Waiting for the others'}`}</p></div>
    ${t.stage === 'gone' ? '' : `<button class="plaque" ${x.on(() => o.join(t.room))}>Return</button>`}<button class="x" title="Remove from this list" aria-label="Remove from this list" ${x.on(() => o.forget(t.room))}>×</button></div>`;
  return `<div class="pg hub">${head(x, 'Online Play', 'Private tables for you and your friends. No account needed.')}${nameTag(o)}
    <img class="hubGod" src="./units/${patron[hub.seat]}.webp" alt="" style="--c:${x.C(hub.seat)}">
    <section class="slab hostSlab"><h3>Host a table</h3>
      <div class="sizes" role="group" aria-label="Players">${SIZES.map(([n, w, t]) => `<button class="${hub.size === n ? 'on' : ''}" aria-pressed="${hub.size === n}" ${x.on(() => { hub.size = n; x.render(); })}><b>${n}</b><span>${w} players</span><small>${t}</small></button>`).join('')}</div>
      <p class="lbl">Your faction <em style="color:${x.C(hub.seat)}">${FACTIONS[hub.seat].name}</em></p>
      <div class="facRow" role="group" aria-label="Your faction">${ALL.map((f) => `<button class="${hub.seat === f ? 'on' : ''}" aria-pressed="${hub.seat === f}" aria-label="${FACTIONS[f].name}" title="${FACTIONS[f].name}" style="--c:${x.C(f)}" ${x.on(() => { hub.seat = f; sting(f); x.render(); })}>${seal(f)}</button>`).join('')}</div>
      ${priests(x)}
      <button class="wax" ${x.on(() => o.host(hub.seat, hub.size))}>Open the table</button><p class="hintLine">Friends choose their own faction. You can fill empty seats with bots.</p></section>
    <div class="hubSide"><section class="slab joinSlab"><h3>Join a table</h3><div class="codeRow"><input id="codeIn" class="vell" type="text" autocomplete="off" spellcheck="false" placeholder="Code or invite link" aria-label="Table code or invite link"><button class="wax" ${x.on(() => o.join((document.getElementById('codeIn') as HTMLInputElement).value))}>Join</button></div><p class="err" role="status">${menu.joinError}</p></section>
    <section class="slab mineSlab"><h3>Your tables</h3>${list.length ? `<div class="tList">${list.map(row).join('')}</div>` : `<ol class="how"><li><b>Open a table.</b> It gets a six-letter code.</li><li><b>Send the link or the code.</b> Friends open it and pick a faction.</li><li><b>Play at your own pace.</b> Your seat is kept in this browser, so you can close the game and return here later.</li></ol>`}</section></div></div>`;
}

export function onlineRoom(x: MenuCtx) {
  const o = x.online, me = net.me, host = !!me && net.host === me, count = net.seats.length, open = net.size - count;
  if (!net.stage) return `<div class="pg room">${head(x, 'Online Play', 'Opening the table…', o.leave)}<p class="roomNote">${o.note}</p></div>`;
  const late = net.taken.filter((f) => f !== net.host && !net.ready.includes(f)), set = !open && !late.length;
  const status = !me ? (open ? 'Click a figure to take that faction.' : 'Every seat is taken.')
    : open ? `${open === 1 ? 'One seat is' : `${open} seats are`} open. ${host ? 'Send the link, or add a bot.' : ''}` : late.length ? `Waiting for ${late.map((f) => f === me ? 'you' : esc(net.names[f] || FACTIONS[f].name)).join(' and ')} to be ready.` : host ? 'Everyone is ready.' : `Waiting for ${esc(net.names[net.host!] || 'the host')} to begin.`;
  const col = (f: FactionId) => {
    const human = net.taken.includes(f), bot = net.bots[f], mine = f === me, free = !human && !bot, may = free && (!!me || open > 0);
    const plate = mine || human ? `<span class="seatTag ${net.ready.includes(f) || f === net.host ? 'set' : ''}">${dot(f)}<b>${whoIs(f)}</b><small>${f === net.host ? 'Host' : net.ready.includes(f) ? 'Ready' : 'Choosing'}</small></span>`
      : bot ? (host ? seg(x, bot, Object.entries(LEVEL) as [BotLevel, string][], (v) => o.act('bot', { seat: f, bot: v }), `${FACTIONS[f].name} bot`) : `<span class="seatTag set"><b>Bot</b><small>${LEVEL[bot]}</small></span>`)
        : may ? `<button class="plaque" ${x.on(() => { sting(f); o.act('join', { seat: f, name: o.name }); })}>${me ? 'Switch to this' : 'Sit here'}</button>` : '<span class="shutTag">Not in this game</span>';
    const extra = mine ? `<button class="learn" ${x.on(() => o.act('leave'))}>Give up seat</button>` : host && human ? `<button class="learn" ${x.on(() => o.act('kick', { seat: f }))}>Remove player</button>` : host && bot ? `<button class="learn" ${x.on(() => o.act('bot', { seat: f }))}>Remove bot</button>` : host && open > 0 ? `<button class="learn" ${x.on(() => o.act('bot', { seat: f, bot: menu.level }))}>Add a bot</button>` : '';
    return `<div class="godCol ${mine ? 'you' : human || bot ? 'held' : may ? 'free' : 'out'}" style="--c:${x.C(f)};--p:${x.P(f)}">
      <button class="god ${human || bot ? 'on' : ''}" aria-label="${FACTIONS[f].name}" ${may ? x.on(() => { sting(f); o.act('join', { seat: f, name: o.name }); }) : 'disabled'}><img src="./units/${patron[f]}.webp" alt=""><span class="gn">${seal(f)}<b>${FACTIONS[f].name}</b></span></button>
      <p class="gTag"><b>${GUIDE[f].level}${net.wins[f] ? ` · ${net.wins[f]} won here` : ''}</b>${GUIDE[f].tag}</p>${plate}<div class="seatMore">${extra}</div></div>`;
  };
  const go = !me ? '' : host
    ? `<button class="sealBtn big ${set ? 'lit' : ''}" style="--c:#f0d590" ${set ? x.on(() => o.act('start')) : 'disabled'}><span class="in"><b>Begin</b><small>${count} of ${net.size} seated</small></span></button>`
    : `<button class="sealBtn big ${net.ready.includes(me) ? 'sworn' : 'lit'}" style="--c:${x.C(me)}" ${x.on(() => o.act('ready', { on: !net.ready.includes(me) }))}><span class="in"><b>${net.ready.includes(me) ? 'Ready' : 'I am<br>ready'}</b><small>${net.ready.includes(me) ? 'click to undo' : `${count} of ${net.size} seated`}</small></span></button>`;
  return `<div class="pg room">${head(x, 'The table', status, o.leave)}${nameTag(o)}
    <div class="gods">${ALL.map(col).join('')}</div>
    <div class="roomBarB"><section class="slab talkSlab">${talk(o, x.C, x.on, !!me)}</section>
      <section class="slab inviteSlab"><div class="code"><small>Table code</small><b>${pretty(net.code) || 'Use the link'}</b></div><div class="copies"><button class="wax" ${x.on(() => o.copy('link'))}>${o.copied === 'link' ? 'Link copied' : 'Copy invite link'}</button>${pretty(net.code) ? `<button class="plaque" ${x.on(() => o.copy('code'))}>${o.copied === 'code' ? 'Code copied' : 'Copy code'}</button>` : ''}</div>
        <div class="rulesRow">${host ? `<span class="lbl">Players</span>${seg(x, String(net.size), ['2', '3', '4'].filter((n) => Number(n) >= count).map((n) => [n, n] as [string, string]), (v) => o.act('rules', { size: Number(v) }), 'Players')}<span class="lbl">High Priests</span>${seg(x, net.priests ? 'on' : 'off', [['off', 'Off'], ['on', 'On']], (v) => o.act('rules', { options: { highPriests: v === 'on' } }), 'High Priests')}` : `<span class="lbl">${net.size} players · ${net.size === 4 ? 17 : 13} Areas · High Priests ${net.priests ? 'on' : 'off'}</span>`}</div></section>
      <div class="goBox">${go}<p class="err" role="status">${o.note}</p></div></div></div>`;
}

/** Beside the board: who is playing, and the talk. */
export function tablePanel(on: MenuCtx['on'], C: (f: FactionId) => string, o: OnlineCtx, waiting: FactionId | null, close: () => void) {
  const host = net.me === net.host;
  return `<aside class="chron tableP"><header><b>The table</b><button class="x" aria-label="Close" ${on(close)}>×</button></header>
    <div class="tpSeats">${net.seats.map((f) => { const gone = !isHere(f) && f !== net.me; return `<div style="--c:${C(f)}">${seal(f)}<div><b>${whoIs(f)}</b><small>${FACTIONS[f].name}${f === net.me ? ' · you' : ''}${f === waiting ? ' · deciding' : ''}${gone ? ' · away' : ''}</small></div>${gone && !net.bots[f] && (host || f === net.host) ? `<button class="plaque sm" title="A bot plays this seat until they return" ${on(() => o.act('stand', { seat: f }))}>Let a bot play</button>` : dot(f)}</div>`; }).join('')}</div>
    ${talk(o, C, on, true)}</aside>`;
}
