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
| recruit | 6d78213c-aca5-40ff-8b40-695a639274ea | Whisper, Ghostly, Haunted Ship 02 | 0-1.5 s |
| gate | b85c5daf-90f3-4c4a-9970-412737f239b4 | Magical Portal Open 01 | 0-3 s |
| move | d41aefbc-6feb-495c-9fbf-f0607df8e648 | Marching, Small Group, Armor | 0-1.5 s |
| doom | 8466b766-60b6-4f8b-8725-1f7aff917d34 | Grandfather Clock Chime, Church, Dark | 0-4 s |
| ritual | e0fd93e5-808e-4e65-bb81-fcb5c9931a54 | Stinger, Dark Cinematic Choir, Drum Roll 01 | full |
| book | 1f102216-9c1e-4036-a692-60d57cd8fc03 | Book Page Turn | 0-1.2 s |
| turn | 2f0a40ab-f23a-4927-a911-1d70459d52e7 | Boom, Cinematic, Deep | full |
| whisper | 9179e59c-78e3-4a0a-9a9a-a152192b94ba | Whisper, Ghostly, Evil, Haunted Ship 03 | 0-2 s |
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
