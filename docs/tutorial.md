# The lessons

`client/tutorial.ts` holds the lessons, `client/learn.ts` the page they start from and the card that ends one. They are real games on the real engine: the rival follows a script, the dice are fixed (`state.diceQueue`), and `Tutorial.start(course)` plays up to the point where a lesson begins. `test/lesson.test.ts` plays every lesson to the end.

## How they teach
Mostly from Shut Up & Sit Down's "How to teach board games" (youtube.com/watch?v=P5fjDaFuft8), which George chose, with ideas from Plants vs. Zombies, Into the Breach and Offworld Trading Company.

- **Who are we, how do we win, why is it fun.** These three come before any rule (`intro` on the first step). Every later rule is tied back to winning.
- **Let them touch it.** The second step only asks the player to look around. Nothing can go wrong.
- **Questions are welcome.** `ask` lists what a new player would ask at that point, with a short answer. Asking never holds the lesson up.
- **The player is the hero of the example.** "Say I walk in and grab one of your Cultists", never "imagine the blue player".
- **A path through the rules.** Teach only what builds on what is known. The screen fills up with it (`see`).
- **Few words, spoken like a friend at the table.** 36 at most, for lines and answers. A test checks it.
- **Never make them feel stupid.** `allow` and `pick` return a reason, never just "no". Help comes on "Show me" or after 14 seconds.
- **They win.** The Last Night starts from a losing position and ends in a won game.
- **A round that does not count.** The Test Round refuses nothing, has Undo, and the rival says what it is thinking.

## Changing a lesson
Add or edit a `Step`. `when` holds it back, `done` ends it, `allow` decides which moves pass. Check rules against `reference/rules`, then run `npx vitest run test/lesson.test.ts` and play the lesson once in a browser.
