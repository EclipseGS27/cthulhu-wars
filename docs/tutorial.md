# The lessons

`client/tutorial.ts` holds the lessons, `client/learn.ts` the page they start from and the card that ends one. They are real games on the real engine: the rival follows a script, the dice are fixed (`state.diceQueue`), and `Tutorial.start(course)` plays up to the point where a lesson begins. `test/lesson.test.ts` plays every lesson to the end.

## How they teach
Taken from tutorials that players and designers rate well: Plants vs. Zombies (George Fan's GDC talk), Into the Breach, Offworld Trading Company, Root and other board game adaptations.

- **Act first.** The first sentence of a lesson asks for a click. No walls of text before it.
- **Few words.** What the Acolyte says is 36 words at most, and a test checks it. The full rule sits behind "Tell me more".
- **One idea at a time.** Five lessons of 2 to 3 minutes, each with its own ending. Any of them can be played again.
- **The screen fills up as it is explained.** `see` lists the parts a step brings in.
- **Show it once, then let go.** Only steps with `show` point at things at once. Elsewhere the player gets a goal, and help comes on "Show me" or after 14 seconds.
- **Say why a move is refused.** `allow` and `pick` return a sentence, never just "no".
- **End with something to be proud of.** Annihilation asks for a goal without steps. The Last Night starts from a losing position and ends in a won game.

## Changing a lesson
Add or edit a `Step`. `when` holds it back, `done` ends it, `allow` decides which moves pass. Check rules against `reference/rules`, then run `npx vitest run test/lesson.test.ts` and play the lesson once in a browser.
