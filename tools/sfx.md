# Sound effects (Epidemic Sound, via Higgsfield)

Use recorded Foley only. Never add AI-generated or synthesized effects. Document each recording and its source here.

Click and select alternate between two real impacts in dice.mp3 at 0.686 and 0.865 seconds. Combat and Desecration play the first 0.98 seconds. The legacy click, select and hover files are unused.

Files go in `client/public/sfx/<name>.mp3`. The game plays whatever is present and skips the rest.
Trim each to the moment (ffmpeg `-ss/-t`, short fades) and keep one-shots under ~3 s.

| name | Epidemic Sound id | title | trim |
|---|---|---|---|
| click | 46216b97-17a4-48ec-a7ec-999132ef096a | UI Click, Confirm, Dull | full |
| hover | 8c530605-52ae-4b6f-9b41-7ce19750e3de | UI Click, Dull, Menu | full, quiet |
| select | 075adeea-1a88-4292-986a-7eefe21110a0 | GUI Menu Button, Select OK, Dark | full |
| error | 22b1439b-9243-46e5-afba-1368aafe4ecf | UI Alert, Error, Buzz 02 | full |
| dice | 27a3dbe8-9009-44d2-8b1a-71ecc0ad9cbf | Wooden Dice x3 on Wooden Board | 0-2.5 s |
| kill | d1794fb2-4a7f-4b30-80f7-be6eeda29b83 | Sword Swipe, Hit Body, Squelch | full |
| pain | a7bb13b6-cdc0-4cb7-b91f-147cd505fb51 | Gore Squish, Squelch | full |
| roar | b4f81d2a-d671-43ed-aa8d-deb27de4eaf6 | Deep Loud Roar | full |
| summon | c5bd2b33-025b-44ad-ab1b-21d41a310f10 | Ghoul Beast Spawn, Manifest | 0-2.5 s |
| recruit | 98562d60-2164-4475-802e-23f630cdb3f2 | Cloth, Handle, Jacket, Suit, Put On | 3.95-5.3 s, louder: a robe drawn on |
| gate | b85c5daf-90f3-4c4a-9970-412737f239b4 | Magical Portal Open 01 | 0-3 s |
| move | d41aefbc-6feb-495c-9fbf-f0607df8e648 | Marching, Small Group, Armor | 0-1.5 s |
| doom | 8466b766-60b6-4f8b-8725-1f7aff917d34 | Grandfather Clock Chime, Church, Dark | 0-4 s |
| ritual | e0fd93e5-808e-4e65-bb81-fcb5c9931a54 | Stinger, Dark Cinematic Choir, Drum Roll 01 | full |
| book | f138f23f-9c86-4748-b820-35d9b10b0a32 | Paper, Handle, Sliding Hand Across, Gentle Movement, Close | 0.02-0.87 s, long fade, highs softened, kept quiet |
| turn | 2f0a40ab-f23a-4927-a911-1d70459d52e7 | Boom, Cinematic, Deep | full |
| dread | 07ef7129-a999-472d-8677-f7f1ba38a357 | Designed, Braam, Resonant Sub, Dark, Soft, Brass | 0-2.6 s, quieter, highs softened. No spoken or whispered words here: George found them out of place |
| submerge | dd37de2f-bd8a-4c84-9a58-868f8dcf8426 | Underwater, Submerge, Bubbles | 0-3 s |
| battle | d106e784-e06e-4673-ae48-a36e145a715d | Boom, Impact, Dark Cinematic Low Hit | full |
| victory | bf28de33-75f1-44eb-b224-00815473b0e3 | Stinger, Choir Riser, Impact | full |
| ambient | 76980552-94f8-4a38-a28b-6e35ccb808e7 | Ambient Horror, Loop (30 s) | full, loop |

## Faction stingers (Epidemic Sound, via Higgsfield)
Played on the turn hand-off and when that faction awakens a Great Old One. Trimmed, faded, normalised.
- `sting-GC.mp3`: "Designed, Eerie, Evil Bass Swell, Short" (epidemic_sound:ad4ea3ad-3b35-4d5e-8e45-f87322071745)
- `sting-CC.mp3`: "Designed, Eerie, Swell, Riser, Ghosty, Wobble Whisper" (epidemic_sound:373b0dd8-4f4d-49de-abc6-17e6d3a96a4e)
- `sting-BG.mp3`: "Creatures, Monster, Alien, Dragon, Voice, Growl, Snarl, Big, Scary" (epidemic_sound:0f371bb5-9a91-461e-8adb-0a4d1217733c)
- `sting-YS.mp3`: "Musical, Stinger, Warped Choir, Vocal Transition, Ghostly, Cinematic Imaging Element, Horror 04", first take only (epidemic_sound:1796cb13-7e16-4eb0-8936-519653c812b7)

## Blows, and the Opener, Sleeper and Windwalker (Epidemic Sound, via Higgsfield)
All recorded or designed library sounds, none generated. Peak-normalised to -2 dB, cut so the hit is at the very start of the file. The game varies the pitch by a few percent each time, and `claw` rotates through three takes.

| name | Epidemic Sound id | title | trim |
|---|---|---|---|
| arcane | 5c5a7cb6-0969-4bc8-a0bd-b3531347b2a0 | Magic, Dark, Impact, Deep, Sustained, Ghostly 01 | 0-1.7 s |
| bolt | 77cce8cd-b59e-4455-ae64-2c39883074d9 | Electricity Magic, Spell, Cast, Impact 01 | 0.5-2.3 s |
| chorus | 80c1e2ea-3e6a-4cb6-8854-b93eca7663ae | Voices, Ethereal Being, Whispers, Scary, Creepy 02 | 0.6-3.8 s |
| claw | 099bc900-f20d-4849-ac0e-24454fe9fd29 | Claw Attack, Scratch, Slash, Swish, Gore 02 | 0.12-0.67 s |
| claw2 | 099bc900-f20d-4849-ac0e-24454fe9fd29 | Claw Attack, Scratch, Slash, Swish, Gore 02 | 1.5-2.05 s |
| claw3 | 099bc900-f20d-4849-ac0e-24454fe9fd29 | Claw Attack, Scratch, Slash, Swish, Gore 02 | 2.93-3.48 s |
| curse | 26b4ce7c-06cf-4a06-8426-cb3621f27ed0 | Magic, Evil, Death, Spell, Arcane, Deep, Impact, Hit | 0-1.8 s |
| freeze | e3f5132f-3e8e-43ff-81a3-fb986455178a | Magic, Ice Freeze Flow, Freezing Spell | 0.4-4.0 s |
| gale | 8a8dbc4c-36c5-4c42-89dd-40ea3443dc84 | Creepy Howling Wind, Screaming | 14.2-19.2 s |
| growl | 956ab89d-8a61-4606-884d-45b0dc7a1dde | Creatures, Monster, Deep Growl 01 | 0.8-2.8 s |
| hiss | cdb0607d-8993-4cd9-b5a4-2c0d75b14a6b | Animals, Snake, Hiss, Short | 0.72-1.72 s |
| horn | d06363f8-75b6-4fd4-bd5d-725b5e2c9fab | War Horn, Ancient, Blast | 0.85-2.85 s |
| ice | 43d57c88-231d-434f-9b70-e3cd06fbb20a | Ice, Freeze Whoosh, Debris 03 | 1-2.2 s |
| portal | 487b253f-9646-491e-902e-8a23900a74bf | Magical Portal, Open 02 | 0.15-4.15 s |
| screech | e1080320-7620-4627-83b6-6868702e64d3 | Creatures, Monster, Scream, Screech, Roar | 0-1.1 s |
| slam | f8a8d469-487a-4c17-9905-f43f4e0e362f | Impact, Troll, Fight, Impact Rock Ground 07 | 0-1.3 s |
| snore | ef3bd97c-bde4-494e-8358-b8d41cc79ba5 | Creatures, Giant Creature, Snoring | 19.4-24.0 s |
| stab | d1b59ed5-5829-4ba5-94d0-5163b56f0a24 | Gore, Stab, Knife, Squelch, Blood 01 | 0-0.5 s |
| sting-OW | 0641788f-cc68-4fce-bce7-4a0535979963 | Magic, Dark, Warp, Spell, Arcane, Eerie 03 | 0-2 s |
| sting-SL | a5e0f7d7-3b2c-42e7-8c48-b8f1a6de26e7 | Creatures, Monster, Deep, Throaty, Growl | 2.2-4.5 s |
| sting-WW | d06363f8-75b6-4fd4-bd5d-725b5e2c9fab | War Horn, Ancient, Blast | 0.55-3.35 s |
| troll | d605522d-3c12-4fad-9b74-ca24e4c6a93b | Creatures, Troll, Rock Giant, Growl, Low 01 | 0.3-2.9 s |
| wave | 6bdd6c4f-31f7-4ee4-8f72-083cbc4121e9 | Big Water Whoosh, Sharp Splash, Wave | 0.75-2.85 s |
| wendigo | c6af4e18-3b9e-481b-9b64-609a92f179a7 | Creatures, Wendigo, Spirit, Vocalizations, Shriek 01 | 0.65-2.35 s |
| wet | 6bde2f07-af21-47df-83e7-f049e33bf499 | Impact, Slap, Drops, Wet 11 | 0.08-0.78 s |
| whoosh | 689b1489-8811-4963-a9af-28187d5c7486 | Whoosh, Deep, Low, Cinematic | 0.5-1.8 s |
| wind | 7c3d2edb-e5eb-4e25-99cb-fbebdc0b2244 | Wind Gust, Howling, Whistling, Polar | 10.9-13.9 s |

## The count between turns, Rituals and your turn (Epidemic Sound, via Higgsfield)
Real recordings, none generated, and played at their own pitch: a scale made by re-pitching one sound is what made these moments sound synthetic. `coin` rotates through three takes and `crack` through two.

| name | Epidemic Sound id | title | trim |
|---|---|---|---|
| flame | e4b16a14-b1c9-4135-8815-35a040164ddd | Fire, Burst, Cinematic, Short, Moving Flame, Swooshes, Fire Gasp 02 | 0.22-1.72 s |
| coin, coin2, coin3 | aba345d3-c8f9-4997-8b23-f7911fd7c09c | Objects, Coin, Wood, Placed | 0.12, 1.2 and 2.05 s, 0.5 s each |
| crack, crack2 | 5cd66b28-7d9f-4879-98db-6611072d8c73 | Rocks, Break, Stones Shattering, Impact Then Break 02 | 1.86-3.36 and 3.96-5.36 s |
| gong | 97fd5207-a419-4bcd-a9d6-cf067dd6f2d3 | Bells, Gong, Big, Deep, Kung Fu, Short, Choked, Hit | 0-1.5 s |
| toll | 10088d51-10f8-444c-b79c-f9c800ba4e58 | Bells, Misc, Undertaker Bell, Gong, Dark, Meme Redesign | 0-4 s |
| handbell | 2fb5789a-0201-425e-9eb0-a3965fe1bfbc | Bells, Handbell, Large, Single | 0-3 s |
| yourturn | 4b211020-f67f-4946-af90-1da2f0778569 | Bells, Misc, Mid Low Tone, Single Hits | 0-2.8 s |
