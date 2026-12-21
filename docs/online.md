# Online tables

Open https://drowned-atlas-27.eclipsegs.chatgpt.site/?home=1 and select two to four factions. Host online and choose your seat. Copy the invite link and share it privately. Each friend chooses a free faction in their own browser. The last claim starts the game.

Use the same browser profile on the same device to rejoin. The link contains the room identifier, never the seat key. Anyone with the invite can claim an open seat. Closing a tab leaves a seat reserved. Clearing site data loses the key. There is no seat recovery, reassignment, or shared undo. Use separate browser profiles for local testing. Shared tables poll for updates every 1.8 seconds.

Run npm ci and npm run dev under Node 24 for local play. Local rooms reset on server restart. Run npm test for engine and server checks. For hosted builds, use npm run build for the client, move dist into dist/client, run node server/build.mjs and bind DB to D1 with the drizzle migration. Serve dist/client via ASSETS. A static-only build cannot host the API. Keep personal music outside the hosted files.
