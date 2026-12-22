// Menu song, played through YouTube's own embedded player (nothing is downloaded or shipped with the game).
import { audioSettings, holdMusic } from './audio';

const SONG = '_LR-es2RRW8', KEY = 'cw-menu-song', HOST = 'https://www.youtube.com';
const box = document.createElement('div'); box.id = 'song'; document.body.append(box);
let wanted = false, touched = false, failed = false, frame: HTMLIFrameElement | null = null, giveUp = 0;
const off = () => { try { return localStorage.getItem(KEY) === 'off'; } catch { return false; } };
const tell = (msg: object) => frame?.contentWindow?.postMessage(JSON.stringify(msg), HOST);
const level = () => { const a = audioSettings(); return a.muted ? 0 : Math.round(Math.min(1, a.volume * a.music * 1.6) * 100); };
const volume = () => tell({ event: 'command', func: 'setVolume', args: [level()] });

/** Show the player on the menu and take it away once a game starts. */
export function song(onMenu: boolean) { if (wanted !== onMenu) { wanted = onMenu; draw(); } }

function draw() {
  clearTimeout(giveUp); frame = null; box.innerHTML = '';
  const web = /^https?:$/.test(location.protocol);
  if (!wanted || !web || failed) return holdMusic(false);
  if (off() || !touched) { // browsers only allow sound after a click
    box.innerHTML = `<button>${off() ? 'Play the menu song' : ''}</button>`;
    box.querySelector('button')!.onclick = () => { try { localStorage.removeItem(KEY); } catch { /* no storage */ } touched = true; draw(); };
    return holdMusic(false);
  }
  holdMusic(true);
  const q = new URLSearchParams({ autoplay: '1', loop: '1', playlist: SONG, controls: '1', rel: '0', playsinline: '1', enablejsapi: '1', origin: location.origin });
  box.innerHTML = `<div class="box"><iframe title="Menu song" allow="autoplay; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" src="${HOST}/embed/${SONG}?${q}"></iframe><button>Stop the song</button></div>`;
  frame = box.querySelector('iframe')!;
  frame.onload = () => { tell({ event: 'listening', id: 1 }); };
  box.querySelector('button')!.onclick = () => { try { localStorage.setItem(KEY, 'off'); } catch { /* no storage */ } draw(); };
  giveUp = window.setTimeout(fail, 12000); // no answer from YouTube: fall back to the game's own ambience
}
function fail() { failed = true; draw(); }
addEventListener('message', (e) => {
  if (e.origin !== HOST || !frame || e.source !== frame.contentWindow) return;
  try {
    const m = JSON.parse(e.data);
    if (m.event === 'onReady' || m.event === 'initialDelivery') { clearTimeout(giveUp); volume(); }
    if (m.event === 'onError') fail();
  } catch { /* not ours */ }
});
document.addEventListener('input', (e) => { if ((e.target as HTMLElement).dataset?.set) setTimeout(volume); });
addEventListener('pointerdown', () => { if (!touched) { touched = true; setTimeout(() => { if (wanted && !off()) draw(); }); } }, { once: true });
