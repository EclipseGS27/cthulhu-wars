// Sound: Epidemic Sound effects in client/public/sfx (see tools/sfx.md). Missing files are skipped silently.
export type Sfx =
  | 'click' | 'select' | 'error' | 'dice' | 'kill' | 'pain' | 'roar' | 'summon' | 'gate' | 'move'
  | 'doom' | 'ritual' | 'book' | 'turn' | 'whisper' | 'submerge' | 'battle' | 'victory' | 'recruit'
  | 'sting-GC' | 'sting-CC' | 'sting-BG' | 'sting-YS' | 'sting-OW' | 'sting-SL' | 'sting-WW'
  | 'chorus' | 'growl' | 'troll' | 'gale' | 'freeze' | 'wind' | 'portal' | 'curse' | 'wendigo' | 'snore' | 'hiss' | 'slam' | 'claw' | 'wet' | 'arcane' | 'ice' | 'wave' | 'bolt' | 'whoosh' | 'stab' | 'screech' | 'horn'
  | 'flame' | 'coin' | 'crack' | 'gong' | 'toll' | 'handbell' | 'yourturn';

const VOL: Partial<Record<Sfx, number>> = { error: 0.4, move: 0.5, recruit: 0.45, 'sting-GC': 0.6, 'sting-CC': 0.6, 'sting-BG': 0.5, 'sting-YS': 0.6, 'sting-OW': 0.6, 'sting-SL': 0.6, 'sting-WW': 0.55, claw: .5, slam: .75, whoosh: .45, wet: .5, stab: .5, growl: .5, troll: .5, gale: .5, wind: .45, screech: .4, chorus: .5, snore: .6, arcane: .5, bolt: .5, wave: .55, ice: .6, hiss: .45, flame: .5, coin: .4, crack: .65, gong: .5, toll: .7, handbell: .4, yourturn: .75 };
/** Sounds heard often have several takes. */
const TAKES: Partial<Record<Sfx, number>> = { claw: 3, coin: 3, crack: 2 };
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let fighting = false;
let settings = { muted: false, volume: 0.8, music: 0.35, sfx: 1 };
try { Object.assign(settings, JSON.parse(localStorage.getItem('cw-audio') ?? '{}')); } catch { /* no storage */ }

function ensure() {
  if (ctx) return ctx;
  try {
    ctx = new AudioContext();
    master = ctx.createGain(); master.connect(ctx.destination);
    apply();
  } catch { ctx = null; }
  return ctx;
}
function apply() { if (master) master.gain.value = settings.muted ? 0 : settings.volume; }
function load(name: string) {
  const cached = buffers.get(name);
  if (cached) return cached;
  const pending = fetch(`./sfx/${name}.mp3`)
    .then(async res => res.ok ? ensure()!.decodeAudioData(await res.arrayBuffer()) : null)
    .catch(() => null);
  buffers.set(name, pending);
  return pending;
}

// Epidemic Sound, Wooden Dice x3 on Wooden Board. Times in seconds.
// The two final bounces are isolated taps. Keep the recording at native pitch.
let alternate = false;
async function wood(offset: number, duration: number, volume: number, delay = 0, pan = 0) {
  const c = ensure();
  if (!c || !master || settings.muted) return;
  const when = c.currentTime + delay;
  const buf = await load('dice');
  if (!buf || settings.muted) return;
  const start = Math.max(c.currentTime, when);
  const source = c.createBufferSource(), gain = c.createGain(), stereo = c.createStereoPanner();
  source.buffer = buf;
  stereo.pan.value = pan;
  const level = volume * settings.sfx;
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(level, start + .002);
  gain.gain.setValueAtTime(level, start + duration - .022);
  gain.gain.linearRampToValueAtTime(0, start + duration);
  source.connect(gain).connect(stereo).connect(master);
  source.start(start, offset, duration);
}

export function rollSound(count: number, delay = 0, pan = 0) {
  if (count > 0) void wood(0, .98, .55, delay / 1000 + .20, pan);
}

let last = new Map<string, number>();
/** Play a sound. screenX pans board events left/right. */
export async function play(name: Sfx, gain = 1, screenX?: number, rate = 1) {
  const c = ensure(); if (!c || settings.muted) return;
  const tap = name === 'click' || name === 'select';
  const key = tap ? 'click' : name;
  const now = performance.now();
  if (now - (last.get(key) ?? -Infinity) < 60) return;
  last.set(key, now);
  if (tap) {
    alternate = !alternate;
    return wood(alternate ? .686 : .865, .085, gain * .95);
  }
  const take = TAKES[name] ?? 1, buf = await load(take > 1 ? [name, ...Array.from({ length: take - 1 }, (_, i) => `${name}${i + 2}`)][Math.floor(Math.random() * take)] : name); if (!buf || !master) return;
  const src = c.createBufferSource(); src.buffer = buf;
  src.playbackRate.value = rate;
  const g = c.createGain(); g.gain.value = (VOL[name] ?? 0.7) * gain * settings.sfx;
  let out: AudioNode = src.connect(g);
  if (screenX !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, (screenX / innerWidth * 2 - 1) * 0.6)); out = out.connect(p); }
  out.connect(master); src.start();
}

// Three long tracks: the main menu ("Incantation" by Scott Buckley, CC BY 4.0, credited on the menu), the table and battle. They cross-fade, and each resumes where it left off.
const TRACKS = { menu: { src: './music/menu.mp3', level: 1 }, table: { src: './music/table.ogg', level: 1 }, battle: { src: './music/battle.mp3', level: 0.55 } }; // the battle track is mastered about 6 dB louder
type Track = keyof typeof TRACKS;
const decks: Partial<Record<Track, { audio: HTMLAudioElement; mix: number }>> = {};
let fader = 0, faded = 0, ducked = 1, duckUntil = 0;
function fade() {
  const want: Track = onMenu ? 'menu' : fighting ? 'battle' : 'table', now = performance.now(), dip = now < duckUntil ? ducked : 1; let busy = now < duckUntil;
  const dt = Math.min(0.5, (now - faded) / 1000); faded = now;
  for (const k of Object.keys(TRACKS) as Track[]) {
    const d = decks[k]; if (!d) continue;
    const goal = k === want ? 1 : 0, rate = dt / (goal ? 1 : 1.6); // seconds in, seconds out
    if (goal && d.audio.paused && !settings.muted) void d.audio.play().catch(() => {});
    d.mix += Math.max(-rate, Math.min(rate, goal * dip - d.mix));
    d.audio.volume = Math.max(0, Math.min(1, settings.muted ? 0 : settings.music * settings.volume * TRACKS[k].level * d.mix));
    if (!goal && d.mix <= 0 && !d.audio.paused) d.audio.pause();
    if (Math.abs(goal * dip - d.mix) > 0.001) busy = true;
  }
  if (!busy) { clearInterval(fader); fader = 0; }
}
function syncMusic() { if (decks.table && !fader) faded = performance.now(), fader = window.setInterval(fade, 50); }
let onMenu = false;
/** The menu has its own track; it cross-fades with the table's when a game starts. */
export function setMenuMusic(on: boolean) { if (onMenu !== on) { onMenu = on; syncMusic(); } }
export function setBattleMusic(value: boolean) {
  if (fighting === value) return;
  fighting = value; syncMusic();
}
export function startAmbient() {
  if (decks.table) return;
  for (const k of Object.keys(TRACKS) as Track[]) {
    const audio = new Audio(TRACKS[k].src); audio.loop = true; audio.preload = k === 'menu' ? 'auto' : 'metadata'; audio.volume = 0;
    audio.onerror = () => { audio.onerror = null; audio.src = k === 'menu' ? TRACKS.table.src : './sfx/ambient.mp3'; syncMusic(); };
    decks[k] = { audio, mix: 0 };
  }
  syncMusic();
}
/** Lower the music by db for ms, then bring it back. */
export function duck(db: number, ms: number) { ducked = Math.pow(10, db / 20); duckUntil = performance.now() + ms; syncMusic(); }
export function audioSettings() { return { ...settings }; }
export function setAudio(p: Partial<typeof settings>) {
  Object.assign(settings, p); apply();
  syncMusic(); fade();
  try { localStorage.setItem('cw-audio', JSON.stringify(settings)); } catch { /* ignore */ }
}

// Unlock audio on the first gesture (browsers require it), then UI sounds on buttons.
if (typeof document !== 'undefined') {
  addEventListener('pointerdown', () => { ensure(); void load('dice'); ctx?.resume().catch(() => {}); startAmbient(); syncMusic(); }, { once: true });
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b || b.disabled) return;
    play(b.classList.contains('main') ? 'select' : 'click');
  }, true);
}

/** Each faction's call. The three newer factions borrow a recorded one, pitched to suit them. */
const STING: Record<string, [Sfx, number]> = { GC: ['sting-GC', 1], CC: ['sting-CC', 1], BG: ['sting-BG', 1], YS: ['sting-YS', 1], OW: ['sting-OW', 1], SL: ['sting-SL', 1], WW: ['sting-WW', 1] };
export const sting = (f: string, vol = 1) => { const [name, rate] = STING[f]; play(name, vol, undefined, rate); };
