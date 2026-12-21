// Juice: numbers count up or down with rising ticks, then slam; spending floats a red delta.
import { tick } from './audio';

const shown = new Map<string, number>();

/** Animate every [data-num][data-key] inside root from its last shown value to its new value. */
export function juice(root: HTMLElement) {
  for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-num][data-key]'))) {
    const key = el.dataset.key!, to = Number(el.dataset.num);
    const from = shown.get(key);
    shown.set(key, to);
    if (from === undefined || from === to || matchMedia('(prefers-reduced-motion: reduce)').matches) continue;
    const steps = Math.abs(to - from), dir = Math.sign(to - from), dur = Math.min(500, 90 * steps + 120);
    el.textContent = String(from);
    const t0 = performance.now();
    let last = from;
    const frame = (now: number) => {
      const k = Math.min(1, (now - t0) / dur), v = Math.round(from + (to - from) * k);
      if (v !== last) { last = v; el.textContent = String(v); tick(Math.abs(v - from)); }
      if (k < 1) requestAnimationFrame(frame);
      else { el.textContent = String(to); el.classList.remove('slam'); void el.offsetWidth; el.classList.add('slam'); }
    };
    requestAnimationFrame(frame);
    if (dir < 0 && el.dataset.float !== undefined) floatDelta(el, to - from);
  }
}

/** A floating "-3" rising from an element. */
export function floatDelta(el: HTMLElement, d: number) {
  const r = el.getBoundingClientRect(), f = document.createElement('div');
  f.className = 'floatDelta' + (d < 0 ? ' neg' : '');
  f.textContent = (d > 0 ? '+' : '') + d;
  f.style.left = `${r.left + r.width / 2}px`; f.style.top = `${r.top}px`;
  document.body.append(f); setTimeout(() => f.remove(), 700);
}

/** Particles flying from a screen point to an element, e.g. Doom embers from a Gate to the Altar. */
export function ember(x: number, y: number, to: HTMLElement | null, color: string, delay: number, onArrive?: () => void) {
  if (!to) return;
  const r = to.getBoundingClientRect(), tx = r.left + r.width / 2, ty = r.top + r.height / 2;
  const e = document.createElement('i');
  e.className = 'ember'; e.style.setProperty('--c', color);
  e.style.left = `${x}px`; e.style.top = `${y}px`;
  document.body.append(e);
  const mx = (x + tx) / 2 + (Math.random() - 0.5) * 160, my = Math.min(y, ty) - 120;
  const t0 = performance.now() + delay, dur = 450;
  const frame = (now: number) => {
    const k = Math.max(0, Math.min(1, (now - t0) / dur)), u = 1 - k;
    e.style.left = `${u * u * x + 2 * u * k * mx + k * k * tx}px`; e.style.top = `${u * u * y + 2 * u * k * my + k * k * ty}px`;
    e.style.opacity = k > 0 ? '1' : '0';
    if (k < 1) requestAnimationFrame(frame); else { e.remove(); onArrive?.(); }
  };
  requestAnimationFrame(frame);
}

/** Gold dust burst at an element (Spellbook earned). */
export function burst(el: HTMLElement | null, n = 40, color = '#f0d590') {
  if (!el) return;
  const r = el.getBoundingClientRect();
  for (let i = 0; i < n; i++) {
    const p = document.createElement('i'); p.className = 'dust';
    const a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 70;
    p.style.cssText = `left:${r.left + r.width / 2}px;top:${r.top + r.height / 2}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--c:${color}`;
    document.body.append(p); setTimeout(() => p.remove(), 900);
  }
}
