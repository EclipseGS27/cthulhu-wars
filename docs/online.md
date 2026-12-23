# Online tables

Open https://cthulhu-wars.georgesowidan013.workers.dev and choose Online Play. Pick two, three or four players and your faction, then open the table. It gets a six-letter code. Send the code or the invite link. Friends pick their own faction and press Ready, and the host begins. Nobody needs an account.

- **The table before the game.** The host can change the number of players and the High Priest rule, add bots, set their level, and remove a player. If the host leaves, the next player takes over.
- **Your seat is kept in this browser.** Close the tab and come back through Your Tables in Online Play. Clearing site data loses the seat. Anyone with the link can take an open seat.
- **Players and Chat** (T, or the last round button at the top right) shows who is connected. If somebody is gone, the host can let a bot play for them. They get the seat back when they return.
- **Undo** takes back your own last decision, in your turn, inside a Battle or on a Spellbook card, until another player decides something. Never dice or a drawn Elder Sign: inside a Battle it stops at the roll. Once your turn is over, **Ask to undo** asks the next player to hand it back. It works until they move, and a bot always agrees.
- **A Spellbook to choose never holds up the others** (`openPicks`). They play on, but cannot start anything that fights, captures or eliminates until the choice is made. It is due before that player's own next turn and before the Action Phase ends. On your own turn you can end the turn first and choose while the others play. While a bot has the turn, the choice blocks as in the rulebook.
- **End my turn when nothing is left** (Options, or the pause menu) ends a finished turn by itself after a couple of seconds. It is on until you turn it off.
- **Again** on the last screen returns everyone to the same table. It keeps count of the wins.
- A table nobody touches for 60 days is cleared.

## How it works

`server/worker.js` runs on Cloudflare. Each table is a room of its own (a Durable Object) with its own small database and the players' live connections. `server/index.js` holds the table logic: it runs the same rules engine as the client, refuses illegal moves, and sends each seat only what that seat may see. A table's id is worked out from its code, so there is no list of codes anywhere.

Each browser holds a secret seat key and sends it with every request. It is never put in a link or shown to the other players. When a table changes, the room sends every browser the new revision number and each asks for its own view. The same line tells the room who is connected. If it drops, the client asks every 1.8 seconds instead.

Bots think on the server, one decision per `step` request. The first connected player's browser sets the pace, and the others stand by in case it stops. Chat and names raise the revision but not `game`, so they never cancel a move somebody is making.

The screens are in `client/online.ts`. The connection is in `client/main.ts` (`syncRoom`, `listen`). `npm run dev` under Node 24 gives the same tables locally, without the live connection. `npm test` covers the engine and the table logic.

## Hosting

**Cloudflare, free plan (the main home).** `wrangler.jsonc` describes the site. In the Cloudflare dashboard: Workers & Pages, Create application, Import a repository, choose `cthulhu-wars`, name it `cthulhu-wars` (it must match `wrangler.jsonc`), build command `npm run build`, deploy command `npx wrangler deploy`. After that every push to `main` updates the site. Visitors need no account.

**Higgsfield (spare).** https://old-ones-table.higgsfield.app runs the same game, but Higgsfield asks every visitor to sign in first. To update it: `npm run build`, copy `host/worker.js` to `app/src/worker.js` and `host/client/` to `app/public/` in the site's repository, push, and deploy with the Higgsfield website tools.

No file may exceed 25 MB on either. The site asks search engines to stay away. The board scans and battle music are for private play, so do not list it publicly.

The client offers Online Play only where `POST /api/table` answers with JSON. Other copies, such as the Claude artifact, link to the site.
