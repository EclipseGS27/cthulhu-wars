# Cthulhu Wars HUD/UI review (senior UI director)

Live build captured at 1920x1080; read client/main.ts, style.css, scene.ts, fx.ts, audio.ts, dice.ts; studied 20 reference screens in the OpenGame DB. Fonts in the captures fell back to Georgia/system sans because Google Fonts is blocked in the sandbox (see P0-8).

## 1. Verdict: why it feels unsatisfying

1. **The whole HUD is rebuilt on every click.** `render()` sets `hud.innerHTML` on every state change and `drawLabels()` rebuilds every label. Hover and press states never finish, transitions never fire, entrances can't be staged. The UI blinks instead of responding. This is the main technical reason it feels dead; no art fixes it.
2. **The biggest button on your turn says "Pass, lose 8 Power".** The hero button should be the positive forward action (Total War's glowing End Turn, Hearthstone's End Turn). Here the biggest, reddest thing on screen is the self-harm button, and it opens a confirmation dialog.
3. **The board is small, floats in a black void, and the HUD covers it.** At turn start the board spans about y 120-750 with ~330px of empty dark below. The order panel grows over the board and hides the army you are moving (14, 15) or the selected region's army (23). The camera fits the full canvas, so the HUD has no reserved space.
4. **No hierarchy.** Nine same-sized action cards, eight greyed out ("Need a Gate you control"): unavailable options dominate. All type is 11-13px. "Turn 1 / Action phase" is 13px in a corner; whose turn it is shows only as a faint chip outline.
5. **Information shown two or three times.** Region names (painted name + HTML plaque + jump button); Spellbooks (chip pips + "0/6 Spellbooks" box); planned moves (list repeats the unit chips).
6. **Layering bugs.** Region plaques render above modals (First Player dialog) and above the order panel. The Crawling Chaos sheet uses Cthulhu art in its banner.
7. **Generic web-app tells.** Inter + Cinzel everywhere, pastel neon faction colours, underlined hyperlinks in the Codex, rounded chips, a text-only menu ("Sound: on" with no icon). The painted art is mostly thin borders on CSS boxes; the basalt Doom channel is squeezed into a 10px line.
8. **No ceremony.** Hand-off is a 2.6s text banner. Battle dice open in a modal dialog with "Continue", so the climax happens in a popup. The Doom phase has no animation; numbers swap instantly.
9. **"New game…" is in the in-game menu.** A session-ending action belongs behind Esc in a Pause menu as "Abandon game", with confirmation.
10. **The stylesheet is an archaeology dig.** #dock redefined at least 8 times, `!important` 75 times, mobile breakpoints at 680/850/900/1100/1240/1420px, 3 keyframes, one `:active` rule. Dead `altar()`, `turnBox()`, `top()` in main.ts (`altar()` is close to the right idea).
11. **Rules text.** `BOOK` and `REQ_HINT` paraphrased abilities and requirements (fixed since in client/cards.ts; hints may only appear in addition, labelled as advice).

## 2. Reference lessons (screens studied)

1. **The map is the screen; the HUD hugs the edges.** ash-banner/ornate-high-fantasy-world-campaign-grand-strategy-map-gameplay-hud, succession-council/zoomed-in-medieval-coastal-baronies-and-fleet-map-hud: full-bleed map, thin resource strip, compact card bottom-left, one round End Turn bottom-right. Nothing covers the centre.
2. **Armies as portrait rosters, never numbers.** Total War's army card shows every unit as its own tile: the "no x3" rule applied to panels too.
3. **Hero End Turn is round, bottom-right, glowing, positive.** Pass/Retreat is secondary and smaller (Marvel Snap three-lane-snap-duel puts Retreat bottom-left, small, different colour).
4. **One hero gauge, top-centre.** coal-shift-decision/crater-generator-70-c-radial-city-survival-hud (temperature dial), Darkest Dungeon torch gauge. For us: the Doom race.
5. **The tabletop frame holds the HUD.** workshop-board-lethal/tabletop-duel-hud, lantern-card-balance/brass-balance-scale-and-blood-sacrifice-card-play-hud: controls are objects on the table around the board. Put our board on a table and let the bottom band of table carry the controls.
6. **Phase and turn in big display type.** Inscryption's "YOUR TURN · SACRIFICE" across the top at ~48px.
7. **Only what you can do, with outcome previews.** relay-room-cutaway/over-the-shoulder-tactical-shot-chance-hud (XCOM): 6 icon buttons with hotkeys, big "HIT 85%" preview. whiteout-orders/isometric-grid-battle-hud (Into the Breach): intent arrows, Undo beside End Turn. Our "≈1.0 Kill, 2.0 Pain" is buried in a 12px subtitle.
8. **Playability by glow, not greyed lists.** Hearthstone: playable glows green, unplayable doesn't. Slay the Spire: fat targeting arrow, Energy in a big gem.
9. **Decisions as event cards.** succession-council/wax-sealed-royal-event-decree-and-realm-topbar-hud: parchment card, portrait, flavour, two wax-sealed choices. Fits Ritual, First Player direction, Spellbook choice, Harbinger.
10. **Battle and results get their own staging.** XCOM camera cut-ins; ash-banner/post-battle-pyrrhic-victory-army-breakdown-screen (two faction portraits facing, Deployed/Losses/Remaining, narrative line); crypt-stress-threshold victory plate with wax seals.
11. **Map labels exist once and appear on demand.** sovereign-atlas-1444/color-coded-peninsula-duchies-campaign: big painted realm names, small province names, never two labels for one thing. Civ V city plates carry only status.
12. **Juice: count-ups and slams.** Balatro live-hand-scoring-hud: huge numbers that tick on every increment. Marvel Snap: screen-filling burst on stakes change.
13. **Event feed.** ash-banner/coastal-armada-campaign-map-and-events-hud: collapsible top-right feed, small settlement plates with status icons. Model for Chronicle and region plates.

## 3. Redesigned HUD spec (1920x1080, desktop only)

**Core:** put the board on a ritual table. Board occupies y 92-790, x 20-1900. Top band (0-88) and bottom band (800-1080) are table surface; the HUD lives there. The board is only covered by tooltips, ceremonies and battle staging.

### Zone map

| Zone | Rect (x, y, w, h) | Contents |
|---|---|---|
| Z0 Scene | 0,0,1920,1080 | Three.js canvas, table plane under the board (T1), vignette radial-gradient(ellipse at 50% 45%, transparent 55%, #000a 100%) |
| Z1 Menu medallion | 16,22,44,44 | ring.webp + burger glyph; opens Pause menu (same as Esc) |
| Z2 Cartouches seats 1-2 | 72,8,270,72 and 350,8,270,72 | Faction cartouches |
| Z3 Doom Altar | 630,0,660,88 | Hero gauge |
| Z4 Cartouches seats 3-4 | 1298,8,270,72 and 1576,8,270,72 | (3p: 2 left, 1 right; 2p: 1 each side) |
| Z5 System medallions | 1858,8 and 1858,48 (36x36) | Codex (F1), Chronicle (L) |
| Z6 Event feed | 1560,96,344,≤150 | Last 3 log lines, 14px, fade after 6s; click opens Chronicle drawer (right, 420 wide, slides 280ms) |
| Z7 Command Folio | 16,812,600,252 | frame.webp + leather.webp; active faction, armies or selected-region roster |
| Z8 Order Bar | 640,852,860,212 | Context line + medallion row (legal actions only) |
| Z9 Undo | 1640,870,44,44 | ring.webp + undo icon, Ctrl+Z |
| Z10 Seal (End Turn) | centre 1810,958; ⌀172 | Big round seal (A3) |
| Z11 Pass plaque | 1560,1016,150,44 | plaque.webp, press-and-hold 800ms |

Board framing (scene.ts `resize()`): fit the board's projected bounding box into the safe rect x 20-1900, y 92-790, keep the ~31° tilt; `flyTo` may zoom in on selection.

### Faction cartouche (Z2/Z4)
- cartouche.webp, 270x72. Seal medallion 52px on the left edge, overlapping the frame by 8px.
- Line 1: faction name, Alegreya Sans SC 700 15px, faction text colour, letter-spacing .04em.
- Line 2: power.png 22px + numeral 22px 700; doom.png 22px + 22px; gate.png 18px + 18px; Elder Signs only when above 0.
- Six book.webp pips 14px along the bottom edge (owned full colour, missing grayscale(1) brightness(.35)).
- Top-left: order tag I/II/III/IV, 11px; First Player carries token.webp 18px beside it.
- Submerged/captive tags under the stats.
- Active: scale 1.06 (160ms ease-out), inner/outer glow in faction colour, 3px animated ember underline (2.4s linear infinite). Inactive: brightness(.78) saturate(.8).
- Hover: lift 2px; after 150ms a 320px dropdown with the 6 Spellbook requirements in full text, met ones checked. Click opens the faction sheet.
- Delete the separate `#path` box and the "0/6 Spellbooks" panel.

### Doom Altar (Z3) (revive `altar()`)
- Frame A2 (660x88), interior channel x 30-630, y 30-58.
- Line 1 centred above: "TURN 3 · ACTION PHASE", Alegreya Sans SC 600 13px, letter-spacing .12em, #d9c79a; ↻/↺ and "First: Great Cthulhu" in faction colour.
- Channel: track.webp at 600x28; ticks every 5 (11px labels).
- Markers: ring.webp 30px with seal inside, at doom/30; equal values stack vertically ±12px; skull.webp 32px at 30.
- Under: ritual row, token.webp 22px per step (5 6 7 8 9 10, skull); current step ember glow, numeral 14px 700; right-aligned "Next Ritual 5".
- Hover tooltip: each faction's Doom and hidden Elder Sign count, plus full Ritual rule text.

### Command Folio (Z7)
- Header (h 52): seal 40px, faction name IM Fell English SC 24px, Power numeral 36px Alegreya Sans 700 tabular with power.png 28px, status 14px muted ("Take one Action" / "Action taken: end your turn" / "Bonus Action").
- Nothing selected: "Your armies": one army chip per occupied area, 136x84: area name 14px SC, gate.png 16px if you control a gate, one 20x28 standee thumbnail per unit (never x3), wrapping to 2 rows. Click selects and flies there; Tab cycles armies. Replaces `.jump` buttons. Turns 1-2: one dismissable advice line, 14px italic, labelled as advice.
- Region selected: header row 2 "South Pacific" 20px IM Fell + "Ocean" + gate status with controller seal. Roster grouped by faction, one portrait per unit 40x56 with 2px faction frame. Hover: unit tooltip with name, Combat, cost, full ability text. Clicking your own unit enters Move with it picked.

### Order Bar (Z8)
- Context line y 852, 15px Alegreya, #e8dcc0 ("South Pacific: choose an Action" / "Select an army (Tab) or an Area on the map").
- Medallion row y 892, centred: 84x84 socket (A4) with the painted icon at 60px; label under it 13px Alegreya Sans SC, max 2 lines, width 96; cost badge top-right (power.png 16px + 14px 700 numeral on a dark disc); hotkey 1-9 bottom-left 11px; gap 14px.
- Only legal actions are shown. "Unavailable (n)" toggle at the far right (or hold Alt) reveals disabled ones desaturated with reasons in tooltips.
- Region actions first, then a bronze vertical rule, then "Anywhere" actions (Spellbook offerings, Thousand Forms, Ghroth, Desecrate…).
- Rite tooltip: parchment card (A5) 360px wide above the medallion: title 20px IM Fell, cost row, full rules text 15px Alegreya line-height 1.45, outcome preview (Battle: "You 4 dice · expected 0.7 Kill, 1.3 Pain / They 2 dice" as two big numerals; Move: "Gate in South Pacific will be uncontrolled"), reason if unavailable in #e0614f.
- Battle medallions use a red-enamel socket variant.

### Seal (Z10) and Pass (Z11)
- Seal before an action: inert, faction seal 96px centred, "8 POWER" 13px below, not clickable.
- After an action: "END TURN" (IM Fell 26px, 2 lines), faction glow pulses 1.8s ease-in-out; Space triggers; hover 1.04, press .96 + 'select' sound.
- In battle it carries the primary CTA: "CONFIRM LOSSES" / "ROLL" / "FLEE".
- Pass plaque: "Pass · lose 8 Power" 14px; press-and-hold 800ms fills a ring around the plaque with a rising 'whisper'; early release cancels. No dialog.

### Typography (self-host woff2 in client/public/fonts; drop Inter and Cinzel)
| Role | Font | Size |
|---|---|---|
| Ceremony titles | IM Fell English SC | 72/96px, 400 |
| Panel titles, region names, rite titles | IM Fell English SC | 20-26px |
| Labels, buttons, stats | Alegreya Sans SC; numerals Alegreya Sans 700 lining tabular | labels 13-15px (.04-.12em); numbers 22/36/48px |
| Body and rules text | Alegreya (+italic) | 15-16px, line-height 1.45 |

Minimum 11px (track ticks only). Fallback Georgia, serif.

### Colour
| Faction | Pigment (frames/fills) | Text/glow |
|---|---|---|
| GC | #2f7d62 | #8fe0bc |
| CC | #34508f | #a2bfff |
| BG | #8e1f26 | #ff8a78 |
| YS | #a8801f | #f2d27a |

UI bronze #b89a5e, highlight #f0d590, parchment text #e8dcc0, muted #a89c80, danger #e0614f, valid destination #6fd08c, planned move #c9aa6e. Panels always use leather.webp or panel.webp; no flat CSS fills standing in for materials.

### Frame rules
frame.webp only for Folio, Codex, faction sheet, decree cards; cartouche.webp for cartouches; plaque.webp for Pass, hover region name, small labels; ring/token for medallions. No rounded rectangles; no 1px CSS borders around painted art.

### Region labels
- At rest: only a gate marker (gate.png 18px tinted by controller). The painted board already names regions.
- Name plaque only when hovered, selected, a valid move target, or the battle area (fade in 120ms). No unit counts on labels.
- Z-order: #labels 1, #hud 10, dialogs and ceremonies 50; labels at opacity .2 while a ceremony or decree is open.

### Per-state layout
- **Turn start / hand-off:** ceremony (section 4), camera flies to the faction's largest army; Folio shows armies; Order Bar shows Anywhere actions + "Select an army"; Seal inert.
- **Region selected:** flyTo zooms ~25%, area ring glows in faction colour; Folio shows roster; Order Bar fills with 30ms stagger.
- **Moving:** March bar replaces the Order Bar: "Moving from South Pacific", selected units as thumbnails, Power ticker "8 → 5" (old struck, new 36px bronze), "Confirm march" (Enter), "Cancel" (Esc). Pick units by clicking standees (raycast; Shift-click adds all of that type). Valid destinations glow; hovering one shows the arc plus ghost standees. Planned moves only as arcs and "→ North Pacific" tags; delete the duplicate `.plans` list.
- **Battle:** Altar and cartouches fade, letterbox bars, attacker plate left, mirrored defender plate right, dice tray bottom-centre, Seal carries the primary CTA.
- **Doom phase:** Altar scales 1.25 (origin top), board dims 20%; Ritual decree card centred 640x420 (frame.webp + A5).
- **Other decisions** (direction, tie, Spellbook choice, Harbinger, pledges): decree cards centred at y 300. Spellbook choice: one card per remaining book, 220x300, painted icon 96px, name 20px, full text 14px; hover lifts 8px; the picked card flies into the cartouche pip.
- **Opponent's turn (online later):** their cartouche glows with "deciding…"; your bands dim to 70%; camera follows; feed narrates.
- **Game over:** winner GOO art 520px left, "Great Cthulhu rules the Earth" 96px, per-faction table (Doom, revealed Elder Signs, Spellbook pips, Gates, Great Old Ones awakened), wax-seal "Return to title".
- **Pause menu (Esc, Z1):** centred 420x480 folio: Resume, Codex, Chronicle, Settings (master/SFX/ambient sliders, camera reset), "Abandon game…" with hold-to-confirm. No "New game" in play.

## 4. Make it alive

### Motion tokens
--e-out cubic-bezier(.2,.8,.2,1); --e-inout cubic-bezier(.65,0,.35,1); --e-back cubic-bezier(.34,1.56,.64,1); --t-micro 90ms; --t-s 160ms; --t-m 280ms; --t-l 450ms; ceremony 1200-1600ms. Keep prefers-reduced-motion.

### Hover and press
- Medallions: hover translateY(-4px), brightness(1.15), drop-shadow(0 0 14px var(--glow)), 'hover' at .12. Press translateY(1px) scale(.95) + inset shadow, 'click'. Commit: 80ms white flash, a clone of the icon flies to the selected area over 350ms and bursts (8 radial spans), then the state change applies.
- Cartouches: lift 2px; on active change the old one deflates and the new one inflates (280ms --e-back).
- Folio portraits: hover scale 1.08, z-lift, faction rim.
- 3D standees: hover lift 0.06 + emissive rim; selected sways ±2° at 0.6Hz with a ground ring.

### Numbers
All Power and Doom changes count over 500ms with a 'click' tick per step (playbackRate 1.0 + 0.04·step); end with a slam (scale 1.35 → 1, 180ms --e-back) and a glow flash. Spending shows a floating red "-3" rising 24px from the cartouche, 600ms.

### Hand-off ceremony (replaces the banner in announce())
| Time | What |
|---|---|
| 0ms | Veil radial-gradient (faction pigment 35% → #000d), fade 300ms; HUD bands to .25; 'turn' |
| 150ms | Faction GOO art (units/*.webp) slides from x-120 to 0 at 720px tall, left third, 450ms --e-out, on banner A6 |
| 300ms | Faction name IM Fell 72px at x 760 y 420, letter-spacing .3em → .06em over 600ms; "Turn 3 · Action Phase" 18px; "Power 8" counts up from 0 |
| Hold | Wait for click or Space ("Click to take command", 14px, pulsing). Needed for hidden Elder Signs in hotseat; online auto-dismiss after 1.2s |
| Exit | Art slides right and fades 350ms, veil lifts, camera flies to the largest army |

### Battle (replaces the modal dice tray and dock header)
- Entry 900ms: camera dolly to the area (distance ×0.45, ~12° lower), new `stage(area,{dist,tilt})` in scene.ts; 72px letterbox bars slide in 350ms; Altar and cartouches fade; ambient ducks -8dB; 'battle'. Each side's standees form two facing ranks (formation.ts per-faction arcs).
- Plates: attacker x 40 y 88 520x150, defender mirrored at x 1360. Seal, name, "ATTACKER" 13px SC, dice count 48px, portrait strip of every unit, expected results 15px.
- Roll: tray bottom-centre (x 560-1360, y 836-1008), 3D die cubes 56px with bone texture (A7). Attack then defence, 38ms stagger; each landing a 'dice' tick and 2px nudge; tallies slam in at 40px (Kills then Pains, 180ms --e-back, 120ms apart).
- Assign losses by clicking standees (Safe → Pain → Kill) with a decal above (skull 28px or pain arrow). Folio list stays as fallback. Seal shows "CONFIRM LOSSES (2/2 Kills)".
- Resolution: Killed standees topple (rotation.x to -90° 300ms), sink 0.3, fade 400ms, 'kill', red flash on the area ring. Pained standees arc to their retreat area over 500ms, 'pain'.
- Outro: centred plate (A5) 1.8s, "Battle of West Africa" 32px, "Crawling Chaos: 2 Kills · Black Goat: 1 Pain"; letterbox retracts, camera returns.

### Doom phase
Title card "Doom Phase", then per faction each controlled gate emits an ember that flies to that faction's Altar marker (450ms bezier); the marker steps +1 with a rising-pitch 'doom' tick; 120ms stagger, max 1.2s per faction. Ritual decree: red wax perform button (btn-red + skull seal), press-and-hold 700ms. On perform: 'ritual', board light dips to 40% and recovers over 800ms, 2px shake 300ms, Elder Signs fly into the cartouche, ritual token advances with a glow trail. Instant Death: skull pulses red at 1Hz, 6px shake.

### Rewards
- Spellbook earned: card flies to the pip, pip ignites (brightness 3 → 1, 600ms), 'book', 40-span gold dust.
- Awaken: keep the big title card + flyTo with FOV punch (38° → 35° → back, 400ms), standee rises from y -1 to 0 over 700ms --e-back, 'roar'.
- Gate built: gate scales 0 → 1.1 → 1 over 500ms, faction-colour ring shockwave.
- Summon/recruit: standee drops from y+1.5 with a bounce over 400ms, dust puff.

### Ambient board life
Candle lights flicker (intensity × (1 + 0.06·noise(t))); slow fog over oceans (opacity .12, scrolling UV); controlled gates emit a faint upward particle stream in the controller's colour (12 sprites each).

### Sound sync
StereoPannerNode per play (pan = (screenX/1920·2 − 1)·0.6); `duck(db, ms)` for ambient (battle -8dB, ceremonies -4dB); hover .12, click .35, select .5; fire sounds at the visual impact frame (dice on landing, kill on topple, doom on marker arrival). Optional 4 faction stingers (1.5s) for hand-off.

### Keyboard
1-9 order medallions; M Move; B Battle; Tab/Shift+Tab cycle armies; Enter confirm; Esc back/cancel/pause; Space end turn (when lit); Ctrl+Z undo; F1 Codex; L Chronicle; hold Alt to show unavailable actions.

## 5. Assets (Higgsfield, ~7 images ≈ 5.3 credits)

Shared style suffix: "dark oil painting, Lovecraftian 1920s occult, aged bronze with verdigris patina, muted palette with ember and sickly-green highlights, painterly brushwork, dramatic chiaroscuro, no text, no letters, no watermark". Remove backgrounds where transparency is needed; save webp in client/public/hud/ui/.

| ID | File / size | Prompt direction | Use |
|---|---|---|---|
| T1 | table.webp 2048x1152 | Top-down ancient black basalt ritual table, wet stone, carved runic channels near the outer edges, melted black candle wax and bone fragments at the margins, plain dark centre (covered by the map), cold candlelight from top-left | Three.js plane under the board (1.25x), bottom-band surface, #stage background |
| A2 | altar-frame.webp 1320x176 | Long horizontal ornate bronze reliquary housing for a gauge, top-centre crown ornament with a closed-eye keystone, tentacle filigree tapering to both ends, empty pure-black recessed channel, symmetrical, front view | Doom Altar frame (shown 660x88) |
| A3 | seal.webp 512x512 | Heavy circular bronze seal medallion, raised border of coiled tentacles and runes, deep recessed empty dark-enamel centre, verdigris in the crevices, front view | End Turn seal |
| A4 | socket.webp 256x256 | Small round recessed bronze button socket, bevelled lip, four tiny rivets, dark teal enamel well, worn edges, front view | Order medallions (red variant via hue-rotate) |
| A5 | vellum.webp 900x1200 | Aged vellum card, torn uneven edges, bronze corner clasps, faint occult watermark sigils, red wax seal bottom-centre, blank writing area, front view | Rite tooltips, decree cards, battle outro, Spellbook choice cards (border-image slice ~120) |
| A6 | banner.webp 700x1400 | Tall torn black cloth war banner on a bronze crossbar, frayed bottom, faint embroidered eldritch border, empty centre, front view | Hand-off backdrop (tinted per faction) |
| A7 | bone-die.webp 512x512 | Single square face of a carved yellowed bone die, flat front view, subtle cracks and grime, slightly rounded edges, empty face | Die face texture |

Reuse everything else (GOO portraits, action icons, ring, token, skull, cartouche, plaque, divider, leather, frame, track).

## 6. Prioritised plan

### P0: structure and hierarchy
- **P0-1 Persistent HUD zones with keyed updates** (main.ts render, drawLabels). Fixed containers created once (#altar, #cartouches, #folio, #orders, #seal, #feed, #ceremony); each re-renders only when its state slice changes; stable per-zone handlers; labels created once and updated in place. Accept: hovering produces no DOM replacement; :active is visible; selection only re-renders #folio and #orders.
- **P0-2 New layout** (topbar → cartouches + altar; delete top(), turnBox(), objectives(), #path; dock → folio + orders; fresh desktop-only hud.css with tokens, no media queries, no !important). Accept: every zone within ±4px of the table; nothing overlaps the board rect except tooltips and ceremonies.
- **P0-3 Camera framing and table** (scene.ts resize fits the safe rect; table plane T1; eased flyTo with zoom). Accept: board within x 20-1900, y 92-790 on load; no black void.
- **P0-4 Seal and Pass** (endButton → seal + hold-to-confirm Pass, no dialog). Accept: nothing red or large invites passing before an action; Space ends turn after; Pass needs an 800ms hold.
- **P0-5 Order Bar** (legal-only medallions, full-text rite tooltips from the card text, hotkeys 1-9, Alt reveals unavailable). Accept: in the enemy-region case only Move shows; tooltips show unabridged text.
- **P0-6 Layering and labels** (labels never above dialogs or panels; gate markers at rest, names on hover/selection/targeting).
- **P0-7 Pause menu** (Esc/Z1; remove New game; "Abandon game" hold-to-confirm; volume sliders). Accept: no one-click session-ending option during play.
- **P0-8 Fonts and colour** (self-host IM Fell English SC, Alegreya Sans SC, Alegreya Sans, Alegreya; remove Google Fonts link; pigment/text faction colours). Accept: no Inter or Cinzel; nothing under 13px except track ticks.

### P1: feel and ceremony
- P1-1 Count-up/slam utility (juice.ts) for Power, Doom, dice tallies with rising tick.
- P1-2 Hand-off ceremony (announce → ceremony, A6), waits for a click in hotseat.
- P1-3 Battle staging with no modal (plates, tray, standee raycast assignment, topple/arc animations, faction ranks).
- P1-4 Decree cards for direction, tie, ritual (hold to perform), Spellbook choice (flies to cartouche), Harbinger, pledges (A5).
- P1-5 Doom phase ember sequence.
- P1-6 Board picking for Move (raycast, ghost preview, March bar; delete .plans).
- P1-7 Sound sync (panner, duck, impact timing).
- P1-8 Event feed + Chronicle drawer.

### P2: polish
- P2-1 Title screen: full-bleed key art, four GOO standees ~420px along the bottom, IM Fell logo 120px, Begin as the seal, Continue first when a save exists.
- P2-2 Codex as a two-page grimoire (1440x860, TOC left, bronze SC tabs, 300ms page turn).
- P2-3 Faction sheet: per-faction banner art (fix Cthulhu art on the Crawling Chaos sheet), full Spellbook text expanded by default.
- P2-4 Game over results screen.
- P2-5 Ambient board life.
- P2-6 Opponent "deciding…" state for online.
- P2-7 Optional faction stingers.

Screenshots referenced (10-24) are from the review session.
