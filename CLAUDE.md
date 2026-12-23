# Cthulhu Wars: working notes

George's fan digital version of the board game, played in a browser. TypeScript and Three.js.
`README.md` explains the layout and the rules covered. Read it when you need them, not every time.

## George's rules
- PC browser first. Never lower quality or change the design for phones. Don't test or tune for mobile.
- It must still run well on weaker graphics cards such as an RTX 3050. Use the Graphics levels in `client/quality.ts` instead of cutting quality for everyone.
- Never generate sound effects. Find recorded ones through a connected sound library or online, check the licence, and list them in `tools/sfx.md`. No spoken or whispered words in them.
- A Gate is solid: only its keeper stands inside, all other units around it (`GATE` in `client/formation.ts`). Its hollows stay empty.
- Don't use Tripo for animations. Animate by hand in code. Read `docs/animation-and-vfx.md` first.
- "Incantation" by Scott Buckley must stay credited in the menu and the README.
- Panels, buttons and frames use the painted art in `client/public/hud/ui` (frame, plaque, leather, socket, buttons). No plain coloured boxes. New art must match that style.
- Announcements go through `titleCard` in `client/fx.ts` (framed plate, or a band with the god for big moments). Never bare text over the map.
- Coloured light and tints are soft halos that fade to nothing by themselves, behind art and in every panel. Never a tint that a box or frame edge cuts off.
- The light on the table never trembles or flashes, still or while the camera moves. In shaders, clamp anything read from a `varying` before squaring it or using it in `exp`: edge pixels get values from far outside the model.
- Framed panels use the hollow frame (`--frame`, `rail.webp`) with the background running under it (`border-box`). No bar or box inside may touch or cross the frame.
- Text never leaves its frame. Run `tools/overflow.js` in the browser console on every screen you change, at 1920x1080 and 1280x720.
- Only start helper agents when George asks for them.
- Keep replies short and direct. No filler, no em dashes.

## Rules of the game
- The official rules in `reference/rules` decide, not memory. If a card and the code disagree, fix the code and add a test.
- All rules live in `src/engine`. The screen (`client`) only asks the engine what is legal.
- The online server runs the same engine. Never trust what a player's browser sends.
- Each player's hidden Elder Signs must stay hidden from the others (`viewFor`).

## Testing
- Run the tests for what you changed, once: `npx vitest run test/<file>`.
- Before merging, run these once: `npx tsc --noEmit -p .`, `npm test`, `npm run build`.
- Don't re-run passing tests or compare old and new builds unless George asks.
- For anything on screen, look at it once in a real browser at 1280x720 or larger and fix what is wrong.
- Check further only for hard-to-reproduce bugs, online play and rules changes that touch several factions.
- Do what was asked. List other ideas at the end and leave them alone.

## Performance work
- Measure first, fix the biggest cause, measure again. Keep a change only if it is clearly faster and looks the same on High.
- The cloud workspace has no graphics card, so its frame rates mean nothing. Ask George for numbers from his PC.

## Going live
- Don't update the private Claude copy (the artifact) until George says the game is done. Only the live site.
- Work on a `claude/<name>` branch, open a pull request, merge it to `main`. George has approved merging finished work to `main`.
- Every push to `main` makes Cloudflare build and publish https://cthulhu-wars.georgesowidan013.workers.dev in a minute or two. Its settings are in `wrangler.jsonc`.
- Check the live site after a merge: the `assets/index-*.js` name should match `host/client/assets`.
- If it doesn't update, look at Cloudflare > cthulhu-wars > Settings > Builds. A "disconnected from your Git account" note means its GitHub app lost access to this repo.
- Files over 25 MB can't be published there. `music/table.ogg` is just under.
- `docs/online.md` covers online tables. They seat 2 to 4 players and need no sign-in.
