# Cthulhu Wars (fan digital adaptation) - rules engine

Milestone 1: a server-authoritative rules engine in TypeScript. No graphics yet.

```
npm install
npm test          # 86 tests, including 65 random full games (25 GC vs CC, 40 with all four factions)
npm run typecheck
npm run dev       # hotseat prototype in the browser (http://localhost:5173)
```

## Hotseat prototype (`ui/`)
Milestone 2: everyone plays on one screen. Board art comes from `reference/` (local only).
3 factions use the 3-player map (13 Areas); 2 and 4 factions use the 4-player map (West 3P + East 5P, 17 Areas).
Click an Area to see its Units and the legal Actions there. Tick Units, click a destination to plan a Move, then Confirm.
Undo steps back one decision. The game autosaves in the browser.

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

## To verify against the physical game
- Map edges: Arctic Ocean to North Pacific, North Atlantic to Arabia (Mediterranean), South America touching South Pacific only.
- Monster costs and Combat (faction sheets were not in the supplied files).
- Un-Submerge costs 0 Power. Cthulhu needs a Gate in the South Pacific to Awaken.
- Passion: +1 Power once per enemy Action (not once per Cultist lost).
- Shriek of the Byakhee moves the chosen Byakhee to one Area.
- Ghroth: enemies pledge Acolytes in turn order; Black Goat assigns any shortfall; each owner picks which of their Acolytes die.
- Zingaya and Dreams: the victim picks which Acolyte is replaced.
- Thousand Forms: once per Action phase. Enemies pledge in turn order; if pledges reach the roll they pay, otherwise CC gains the roll.


## Reference material (`reference/`)
- `rules/` rulebook, faction errata, player aids, ritual track, balance changes.
- `tts-assets/` the Tabletop Simulator mod extract (images, models, save JSON). The original zip is over GitHub's 100 MB file limit, so it is stored unzipped.

These are Petersen Games materials, kept for reference only. Keep this repo private and do not ship these files in the game.
