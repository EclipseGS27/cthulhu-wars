import { expect, it } from 'vitest';
import { activePrompt, apply, createGame } from '../src/engine/engine';
import { botMove } from '../src/engine/bot';
import { Tutorial } from '../client/tutorial';
import type { FactionId } from '../src/engine/data';

it('bots finish a four-faction game without an illegal move', () => {
  let s = createGame(['GC', 'CC', 'BG', 'YS'] as FactionId[], 5);
  for (let i = 0; i < 3000 && s.phase !== 'over'; i++) {
    const r = apply(s, activePrompt(s)!.faction!, botMove(s, 'normal', () => 0.5));
    if (!r.ok) throw new Error(r.error);
    s = r.state;
  }
  expect(s.phase).toBe('over');
}, 60000);

it('the tutorial rival follows its script from the opening position', () => {
  const s = Tutorial.start();
  expect(s.f.GC.power).toBe(8);
  expect(s.diceQueue).toHaveLength(10);
});
