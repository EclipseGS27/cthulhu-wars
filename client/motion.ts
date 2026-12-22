// The game's own animation setting. It does not follow Windows: "animation effects off" or battery saver there would freeze every figure on the board.
const KEY = 'cw-motion';
export const reduced = { matches: (() => { try { return localStorage.getItem(KEY) === 'reduced'; } catch { return false; } })() };
export function setReduced(on: boolean) { reduced.matches = on; document.documentElement.classList.toggle('calm', on); try { localStorage.setItem(KEY, on ? 'reduced' : 'full'); } catch { /* private window */ } }
document.documentElement.classList.toggle('calm', reduced.matches);
