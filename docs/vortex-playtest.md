# Vortex playtest

## Soundtrack

The private HTML build embeds Stuart Chatwood’s The Blasted Heath. For a source build, copy that MP3 to `client/public/sfx/combat.mp3`. Keep personal music files out of version control. The game streams the tracks, pauses gameplay music during combat and resumes at the same position.

Place `1 Hour of Dark Cthulhu Music_ Dreamescape Official Soundtrack.mp3` beside the downloaded HTML or in `client/public/` for local development. Alternatively choose it on the title screen or under Esc → Sound. The picker uses a local file URL and attempts to remember the selection in browser storage. The existing ambience plays if the track is missing.

## Rules review

Scope covers the four implemented factions on the 13- and 17-area Earth boards. Use the four core faction tables in the supplied Factions & Expansions compendium and the Move, Battle, retreat and FAQ sections of the base rules. The older Crawling Chaos sheet disagrees about Emissary. This build uses the supplied compendium.

- A Move costs one Power per different unit. Only Crawling Chaos can cross two connections, including through occupied areas. All units can move into oceans. The FAQ connects the North Atlantic and North Pacific. Retreat uses one adjacent area without opposing battle units. A later Action can move the same unit again.
- Great Cthulhu may Submerge from an ocean with friendly companions in that area and resurface together anywhere on this board as a separate zero-cost Action. Awakening needs a South Pacific gate, regardless of control.
- Crawling Chaos has Flight even for Acolytes. Seek and Destroy concerns Hunting Horrors during pre-battle. Emissary converts an assigned Kill on Nyarlathotep to Pain when no enemy Great Old One is involved. The dice display still reports the actual faces.
- Black Goat’s Avatar swaps Shub-Niggurath with a chosen faction’s monster or cultist. Red Sign permits a Dark Young to control the portal. Fertility Cult allows unlimited summons. Thousand Young requires Shub-Niggurath in play.
- Yellow Sign can gather Byakhee with Shriek. Screaming Dead takes the King and accompanying Undead one edge. He Who Must Not Be Named requires a cultist at the destination. Neither may chain into the other. Desecration checks the pre-placement count and grants an available eligible unit even on failure.

Tests exercise both boards, faction interactions and random play. This is a targeted review, not certification of every rule combination. Expansion factions, alternative maps and physical negotiation procedures are outside these tests.

## First 3D prototype

Start with one Acolyte at a gate and a single Nyarlathotep beside it. Approve silhouettes at the actual board camera distance before rigging more figures. Use the existing art for front and side guides. For Nyarlathotep keep three weight-bearing legs and give the long cranial tentacle its own bone chain. The form is an artistic interpretation. Lovecraft’s Nyarlathotep describes the pharaonic guise and The Haunter of the Dark describes a different avatar.

1. In Blender set the root at the ground between the feet. Build a shared cultist skeleton and four material variations. Use hand-painted color maps with baked shadows and restrained highlights. Try 5,000 triangles for a cultist and 20,000 for the Great Old One as initial budgets.
2. Animate in place at 24 fps. Start with a looping four-second breathing idle, a half-second step, a 0.68-second gate emergence and a short recoil. Keep the feet planted during contact. Leave board translation to the game.
3. Export GLB with named clips. In client/scene.ts load each template once with GLTFLoader, use SkeletonUtils.clone for each rig and AnimationMixer per visible instance. Retain the existing unit IDs, footprint, formation, picking and sprite fallback. Skip billboard rotation for true meshes.
4. Compare 24 and 64 visible figures in a crowded area. Check selection, occlusion, side-on readability, reduced motion and frame time. Expand to the remaining monsters only after the vertical slice works.
