"""Opener of the Way, Sleeper and Windwalker: skeletons and hand-keyed clips for creature.py. Nothing here uses Tripo motion."""
import math
from creature_clips import S, smooth, both, biped, mass, own, column, pair, arms, ragged, GOO, MOB, MAN
def keyed(e, t, keys): return e([(k[0], (k[1],), *k[2:]) for k in keys], t)[0]
def window(t, a, b, c, d): return smooth(a, b, t) * (1 - smooth(c, d, t))

# ---------------------------------------------------------------- Opener of the Way
def dagger_attack(e):
    """Lifts the knife high, then buries it with the whole body behind it."""
    D = 1.7
    def f(t):
        up = keyed(e, t, [(0, 0), (.45, 1), (.62, 1.05), (.8, 0, 1), (D, 0)]); hit = keyed(e, t, [(0, 0), (.62, 0), (.8, 1, 1), (1.1, .92), (D, 0)]); r = S(t, .1, 2) * window(t, .8, .82, .95, 1.1)
        return {'move': (-.04 * up + .11 * hit, 0, .01 * up - .07 * hit), 'Waist': (r, -7 * up + 9 * hit, -8 * up + 14 * hit), 'Spine01': (0, -6 * up + 7 * hit, -9 * up + 15 * hit), 'Spine02': (0, -5 * up + 5 * hit, -8 * up + 14 * hit), 'Head': (0, -8 * up - 16 * hit, 14 * up - 12 * hit),
                'R_Upperarm': (-14 * up, -34 * up + 62 * hit, 8 * hit), 'R_Forearm': (0, -14 * up + 22 * hit, 0), 'R_Hand': (0, -20 * up - 14 * hit, 0), 'L_Upperarm': (10 * up, -26 * up + 24 * hit, 0), 'L_Forearm': (0, -18 * up, 0)}
    return D, f
def mutant_attack(e):
    """Drags the tentacle arm back and cracks it across like a whip, twice."""
    D = 2.0
    def f(t):
        z = keyed(e, t, [(0, 0), (.4, 1), (.52, 1.05), (.72, -1, 1), (.9, -.9), (1.1, .55), (1.18, .6), (1.36, -1.05, 1), (1.6, -.7), (D, 0)]); lift = keyed(e, t, [(0, 0), (.45, 1), (.72, .75, 1), (1.12, 1.15), (1.36, .6, 1), (D, 0)]); b, a = max(0, z), max(0, -z)
        return {'move': (-.03 * b + .07 * a, .03 * z, -.03 * a), 'Waist': (4 * z, 8 * a - 4 * b, 17 * z), 'Spine01': (3 * z, 7 * a - 4 * b, 17 * z), 'Spine02': (0, 6 * a, 16 * z), 'NeckTwist01': (0, -4 * a, -14 * z), 'Head': (0, -10 * a, -20 * z),
                'L_Upperarm': (54 * lift, -30 * lift - 24 * a, 34 * b - 50 * a), 'L_Forearm': (12 * b, -14 * lift, 40 * b - 46 * a), 'L_Hand': (0, -10 * lift, 34 * b - 40 * a), 'R_Upperarm': (-18 * lift, 18 * a - 10 * b, 0), 'R_Forearm': (0, -20 * lift, 0)}
    return D, f
def abomination_attack(e):
    """Throws all its arms wide, the breast splits, and it folds shut on whatever stands there."""
    D = 2.2
    def f(t):
        o = keyed(e, t, [(0, 0), (.6, 1), (.85, 1.08), (1.02, 0, 1), (D, 0)]); c = keyed(e, t, [(0, 0), (.85, 0), (1.02, 1, 1), (1.2, .8), (1.34, 1.08, 1), (1.6, .8), (D, 0)]); r = S(t, .13, 3) * window(t, .45, .6, .85, .95) + S(t, .11, 3) * window(t, 1.02, 1.05, 1.4, 1.6)
        p = {'move': (-.06 * o + .14 * c, 0, .015 * o - .08 * c), 'swell': 1 + .05 * o, 'Waist': (r, -11 * o + 13 * c, r), 'Spine01': (0, -10 * o + 13 * c, 0), 'Spine02': (r, -9 * o + 12 * c, 0), 'NeckTwist01': (0, -10 * o + 8 * c, 0), 'Head': (r, -10 * o + 10 * c, 0)}
        both(p, 'Upperarm', 44 * o - 6 * c, -18 * o - 34 * c, 26 * o - 40 * c); both(p, 'Forearm', 10 * o, -16 * o - 12 * c, 20 * o - 34 * c); both(p, 'Hand', 0, -24 * o + 20 * c, 0); return p
    return D, f
def spawn_attack(e):
    """Bellows, then tramples: a string of heavy hops, each landing further on."""
    D = 2.5
    def f(t):
        k = window(t, .55, .7, 1.75, 1.95); hop = abs(math.sin((t - .55) * math.pi / .3)) * k; side = math.cos((t - .55) * math.pi / .3) * k; go = keyed(e, t, [(0, 0), (.45, -.06), (.6, -.05), (1.75, .2), (1.95, .19), (D, 0)]); roar = window(t, .05, .4, .55, .7)
        return {'move': (go, side * .012, .075 * hop), 'swell': 1 + .05 * roar - .03 * (1 - hop) * k, 'Hip': (side * 5, 3 * k, side * 5), 'Waist': (side * 5, -5 * roar + 5 * k, side * 4), 'Spine01': (side * 4, -7 * roar + 6 * k, 0), 'Spine02': (0, -8 * roar + 6 * k, -side * 5), 'Head': (S(t, .12, 3) * roar, -18 * roar + 9 * k, -side * 9)}
    return D, f
def yog_clips(e):
    """The Key and the Gate: globes breathing in and out of phase, no front and no back. He strikes by opening."""
    c = mass(e); L = 6.0
    def idle(t):
        return {'move': (0, 0, .012 + S(t, L / 2, .01)), 'swell': 1 + S(t, L / 3, .014), 'Hip': (0, 0, S(t, L, 5)), 'Waist': (S(t, L, 2.2), S(t, L, 2.2, .25), S(t, L, 5, -.1)), 'Spine01': (S(t, L, 2.8, -.1), S(t, L, 2.8, .15), S(t, L, 6, -.2)), 'Spine02': (S(t, L, 3.4, -.2), S(t, L, 3.4, .05), S(t, L, 7, -.3)), 'Head': (S(t, L / 2, 4, -.2), S(t, L / 2, 4), S(t, L, 9, -.35))}
    D = 3.0
    def attack(t):
        z = keyed(e, t, [(0, 0), (.9, -70), (1.15, -78), (1.9, 330, 1), (2.4, 360), (D, 360)]); sq = keyed(e, t, [(0, 1), (.9, .86), (1.15, .84), (1.42, 1.2, 1), (1.65, 1.1), (1.9, 1.13), (D, 1)]); up = keyed(e, t, [(0, 0), (.9, -.02), (1.42, .13, 1), (1.9, .1), (2.3, 0, 1), (D, 0)]); w = window(t, 1.1, 1.4, 1.8, 2.6); lag = keyed(e, t, [(0, 0), (.9, 16), (1.4, -34, 1), (1.95, -20), (2.3, 12), (D, 0)])
        return {'move': (0, 0, .012 + up), 'swell': sq, 'Hip': (0, 0, z), 'Waist': (S(t, .5, 6) * w, S(t, .5, 6, .25) * w, lag * .5), 'Spine01': (S(t, .5, 7, -.15) * w, S(t, .5, 7, .1) * w, lag * .6), 'Spine02': (S(t, .5, 8, -.3) * w, S(t, .5, 8, -.05) * w, lag * .7), 'Head': (S(t, .4, 11) * w, S(t, .4, 11, .25) * w, lag * .8)}
    return {'Idle': (L, idle), 'Attack': (D, attack), 'Death': c['Death']}

# ---------------------------------------------------------------- Sleeper
def idol_attack(e):
    """Raises the idol over his head, shaking, and thrusts it at the enemy."""
    D = 2.1
    def f(t):
        u = keyed(e, t, [(0, 0), (.6, 1), (.95, 1.04), (1.15, .32, 1), (1.5, .36), (D, 0)]); th = keyed(e, t, [(0, 0), (.95, 0), (1.15, 1, 1), (1.5, .95), (D, 0)]); r = S(t, .09, 1.8) * window(t, .5, .65, .9, 1.0)
        p = {'move': (-.03 * u * (1 - th) + .08 * th, 0, -.03 * th), 'Waist': (r, -7 * u + 14 * th, 0), 'Spine01': (0, -7 * u + 10 * th, 0), 'Spine02': (0, -7 * u + 8 * th, 0), 'Head': (r, -22 * u + 4 * th, 0)}
        both(p, 'Upperarm', 0, -58 * u - 16 * th, 0); both(p, 'Forearm', 0, -4 * u + 10 * th, 0); both(p, 'Hand', 0, 34 * u, 0); return p
    return D, f
def wizard_attack(e):
    """Sweeps the free hand up, lifts the staff and drives its foot into the ground."""
    D = 2.2
    def f(t):
        u = keyed(e, t, [(0, 0), (.65, 1), (.9, 1.06), (1.08, -.12, 1), (1.3, -.08), (D, 0)]); h = keyed(e, t, [(0, 0), (.9, 0), (1.08, 1, 1), (1.45, .9), (D, 0)]); c = keyed(e, t, [(0, 0), (.6, 1), (.95, 1), (1.15, -.6, 1), (1.5, -.5), (D, 0)])
        return {'move': (.03 * h, 0, .012 * max(0, u) - .035 * h), 'Waist': (0, -5 * u + 4 * h, 9 * c), 'Spine01': (0, -5 * u + 3 * h, 9 * c), 'Spine02': (0, -5 * u + 2 * h, 7 * c), 'Head': (0, -12 * u - 6 * h, -14 * c),
                'L_Upperarm': (12 * u, -40 * u, 0), 'L_Forearm': (0, -10 * u, 0), 'L_Hand': (0, 48 * u, 0), 'R_Upperarm': (-26 * max(0, c), -26 * c, 0), 'R_Forearm': (0, -20 * max(0, c) + 34 * max(0, -c), 0), 'R_Hand': (0, 24 * max(0, -c), 0)}
    return D, f
def cobra(e):
    """Sways like a cobra to a flute; strikes with the head alone, faster than the robe can follow."""
    m = mass(e); L = 3.6
    def idle(t): return {'move': (0, S(t, L, .006), 0), 'Waist': (S(t, L, 1.2), S(t, L / 2, .8), 0), 'Spine01': (S(t, L, 1.6, -.1), S(t, L / 2, 1), 0), 'Spine02': (S(t, L, 2, -.2), 0, S(t, L, 2)), 'NeckTwist01': (S(t, L, 5, -.25), S(t, L / 2, 3), S(t, L, 4)), 'Head': (S(t, L, -4, -.25), S(t, L / 2, 4, .1), S(t, L, 6, .1)), 'Tail1': (0, 0, S(t, L / 2, 9)), 'swell': 1 + S(t, L / 2, .005), 'L_Upperarm': (0, S(t, L / 2, 1.2), 0), 'R_Upperarm': (0, S(t, L / 2, 1.2), 0)}
    D = 1.9
    def attack(t):
        b = keyed(e, t, [(0, 0), (.6, 1), (.78, 1.1), (.9, 0, 1), (D, 0)]); a = keyed(e, t, [(0, 0), (.78, 0), (.9, 1, 1), (1.08, .9), (1.3, .15), (D, 0)]); w = math.sin(t * 12) * window(t, .05, .25, .55, .75)
        return {'move': (-.04 * b + .08 * a, w * .012, 0), 'Waist': (w * 3, -6 * b + 9 * a, 0), 'Spine01': (w * 4, -7 * b + 11 * a, 0), 'Spine02': (w * 5, -9 * b + 14 * a, w * 4), 'NeckTwist01': (w * 9, -26 * b + 44 * a, w * 6), 'Head': (-w * 8, 30 * b - 34 * a, w * 9), 'Tail1': (0, 0, 40 * b - 46 * a),
                'L_Upperarm': (22 * a, 12 * b - 14 * a, 24 * a), 'R_Upperarm': (-22 * a, 12 * b - 14 * a, -24 * a)}
    return {'Idle': (L, idle), 'Attack': (D, attack), 'Death': m['Death']}
def formless_attack(e):
    """Stretches up out of its own puddle, gapes, and snaps down twice."""
    D = 2.3
    def f(t):
        u = keyed(e, t, [(0, 0), (.55, 1), (.75, 1.06), (.92, 0, 1), (1.2, .55), (1.3, .6), (1.45, 0, 1), (D, 0)]); a = keyed(e, t, [(0, 0), (.75, 0), (.92, 1, 1), (1.2, .1), (1.3, .05), (1.45, 1.05, 1), (1.7, .8), (D, 0)]); b = math.sin(t * 19) * 3 * window(t, .9, 1, 1.6, 2.1)
        return {'move': (-.02 * u + .05 * a, 0, 0), 'swell': 1 + .09 * u - .05 * a, 'Waist': (b, -9 * u + 13 * a, 0), 'Spine01': (-b, -11 * u + 17 * a, 6 * a), 'Spine02': (b, -13 * u + 22 * a, 0), 'Head': (0, -20 * u + 34 * a, b), 'L_Upperarm': (30 * u, -20 * u - 26 * a, 26 * u - 30 * a), 'R_Upperarm': (-30 * u, -20 * u - 26 * a, -26 * u + 30 * a), 'L_Forearm': (0, -16 * u, -34 * a), 'R_Forearm': (0, -16 * u, 34 * a)}
    return D, f
def toad_clips(e):
    """Tsathoggua cannot be bothered: he breathes, nods, and swats whatever wakes him with the back of one paw before he drops his belly on it."""
    m = mass(e); L = 5.0
    def idle(t):
        nod = keyed(e, t, [(0, 0), (3.2, 1), (3.5, 1.1), (3.9, -.12), (4.4, .04), (L, 0)])
        return {'swell': 1 + S(t, L / 2, .012), 'Waist': (S(t, L, .8), S(t, L / 2, -1.4), 0), 'Spine02': (0, S(t, L / 2, -1.6), 0), 'Head': (S(t, L, 2), 8 * nod, S(t, L, 2.5, .2)), 'L_Upperarm': (S(t, L / 2, 1.8), 0, 0), 'R_Upperarm': (S(t, L / 2, -1.8), 0, 0)}
    D = 3.0
    def attack(t):
        wake = window(t, .1, .5, 2.2, 2.9); w = keyed(e, t, [(0, 0), (.75, 1), (.95, 1.06), (1.15, -1, 1), (1.4, -.9), (1.75, 0), (D, 0)]); f = keyed(e, t, [(0, 0), (1.4, 0), (1.7, -.7), (1.8, -.75), (1.98, 1, 1), (2.25, .85), (D, 0)]); j = math.sin(t * 21) * window(t, 1.98, 2.0, 2.2, 2.8); b, a = max(0, w), max(0, -w)
        return {'move': (.02 * a - .03 * max(0, -f) + .1 * max(0, f), 0, .05 * max(0, -f)), 'swell': 1 + .045 * max(0, -f) + .02 * j - .03 * max(0, f), 'Waist': (2 * j, -5 * max(0, -f) + 13 * max(0, f), -15 * b + 16 * a), 'Spine02': (0, -7 * max(0, -f) + 13 * max(0, f), -13 * b + 15 * a), 'Head': (3 * j, -9 * wake - 6 * max(0, -f), 16 * b - 14 * a),
                'R_Upperarm': (-22 * b - 12 * a, -14 * b - 26 * a, -12 * b + 30 * a), 'R_Forearm': (0, -44 * b - 34 * a, 34 * a - 20 * b), 'R_Hand': (0, -20 * b, 24 * a), 'L_Upperarm': (30 * max(0, -f) + 8 * b, -20 * max(0, -f) - 20 * max(0, f), 0), 'L_Forearm': (0, -10 * abs(f), 0)}
    return {'Idle': (L, idle), 'Attack': (D, attack), 'Death': m['Death']}

# ---------------------------------------------------------------- Windwalker
def horn_attack(e):
    """Lifts the horn to the dark of his hood and blows; the note shakes him."""
    D = 2.4
    def f(t):
        u = keyed(e, t, [(0, 0), (.55, 1), (1.75, 1), (D, 0)]); b = window(t, .72, .85, 1.6, 1.8); q = S(t, .085, 1.4) * b; inh = window(t, .3, .6, .68, .8)
        return {'move': (-.03 * inh + .035 * b, 0, .008 * u), 'swell': 1 + .02 * inh, 'Waist': (q, -9 * inh + 4 * b, 0), 'Spine01': (0, -9 * inh + 4 * b, 0), 'Spine02': (q, -8 * inh + 3 * b, 0), 'Head': (0, -16 * u + 6 * b, 0),
                'R_Upperarm': (-20 * u, -62 * u, 14 * u), 'R_Forearm': (0, -34 * u + q, 12 * u), 'L_Upperarm': (34 * b, -14 * u, 0), 'L_Forearm': (0, -30 * b, 0), 'L_Hand': (0, -20 * b, 0)}
    return D, f
def wendigo_attack(e):
    """Sinks onto its haunches, springs, and rakes down with both long arms."""
    D = 2.0
    def f(t):
        c = keyed(e, t, [(0, 0), (.45, 1), (.58, 1.08), (.7, 0, 1), (.98, 0), (1.06, .8, 1), (1.35, .6), (D, 0)]); air = 4 * max(0, (t - .64) * (1.0 - t)) / .36 ** 2 if .64 < t < 1.0 else 0; go = keyed(e, t, [(0, 0), (.5, -.07), (.62, -.07), (1.0, .17), (1.35, .15), (D, 0)]); rk = keyed(e, t, [(0, 0), (.58, .3), (.85, 1), (1.02, -1, 1), (1.3, -.8), (D, 0)]); up, dn = max(0, rk), max(0, -rk); k = window(t, .62, .68, .96, 1.02)
        p = {'move': (go, 0, -.1 * c + .17 * air), 'plant': 1 - k, 'Waist': (0, 12 * c - 9 * k, 0), 'Spine01': (0, 9 * c - 10 * up + 9 * dn, 0), 'Spine02': (0, 7 * c - 10 * up + 10 * dn, 0), 'NeckTwist01': (0, -12 * c, 0), 'Head': (0, -14 * c - 14 * up - 6 * dn, 0)}
        both(p, 'Upperarm', 16 * up + 6 * dn, -126 * up - 34 * dn + 26 * c * (1 - dn), 0); both(p, 'Forearm', 0, -26 * up + 6 * dn, 0); both(p, 'Hand', 0, -26 * up + 22 * dn, 0); both(p, 'Thigh', 0, -26 * k, 0); both(p, 'Calf', 0, 48 * k, 0); return p
    return D, f
def gnoph_attack(e):
    """Drops onto its middle limbs, charges, and tosses its head to hook with the horn."""
    D = 2.2
    def f(t):
        dn = keyed(e, t, [(0, 0), (.4, -.5), (.62, .9), (.95, 1.05), (1.12, -.9, 1), (1.4, -.7), (D, 0)]); go = keyed(e, t, [(0, 0), (.45, -.09), (.6, -.08), (1.0, .2, 1), (1.4, .17), (D, 0)]); st = S(t, .16, 4) * window(t, .55, .65, .95, 1.05); lo, hi = max(0, dn), max(0, -dn)
        p = {'move': (go, 0, -.07 * lo + abs(S(t, .32, .025)) * window(t, .55, .65, .95, 1.05)), 'Waist': (st, 20 * lo - 9 * hi, st), 'Spine01': (0, 18 * lo - 9 * hi, 0), 'Spine02': (0, 13 * lo - 9 * hi, 0), 'NeckTwist01': (0, 8 * lo - 14 * hi, 0), 'Head': (0, 16 * lo - 34 * hi, 12 * hi)}
        both(p, 'Upperarm', 26 * hi, -34 * lo - 30 * hi, 0); both(p, 'Forearm', 0, -24 * hi, 0); return p
    return D, f
def rhan_clips(e):
    """Rhan Tegoth sits like an idol; only the claws and the trunk are awake."""
    m = mass(e); L = 4.4
    def idle(t):
        p = {'swell': 1 + S(t, L / 2, .009), 'Waist': (S(t, L, 1.1), S(t, L / 2, 1), 0), 'Spine02': (S(t, L, 1.4, -.1), S(t, L / 2, 1.2), 0), 'Head': (S(t, L, 2.5), S(t, L / 2, 2, .1), S(t, L, 4, .1)), 'Tail1': (S(t, L, 3), S(t, L / 2, 5), S(t, L, 6)), 'Tail2': (S(t, L, 5, -.1), S(t, L / 2, 9, -.12), S(t, L, 10, -.12))}
        for s, k, ph in (('L', 1, 0), ('R', -1, .13)):
            p[s + '_Upperarm'] = (k * S(t, L, 5, ph), S(t, L / 2, 4, ph), 0); p[s + '_Forearm'] = (k * S(t, L, 7, ph + .1), S(t, L / 2, 6, ph + .1), 0); p[s + '_Wing1'] = (0, S(t, L, 4, ph + .3), k * S(t, L / 2, 4, ph)); p[s + '_Wing2'] = (0, S(t, L, 7, ph + .4), k * S(t, L / 2, 7, ph + .1))
        return p
    D = 2.6
    def attack(t):
        o = keyed(e, t, [(0, 0), (.6, 1), (.85, 1.08), (1.02, 0, 1), (D, 0)]); c = keyed(e, t, [(0, 0), (.85, 0), (1.02, 1, 1), (1.7, .9), (D, 0)]); st = keyed(e, t, [(0, 0), (1.12, -.6), (1.22, -.65), (1.36, 1, 1), (1.7, .95), (D, 0)]); pull = S(t, .14, 1) * window(t, 1.36, 1.4, 1.65, 1.75); b, a = max(0, -st), max(0, st)
        p = {'move': (-.05 * o + .1 * c, 0, .02 * o), 'swell': 1 + .04 * o + .03 * pull, 'Waist': (0, -9 * o + 11 * c, 0), 'Spine02': (0, -9 * o + 12 * c, 0), 'Head': (0, -9 * o + 6 * c + 6 * a, 4 * pull), 'Tail1': (0, 34 * b - 52 * a + 5 * pull, 0), 'Tail2': (0, 40 * b - 46 * a + 8 * pull, 0)}
        both(p, 'Upperarm', 34 * o - 16 * c, -8 * o + 44 * c, 30 * o - 30 * c); both(p, 'Forearm', 16 * o - 20 * c, 20 * c, 24 * o - 26 * c); both(p, 'Wing1', 0, -14 * o - 8 * c, 34 * o - 26 * c); both(p, 'Wing2', 0, -10 * o, 34 * o - 34 * c); return p
    return {'Idle': (L, idle), 'Attack': (D, attack), 'Death': m['Death']}
def ithaqua_clips(e):
    """The Wind-Walker: never quite on the ground. He gathers the gale behind him and throws it."""
    b = biped(e, heavy=True); L = 4.0; base = b['Idle'][1]
    def idle(t):
        p = base(t); p['move'] = (S(t, L, .01), S(t, L, .012, .2), .02 + S(t, L / 2, .014)); p['plant'] = .55; p['Head'] = (S(t, L, 3), -4 + S(t, L / 2, 3), S(t, L, 9, .15)); p['L_Upperarm'] = (8 + S(t, L, 6), -10 + S(t, L, 7, .1), 0); p['R_Upperarm'] = (-8 - S(t, L, 6, .3), -10 + S(t, L, 7, .4), 0); return p
    D = 2.8
    def attack(t):
        u = keyed(e, t, [(0, 0), (.8, 1), (1.15, 1.06), (1.36, 0, 1), (D, 0)]); a = keyed(e, t, [(0, 0), (1.15, 0), (1.36, 1, 1), (1.9, .92), (D, 0)]); air = window(t, .25, .85, 1.7, 2.5); q = S(t, .1, 2) * window(t, 1.36, 1.4, 1.8, 2)
        p = {'move': (-.07 * u + .13 * a, 0, .02 + .13 * air), 'plant': 1 - air, 'Waist': (0, -12 * u + 12 * a, 0), 'Spine01': (q, -12 * u + 13 * a, 0), 'Spine02': (0, -11 * u + 12 * a, 0), 'NeckTwist01': (0, -14 * u - 6 * a, 0), 'Head': (q, -20 * u - 8 * a, 0),
             'L_Thigh': (0, 16 * air, 0), 'R_Thigh': (0, -14 * air, 0), 'L_Calf': (0, 24 * air, 0), 'R_Calf': (0, 30 * air, 0)}
        both(p, 'Upperarm', 72 * u + 16 * a, 24 * u - 76 * a, 30 * u - 12 * a); both(p, 'Forearm', 10 * u, -20 * u - 10 * a, 0); both(p, 'Hand', 0, -20 * u - 26 * a, 0); return p
    return {'Idle': (L, idle), 'Attack': (D, attack), 'Death': b['Death']}

# ---------------------------------------------------------------- skeletons for bodies no biped rig fits
SPAWN = {'Hip': ('BoneRoot', .16, [(0, 0, 0), (0, 0, .22)]), 'Waist': ('Hip', .16, [(0, 0, .26), (0, 0, .44)]), 'Spine01': ('Waist', .16, [(0, 0, .48), (0, 0, .62)]), 'Spine02': ('Spine01', .15, [(0, 0, .66), (.02, 0, .78)]), 'Head': ('Spine02', .12, [(.04, .02, .82), (.1, .03, .98)])}
SERPENT = {**column([0, .36, .54, .68, .79], 0), 'NeckTwist01': ('Spine02', .035, [(0, 0, .81), (-.03, 0, .88)]), 'Head': ('NeckTwist01', .045, [(-.02, 0, .92), (.03, 0, .96), (.12, 0, .86)]), 'Tail1': ('Hip', .02, [(-.04, .14, .03), (-.05, .22, .02), (.05, .24, .02)]),
           **{s + '_Upperarm': ('Spine02', .025, [(.02, k * .13, .74), (.05, k * .12, .64), (.12, k * .04, .69)]) for s, k in (('L', 1), ('R', -1))}}
SERPENT = {'Hip' if n == 'Hip' else n: v for n, v in SERPENT.items()}
FORMLESS = {**column([0, .24, .42, .58, .72], 0), 'Head': ('Spine02', .1, [(0, -.03, .76), (.06, -.05, .96)]),
            'L_Upperarm': ('Spine01', .03, [(.02, .16, .54), (.06, .25, .48)]), 'L_Forearm': ('L_Upperarm', .03, [(.08, .27, .44), (.18, .29, .3)]), 'R_Upperarm': ('Spine01', .03, [(.04, -.16, .5), (.08, -.24, .5)]), 'R_Forearm': ('R_Upperarm', .03, [(.12, -.27, .54), (.2, -.22, .66)])}
TOAD = {'Hip': ('BoneRoot', .2, [(-.05, 0, .02), (-.05, 0, .2)]), 'Waist': ('Hip', .2, [(-.05, 0, .26), (-.05, 0, .42)]), 'Spine02': ('Waist', .18, [(-.06, 0, .5), (-.04, 0, .68)]), 'Head': ('Spine02', .1, [(.06, 0, .72), (.18, 0, .74), (.26, 0, .78)]),
        **arms([(.02, .3, .62), (.06, .36, .47), (.2, .22, .43), (.22, .2, .34)], [(.02, -.3, .62), (.06, -.36, .47), (.2, -.24, .43), (.22, -.21, .34)]), **pair('Legs', 'Hip', .1, [(.05, .3, .34), (.14, .3, .1), (.18, .28, .02)])}
RHAN = {'Hip': ('BoneRoot', .16, [(-.1, 0, .1), (-.1, 0, .28)]), 'Waist': ('Hip', .16, [(-.1, 0, .34), (-.09, 0, .5)]), 'Spine02': ('Waist', .14, [(-.09, 0, .56), (-.06, 0, .72)]), 'Head': ('Spine02', .1, [(-.02, 0, .8), (.02, 0, .92)]),
        'Tail1': ('Head', .02, [(.1, .03, .8), (.14, .05, .72), (.18, .04, .62)]), 'Tail2': ('Tail1', .02, [(.2, .03, .57), (.23, .02, .5), (.25, .05, .43)]),
        'L_Upperarm': ('Spine02', .03, [(0, .24, .7), (.02, .38, .68)]), 'L_Forearm': ('L_Upperarm', .03, [(.04, .41, .72), (.05, .4, .86), (.14, .3, .94)]), 'R_Upperarm': ('Spine02', .03, [(0, -.24, .7), (.02, -.38, .69)]), 'R_Forearm': ('R_Upperarm', .03, [(.04, -.4, .74), (.05, -.38, .88), (.12, -.24, .97)]),
        'L_Wing1': ('Spine02', .03, [(.02, .18, .62), (.12, .3, .57)]), 'L_Wing2': ('L_Wing1', .03, [(.18, .31, .52), (.26, .2, .42), (.33, .12, .32)]), 'R_Wing1': ('Spine02', .03, [(.02, -.18, .66), (.12, -.32, .58)]), 'R_Wing2': ('R_Wing1', .03, [(.18, -.32, .55), (.27, -.2, .47), (.32, -.11, .4)]),
        **pair('Legs', 'BoneRoot', .05, [(0, .2, .24), (.12, .38, .4), (.2, .36, .2), (.34, .28, .05)])}
RHAN['L_Legs'] = ('BoneRoot', *RHAN['L_Legs'][1:]); RHAN['R_Legs'] = ('BoneRoot', *RHAN['R_Legs'][1:])

def belly_mouth(p): return smooth(.1, .2, p[0]) * (1 - smooth(.1, .16, abs(p[1]))) * smooth(.18, .26, p[2]) * (1 - smooth(.74, .84, p[2]))
def arm_tentacles(p): return smooth(.17, .24, p[1]) * smooth(.3, .36, p[2]) * (1 - smooth(.6, .74, p[2]))
def ribbons(p): return smooth(.04, .16, -p[0]) * smooth(.42, .56, p[2]) + .8 * smooth(.95, 1, p[2])
def ears(p): return .35 * smooth(.2, .32, abs(p[1])) * smooth(.8, .9, p[2])
def fringe(p): return .8 * smooth(.02, .12, p[0]) * (1 - smooth(.2, .28, abs(p[1]))) * smooth(.06, .12, p[2]) * (1 - smooth(.5, .7, p[2])) * (1 - smooth(.18, .24, p[0]))
BIG = {**MOB, 'faces': 13000}
MORE = {
    'OW-Acolyte': dict(**MAN, grade=dict(sat=1.25, gain=1.45), clips=lambda e: own(biped(e, reach=.3), dagger_attack(e))),
    'Mutant': dict(**MOB, grade=dict(sat=1.35, gain=1.4), sway=arm_tentacles, clips=lambda e: own(biped(e, reach=.5), mutant_attack(e))),
    'Abomination': dict(**BIG, grade=dict(sat=1.45, gain=1.25), sway=belly_mouth, clips=lambda e: own(biped(e, heavy=True, reach=.35), abomination_attack(e))),
    'SpawnOfYog': dict(**{**MOB, 'faces': 15000}, grade=dict(sat=1.45, gain=1.2), sway=lambda p: .9 * ragged((0, 0), .3, .42, .22)(p), rig=SPAWN, clips=lambda e: own(mass(e), spawn_attack(e))),
    'YogSothoth': dict(**GOO, grade=dict(sat=1.5, gain=1.55), sway=lambda p: .8 * ragged((0, 0), .24, .34, .1)(p), rig=column([0, .24, .44, .62, .8, 1]), clips=yog_clips),
    'SL-Acolyte': dict(**MAN, grade=dict(sat=1.2, gain=1.3), clips=lambda e: own(biped(e, reach=.25), idol_attack(e))),
    'Wizard': dict(**MOB, grade=dict(sat=1.2, gain=1.35), clips=lambda e: own(biped(e, reach=.25), wizard_attack(e))),
    'SerpentMan': dict(**MOB, grade=dict(sat=1.2, gain=1.3), rig=SERPENT, clips=cobra),
    'FormlessSpawn': dict(**BIG, grade=dict(sat=1.35, gain=1.25), sway=lambda p: ragged((0, 0), .2, .32, .1)(p), rig=FORMLESS, clips=lambda e: own(mass(e), formless_attack(e))),
    'Tsathoggua': dict(**GOO, grade=dict(sat=1.35, gain=1.4), sway=ears, rig=TOAD, clips=toad_clips),
    'WW-Acolyte': dict(**MAN, grade=dict(sat=1.25, gain=1.35), clips=lambda e: own(biped(e, reach=.3), horn_attack(e))),
    'Wendigo': dict(**MOB, grade=dict(sat=1.15, gain=1.35), clips=lambda e: own(biped(e, reach=.6), wendigo_attack(e))),
    'GnophKeh': dict(**BIG, grade=dict(sat=1.35, gain=1.15), clips=lambda e: own(biped(e, heavy=True, reach=.35), gnoph_attack(e))),
    'RhanTegoth': dict(**GOO, grade=dict(sat=1.35, gain=1.3), sway=fringe, rig=RHAN, clips=rhan_clips),
    'Ithaqua': dict(**GOO, yaw=-90, grade=dict(sat=1.4, gain=1.2), sway=ribbons, clips=ithaqua_clips),
}
