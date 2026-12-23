// How much the graphics card is asked to do. Auto starts high and steps down, once per need, on a machine that cannot keep up.
export type Quality = 'auto' | 'high' | 'medium' | 'low';
/** pixels: the most the 3D view draws, in millions (the interface is never affected). hz: about how many frames a second are worth drawing. */
export interface Level { pixels: number; lens: boolean; samples: number; shadow: number; lamps: boolean; loose: boolean; bits: number; hz: number; /** reflections on metal and models */ mirror: boolean }
const HIGH: Level = { pixels: 8.3, lens: true, samples: 4, shadow: 2048, lamps: true, loose: true, bits: 1, hz: 150, mirror: true };
const LADDER: Level[] = [
  { ...HIGH, pixels: 3.7, hz: 75 },                                                        // full look at 1440p
  { ...HIGH, pixels: 3.7, hz: 75, samples: 2 },                                            // a soft picture is the last thing to accept: give up everything else first
  { ...HIGH, pixels: 3.7, hz: 75, samples: 2, shadow: 1024, lamps: false, bits: .75, mirror: false },
  { ...HIGH, pixels: 2.1, hz: 75, samples: 2, shadow: 1024, lamps: false, bits: .75, mirror: false },
  { pixels: 1.6, lens: true, samples: 0, shadow: 1024, lamps: true, loose: true, bits: .75, hz: 75, mirror: false },
  { pixels: 1.3, lens: false, samples: 0, shadow: 1024, lamps: false, loose: false, bits: .5, hz: 75, mirror: false },
  { pixels: .8, lens: false, samples: 0, shadow: 512, lamps: false, loose: false, bits: .4, hz: 40, mirror: false },
];
const MEDIUM = LADDER[4], LOW = LADDER[5], STEP = 'cw-quality-rung'; // a new name whenever the steps change, so that every machine is judged again
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
const valid = (q: string | null): q is Quality => q === 'auto' || q === 'high' || q === 'medium' || q === 'low';

export class Governor {
  choice: Quality; private step = 0; private late = 0; private frames = 0; private since = 0; private last = 0; private gap = 16.7; private turn = 0;
  constructor(private changed: (l: Level) => void) { const q = read('cw-quality'); this.choice = valid(q) ? q : 'auto'; this.step = Math.min(LADDER.length - 1, Math.max(0, Number(read(STEP)) || 0)); }
  get level(): Level { return this.choice === 'high' ? HIGH : this.choice === 'medium' ? MEDIUM : this.choice === 'low' ? LOW : LADDER[this.step]; }
  choose(q: Quality) { this.choice = q; write('cw-quality', q); if (q === 'auto') { this.step = 0; write(STEP, '0'); } this.settle(); this.changed(this.level); }
  private settle() { this.late = this.frames = 0; this.since = performance.now() + 2500; }
  /** Called for every screen refresh. False: let this one pass, the screen is faster than the game needs. */
  due(now: number) {
    const d = now - this.last; this.last = now; if (d > 0 && d < 60) this.gap += (Math.min(d, 34) - this.gap) * .03;
    const every = Math.max(1, Math.round(1000 / this.gap / this.level.hz)); return ++this.turn % every === 0;
  }
  /** Called for every frame drawn, with the seconds since the one before. Loading hitches and hidden tabs do not count against the machine. */
  drew(dt: number, busy: boolean) {
    if (this.choice !== 'auto' || busy || dt > .25 || performance.now() < this.since) return;
    this.frames++; if (dt > .027) this.late++;                                              // under about 37 frames a second
    if (this.frames < 90) return; const bad = this.late / this.frames > .5; this.frames = this.late = 0;
    if (bad && this.step < LADDER.length - 1) { this.step++; write(STEP, String(this.step)); this.settle(); this.changed(this.level); }
  }
}
