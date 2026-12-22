# Cthulhu Wars (fan digital adaptation) - rules engine

Milestone 1: a server-authoritative rules engine in TypeScript. No graphics yet.

```
npm install
npm test          # 211 tests, including random full games over many seatings of all seven factions
npm run typecheck
npm run dev       # hotseat prototype in the browser (http://localhost:5173)
```

## Hotseat prototype (`ui/`)
Milestone 2: everyone plays on one screen. Board art comes from `reference/` (local only).
3 factions use the 3-player map (13 Areas); 2 and 4 factions use the 4-player map (West 3P + East 5P, 17 Areas).
Click an Area to see its Units and the legal Actions there. Tick Units, click a destination to plan a Move, then Confirm.
Keys: R hides the Spellbook requirements panel, C cycles the table light (`client/candles.ts`).
Undo steps back one decision. The game autosaves in the browser.

## Main menu, bots and tutorial
- `client/menu.ts`, `client/menu.css`: main menu, Versus Bots, Online, Factions and Options pages. `client/factions.ts` holds the play advice.
- `src/engine/bot.ts`: `botMove(state, level)` returns a command for whichever faction must decide. One Action of lookahead; dice are judged by odds, never by reading the RNG.
- `client/tutorial.ts`: the guided game. A list of steps over a real game with a scripted rival and fixed dice.
- Bots play all seven factions, High Priests and the two-player rules.
- Music lives in `client/public/music`: `menu.mp3` (main menu, "Incantation" by Scott Buckley, CC BY 4.0, must stay credited), `table.ogg` (during play), `battle.mp3` (battles). `client/links.ts` holds the video guide link.
- `tools/cutout.py`: re-run it on `art-source/*.png` for clean unit cutouts. Keep the current Flying Polyp and Nyarlathotep files; their sources do not key well or are out of date.

## Layout
- `src/engine/map.ts` Earth map, 2/4-player layout (West 3P side, East 5P side), 17 Areas and adjacency.
- `src/engine/data.ts` factions, units, spellbooks, spellbook requirements, ritual tracks.
- `src/engine/types.ts` game state.
- `src/engine/engine.ts` `createGame`, `apply(state, faction, command)`, `activePrompt`, `viewFor` (hides Elder Sign values).

The engine works through prompts. `activePrompt(state)` says who must decide what (action, spellbook pick, ritual, pre-battle, assign Kills/Pains, retreat...).
Every `apply` returns a new state or a rule error. Dice come from a seeded RNG stored in state, so games replay exactly from seed + command log.
`state.diceQueue` scripts dice for tutorials and tests.

## Implemented
- Full turn: Gather Power (minimum Power rule, captives, abandoned Gates), First Player (ties, direction), Doom (Rituals, Instant Death, Elder Signs), Action rounds, victory and "everyone loses".
- Common Actions: Recruit, Summon, Awaken, Build Gate, Move, Battle, Capture, Pass. Unlimited: Control/Abandon Gate, Unlimited Battle at 6 Spellbooks.
- Battle: pre-battle (attacker then defender), dice, Kill/Pain assignment, retreats, surrounded rule.
- Great Cthulhu: Immortal, Devour, all 6 Spellbooks, all 6 requirements.
- Crawling Chaos: Flight, Harbinger, Nyarlathotep combat, all 6 Spellbooks, all 6 requirements.
- Black Goat: Fertility Cult, Shub-Niggurath (2-Cultist sacrifice, combat formula, Avatar), all 6 Spellbooks (Frenzy, Necrophagy, Ghroth, Red Sign, Blood Sacrifice, Thousand Young), all 6 requirements.
- Yellow Sign: Feast, King in Yellow (Desecrate), Hastur (Vengeance, combat = Ritual cost), Undead/Byakhee group combat, all 6 Spellbooks (Passion, Zingaya, Shriek, Screaming Dead, He Who Must Not Be Named, Third Eye), all 6 requirements.

- Opener of the Way, Sleeper and Windwalker: every ability, Great Old One, Spellbook and requirement (`test/expansion.test.ts`). A table seats 2 to 4 of the 7 factions.

## Rules checked against the Factions & Expansions compendium
Unit counts, costs and Combat for all four factions; Spellbook costs (Dreams is 2 Power per the Onslaught 3 errata); Un-Submerge is free; Thousand Forms once per turn; Passion triggers once per enemy action however many Cultists are lost; King in Yellow awakens beside any of your Units in an Area without a Gate; Awaken Hastur gives an Elder Sign; "Share Areas with all enemies" gives 1 Power per enemy.

Capture: any Monster (even Combat 0) takes a Cultist with no Monster or Great Old One guarding it; a Great Old One ignores Monsters. Abduct needs a Battle, so at least 1 Combat die in the Area. Desecration glyphs are read from the board art and include Scandinavia.

## Still to verify
- Map edges: Arctic Ocean to North Pacific, North Atlantic to Arabia (Mediterranean), South America touching South Pacific only (checked against the board art, not against an official list).
- Ghroth: enemies pledge Acolytes in turn order; Black Goat assigns any shortfall.

## Reference material (`reference/`)
- `rules/` rulebook, faction errata, player aids, ritual track, balance changes.
- `tts-assets/` the Tabletop Simulator mod extract (images, models, save JSON). The original zip is over GitHub's 100 MB file limit, so it is stored unzipped.

These are Petersen Games materials, kept for reference only. Keep this repo private and do not ship these files in the game.
