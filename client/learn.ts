// The page the lessons start from, and the card that ends one. The lessons themselves are in tutorial.ts.
import { LESSONS, PRIEST_LESSON, type Course, type Lesson } from './tutorial';
import { go, head, type MenuCtx } from './menu';
import { VIDEO } from './links';

const KEY = 'cw-lessons';
export const learned = (): Course[] => { try { const d = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(d) ? d : []; } catch { return []; } };
export function finish(id: Course) {
  const list = [...new Set([...learned(), id])];
  try { localStorage.setItem(KEY, JSON.stringify(list)); if (LESSONS.every((l) => list.includes(l.id))) localStorage.setItem('cw-tutorial-done', '1'); } catch { /* no storage */ }
}
export const upNext = () => LESSONS.find((l) => !learned().includes(l.id));

export function learnPage(x: MenuCtx) {
  const done = learned(), next = upNext(), left = LESSONS.filter((l) => !done.includes(l.id)).reduce((n, l) => n + l.minutes, 0);
  const card = (l: Lesson, i: number) => `<button class="lesson ${done.includes(l.id) ? 'done' : ''} ${l === next ? 'next' : ''}" ${x.on(() => x.learn(l.id))}>
    <span class="lNo">${done.includes(l.id) ? '✓' : ['I', 'II', 'III', 'IV', 'V', 'VI'][i]}</span><img src="./units/${l.art}.webp" alt=""><b>${l.title}</b><p>${l.line}</p><small>${l === next ? (done.length ? 'Up next' : 'Start here') : done.includes(l.id) ? 'Play again' : `${l.minutes} minutes`}</small></button>`;
  return `<div class="pg learn">${head(x, 'Learn to Play', left === 0 ? 'You know the whole game. Any lesson can be played again.' : `Six short games, and you learn by playing them. About ${left} minutes ${done.length ? 'to go' : 'in all'}.`)}
    <div class="lessons">${LESSONS.map(card).join('')}</div>
    <div class="learnBar"><button class="lessonX" ${x.on(() => x.learn('priests'))}><img src="./units/${PRIEST_LESSON.art}.webp" alt=""><span><b>${PRIEST_LESSON.title}${done.includes('priests') ? ' ✓' : ''}</b><small>${PRIEST_LESSON.line}</small></span></button>
      <button class="wax" ${x.on(() => go('solo', x.render))}>Play a real game</button>
      <p>Everything is also in the <button class="learnA" ${x.on(x.rulebook)}>Rulebook</button>, or you can <a href="${VIDEO}" target="_blank" rel="noopener">watch a video</a>.</p></div></div>`;
}
/** Before any rule: who we are, how we win, and why it is fun. */
export const introCard = (x: { who: string; win: string; fun: string }, next: string) => `<div class="tFin tIntro"><img src="./units/Cthulhu.webp" alt=""><div>
  <section><h3>Who are we?</h3><p>${x.who}</p></section><section><h3>How do we win?</h3><p>${x.win}</p></section><section><h3>Why is it fun?</h3><p>${x.fun}</p></section>
  <div class="tBtns"><button class="wax" data-t="next">${next}</button><button class="plaque" data-t="quit">All lessons</button></div></div></div>`;
/** Shown when a lesson is over. */
export function finishedCard(l: Lesson) {
  const next = LESSONS[LESSONS.indexOf(l) + 1];
  return `<div class="tFin"><img src="./units/${l.art}.webp" alt=""><div><small>Lesson complete</small><h2>${l.title}</h2><ul>${l.learned.map((t) => `<li>${t}</li>`).join('')}</ul>
    <div class="tBtns">${l.id === 'priests' ? '' : next ? `<button class="wax" data-t="lesson:${next.id}">Next: ${next.title}</button>` : '<button class="wax" data-t="real">Play a real game</button>'}<button class="plaque" data-t="quit">All lessons</button></div></div></div>`;
}
