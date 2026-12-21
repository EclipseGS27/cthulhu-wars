// Sound: Epidemic Sound effects in client/public/sfx (see tools/sfx.md). Missing files are skipped silently.
export type Sfx =
  | 'click' | 'hover' | 'select' | 'error' | 'dice' | 'kill' | 'pain' | 'roar' | 'summon' | 'gate' | 'move'
  | 'doom' | 'ritual' | 'book' | 'turn' | 'whisper' | 'submerge' | 'battle' | 'victory' | 'recruit'
  | 'sting-GC' | 'sting-CC' | 'sting-BG' | 'sting-YS';

const VOL: Partial<Record<Sfx, number>> = { hover: 0.12, click: 0.35, select: 0.5, error: 0.4, move: 0.5, recruit: 0.45, 'sting-GC': 0.6, 'sting-CC': 0.6, 'sting-BG': 0.5, 'sting-YS': 0.6 };
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, AudioBuffer | null>();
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
async function load(name: string) {
  if (buffers.has(name)) return buffers.get(name)!;
  buffers.set(name, null);
  try {
    const res = await fetch(`./sfx/${name}.mp3`);
    if (!res.ok) return null;
    const buf = await ensure()!.decodeAudioData(await res.arrayBuffer());
    buffers.set(name, buf);
    return buf;
  } catch { return null; }
}

let last = new Map<string, number>();
/** Play a sound. screenX pans board events left/right; rate raises pitch (count-up ticks). */
export async function play(name: Sfx, gain = 1, screenX?: number, rate = 1) {
  const c = ensure(); if (!c || settings.muted) return;
  const now = performance.now();
  if (rate === 1 && now - (last.get(name) ?? 0) < 60) return; // avoid stacking the same sound
  last.set(name, now);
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
/** Ticks for count-ups: pitch rises with each step. */
export function tick(step: number) { play('click', 0.6, undefined, 1 + 0.04 * step); }
export function audioSettings() { return { ...settings }; }
export function setAudio(p: Partial<typeof settings>) {
  Object.assign(settings, p); apply();
  if (ambientGain) ambientGain.gain.value = settings.music;
  try { localStorage.setItem('cw-audio', JSON.stringify(settings)); } catch { /* ignore */ }
}

// Unlock audio on the first gesture (browsers require it), then UI sounds on buttons.
addEventListener('pointerdown', () => { ensure(); ctx?.resume().catch(() => {}); startAmbient(); }, { once: true });
document.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b || b.disabled) return;
  play(b.classList.contains('main') ? 'select' : 'click');
}, true);
let hovered: Element | null = null;
document.addEventListener('pointerover', (e) => {
  const b = (e.target as HTMLElement).closest('.med, .pick button, .book, .cart, .army');
  if (b && b !== hovered) { hovered = b; play('hover'); }
});
