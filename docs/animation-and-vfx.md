# Animation and effects: what makes them good, and how this game does it

Notes from 17 web searches and page reads (some pages in full, others only as search extracts), and the rules taken from them. Files: `tools/moves.py` (every pose), `tools/creature.py` (bakes them), `client/models.ts` (plays them), `client/vfx.ts` (effects), `client/strikes.ts` (what each attack does), `client/post.ts` (lens), `tools/fluid/` (smoke, fire, ink and water).

## Animation

| Rule | Where it comes from | Here |
|---|---|---|
| Beginners start and stop everything on the same frame. Hips and head lead, limbs and cloth trail. | Cooper, 12 principles in games | `finish()`: each joint chases its pose on its own spring, from hips (fast, damped) to tails (slow, ringing) |
| Anticipation, one unmistakable attack, recovery. The wind-up pose must look nothing like the attack. | GDKeys, Anatomy of an Attack | Every attack in `moves.py` is 5 to 12 strong poses, the wind-up opposite to the blow |
| Overshoot the extreme, then settle. Hold key poses longer than feels natural. | Overwatch (Gibson, GDC 2016) | `snap` into the pose, spring overshoot, a held pose that still breathes |
| A blow is fast in and slow out. Bigger hit, longer wind-up. | Cooper; Monster Hunter breakdown | 0.08 to 0.12 s in, 0.2 to 0.5 s hold. Acolytes wind up 0.3 to 0.6 s, gods about 1 s |
| Weight lives in the hips and feet. | Cooper; creature animation notes | Feet stay planted by inverse kinematics and take real steps (`lft`, `rft`) |
| Keep volume when squashing. | Cooper | `sq` thins the body as it stretches |
| Perfect symmetry looks stiff. | Overwatch summary | Offsets between arms, a look round that holds and then moves, one gesture per idle |
| Soft parts lag behind the bone that carries them. | Velocity Skinning (arXiv 2104.04934) | A sprung copy of the skeleton pulls cloth, fur and fat (`_soft`, `Drag`) |
| Show the victim. | Hit-feel studies | A `Hurt` clip, a flash, a shove, blood |

## Effects

| Rule | Where it comes from | Here |
|---|---|---|
| Gather, climax, dissipate. Parts must not vanish together. | 80 Level; Riot VFX style guide | `gather()` before the blow, layers with different lives after it |
| Peak in the first quarter, then get out of the way. | Riot | Sparks 0.4 s, trails 0.3 s, smoke about 1 s, ground marks 2 to 3 s |
| Brightest at the centre, one hue family, dark matter beside the light. | Riot | Each faction has one hue, an edge colour, a smoke and a dark |
| Slash marks are custom crescents on the weapon's path: sharp front, torn tail. | Genshin breakdown; flipfx | `slash()` follows the limb's real path, measured by distance, eroded by noise |
| Break shapes up instead of fading them. | RzFX; particlefx.studio | Erosion in every shader, including the dying creatures |
| Smoke needs a lit side. | realtimevfx; Battlefront II (Schreibt) | Flipbooks store light from two sides plus heat, and are tinted and lit in the game |
| Visible rings look cheap. Bend the air instead. | realtimevfx | `ripple()` refracts the picture |
| Freeze, shake and sound carry the impact. Freeze under 0.2 s, shake falls off by its square. | Game-feel survey (arXiv 2208.06155) | 0.05 to 0.11 s hit stop, trauma squared, one weight per blow driving everything |

## Sources
- https://www.gamedeveloper.com/production/the-12-principles-of-animation-in-video-games
- https://evasokolova.wordpress.com/2016/04/03/gdc-overwatch-animation-talk-summary/
- https://arxiv.org/abs/2104.04934 (Velocity Skinning)
- https://arxiv.org/abs/2208.06155 (impact feel)
- https://simonschreibt.de/gat/battlefront-ii-layered-explosion/
- https://www.vfxapprentice.com/blog/genshin-impact-stylized-vfx-breakdown
- GDKeys "Anatomy of an Attack", the Riot Games VFX style guide, 80 Level interviews (Overwatch, Monster Hunter, Tripolitis), Gnomon, flipfx.app, RzFX, particlefx.studio and realtimevfx.com threads

## Working on it
- Change a pose in `tools/moves.py`, then `python tools/creature.py NAME raw.glb --preview out.png`. The hit times go to `client/public/models/moves.json` by themselves.
- Smoke and water: `gcc -O3 -march=native -ffast-math tools/fluid/fluid.c -o fluid -lm`, `./fluid blast blast.raw` and so on for each kind, then `python tools/fluid/pack.py DIR`.
- `?plain` in the address turns the lens (bloom, air shock) off. A machine that stays under about 22 frames a second loses it automatically. Reduced motion in the system settings skips the effects.
