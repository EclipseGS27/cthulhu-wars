# Online tables

Open the site (see Hosting). Choose Online Play, pick two to four factions, host and choose your seat. Copy the invite link and send it. Each friend opens it and takes a free faction. The last claim starts the game. Nobody needs an account.

Reopen the link in the same browser to rejoin. The link holds the table's id, never your seat key. Anyone with the link can claim an open seat. Closing a tab keeps the seat; clearing site data loses it. There is no undo at a shared table. A table nobody touches for 60 days is cleared.

## How it works

`server/worker.js` runs on Cloudflare. Each table is a room of its own (a Durable Object) with its own small database and the players' live connections. `server/index.js` holds the table logic: it runs the same rules engine as the client, refuses illegal moves, and sends each seat only what that seat may see. When a table changes, the room sends every browser the new revision number and each asks for its own view. If the live connection drops, the client asks every 1.8 seconds instead (`syncRoom` and `listen` in `client/main.ts`).

`npm run dev` under Node 24 gives the same tables locally, without the live connection. `npm test` covers the engine and the table logic.

## Hosting

**Cloudflare, free plan (the main home).** `wrangler.jsonc` describes the site. In the Cloudflare dashboard: Workers & Pages, Create application, Import a repository, choose `cthulhu-wars`, name it `cthulhu-wars` (it must match `wrangler.jsonc`), build command `npm run build`, deploy command `npx wrangler deploy`. After that every push to `main` updates the site. Visitors need no account. Put the site's address in `client/links.ts`.

**Higgsfield (spare).** https://old-ones-table.higgsfield.app runs the same game, but Higgsfield asks every visitor to sign in first. To update it: `npm run build`, copy `host/worker.js` to `app/src/worker.js` and `host/client/` to `app/public/` in the site's repository, push, and deploy with the Higgsfield website tools.

No file may exceed 25 MB on either. The site asks search engines to stay away. The board scans and battle music are for private play, so do not list it publicly.

The client offers Online Play only where `POST /api/table` answers with JSON. Other copies, such as the Claude artifact, link to the site.
