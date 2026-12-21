// Sound: Epidemic Sound effects in client/public/sfx (see tools/sfx.md). Missing files are skipped silently.
export type Sfx =
  | 'click' | 'select' | 'error' | 'dice' | 'kill' | 'pain' | 'roar' | 'summon' | 'gate' | 'move'
  | 'doom' | 'ritual' | 'book' | 'turn' | 'whisper' | 'submerge' | 'battle' | 'victory' | 'recruit'
  | 'sting-GC' | 'sting-CC' | 'sting-BG' | 'sting-YS';

const VOL: Partial<Record<Sfx, number>> = { error: 0.4, move: 0.5, recruit: 0.45, 'sting-GC': 0.6, 'sting-CC': 0.6, 'sting-BG': 0.5, 'sting-YS': 0.6 };
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, Promise<AudioBuffer | null>>();
let ambient: AudioBufferSourceNode | null = null;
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
  const buf = await load(name); if (!buf || !master) return;
  const src = c.createBufferSource(); src.buffer = buf;
  src.playbackRate.value = rate;
  const g = c.createGain(); g.gain.value = (VOL[name] ?? 0.7) * gain * settings.sfx;
  let out: AudioNode = src.connect(g);
  if (screenX !== undefined && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, (screenX / innerWidth * 2 - 1) * 0.6)); out = out.connect(p); }
  out.connect(master); src.start();
}

export async function startAmbient() {
  const c = ensure(); if (!c || ambient) return;
  if (c.state === 'suspended') await c.resume().catch(() => {});
  const buf = await load('ambient'); if (!buf || !master || ambient) return;
  ambient = c.createBufferSource(); ambient.buffer = buf; ambient.loop = true;
  const g = c.createGain(); g.gain.value = settings.music; g.connect(master);
  ambient.connect(g); ambient.start();
  ambientGain = g;
}
let ambientGain: GainNode | null = null;

/** Lower the ambient loop by db for ms, then bring it back. */
export function duck(db: number, ms: number) {
  if (!ambientGain || !ctx) return;
  const g = ambientGain.gain, now = ctx.currentTime, low = settings.music * Math.pow(10, db / 20);
  g.cancelScheduledValues(now); g.setTargetAtTime(low, now, 0.08); g.setTargetAtTime(settings.music, now + ms / 1000, 0.3);
}
export function audioSettings() { return { ...settings }; }
export function setAudio(p: Partial<typeof settings>) {
  Object.assign(settings, p); apply();
  if (ambientGain) ambientGain.gain.value = settings.music;
  try { localStorage.setItem('cw-audio', JSON.stringify(settings)); } catch { /* ignore */ }
}

// Unlock audio on the first gesture (browsers require it), then UI sounds on buttons.
if (typeof document !== 'undefined') {
  addEventListener('pointerdown', () => { ensure(); void load('dice'); ctx?.resume().catch(() => {}); startAmbient(); }, { once: true });
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b || b.disabled) return;
    play(b.classList.contains('main') ? 'select' : 'click');
  }, true);
}
