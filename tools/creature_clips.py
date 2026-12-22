"""Per-creature settings and hand-keyed clips for creature.py."""
import math
from mathutils import Vector
S = lambda t, period, amp, phase=0: amp * math.sin(2 * math.pi * (t / period + phase))
def smooth(a, b, x):
    t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def both(pose, bone, x, y, z):
    """The same move on both sides: x and z flip for the right."""
    pose['L_' + bone] = (x, y, z); pose['R_' + bone] = (-x, y, -z)
def mix(*poses):
    out = {}
    for p in poses:
        for k, v in p.items(): out[k] = v if k == 'plant' else tuple(a + b for a, b in zip(out.get(k, (0,) * len(v)), v))
    return out

def biped(ease, heavy=False, wings=False, reach=1):
    """Idle, a two-handed slam (heavy) or a raking lunge, and a collapse."""
    L = 4.0 if heavy else 3.0
    def idle(t):
        p = {'move': (0, S(t, L, .006, .25), S(t, L / 2, .006) - .008), 'Waist': (S(t, L, 1.2), S(t, L / 2, 1.2), 0), 'Spine01': (0, S(t, L / 2, 1.6, .1), S(t, L, 1.5)),
             'Spine02': (0, S(t, L / 2, 1.6, .15), 0), 'NeckTwist01': (0, S(t, L / 2, -2, .1), S(t, L, 5, .1)), 'Head': (S(t, L, 2, .3), S(t, L / 2, -2, .2), S(t, L, 7, .15))}
        for s, k in (('L', 1), ('R', -1)):
            ph = 0 if k > 0 else .12
            p[s + '_Upperarm'] = (k * (3 + S(t, L / 2, 2.2, ph)), S(t, L, 3, ph), 0); p[s + '_Forearm'] = (0, -4 + S(t, L, 4, ph + .15), 0); p[s + '_Hand'] = (0, S(t, L, 6, ph + .25), 0)
            if wings: p[s + '_Wing1'] = (k * (6 + S(t, L, 6, .1)), 0, k * S(t, L, 3)); p[s + '_Wing2'] = (k * S(t, L, 5, -.05), 0, k * S(t, L, 4, -.05))
        return p
    def track(keys): return lambda t: ease(keys, t)
    if heavy:
        D = 2.4; hit = .95
        c = dict(move=[(0, (0, 0, 0)), (.55, (-.05, 0, -.03)), (.78, (-.055, 0, -.025)), (hit, (.075, 0, -.1), 1), (1.35, (.07, 0, -.095)), (D, (0, 0, 0))],
                 lean=[(0, (0,)), (.55, (-13,)), (.78, (-15,)), (hit, (24,), 1), (1.35, (22,)), (D, (0,))],
                 arm=[(0, (0, 0)), (.55, (32, -140)), (.78, (28, -152)), (hit, (6, -48), 1), (1.35, (8, -44)), (D, (0, 0))],
                 fore=[(0, (0,)), (.55, (-55,)), (.78, (-62,)), (hit, (-8,), 1), (1.35, (-12,)), (D, (0,))],
                 wing=[(0, (0, 0, 0)), (.55, (48, 0, -14)), (.78, (56, 0, -18)), (hit, (-8, 0, 26), 1), (1.35, (4, 0, 16)), (D, (0, 0, 0))],
                 head=[(0, (0,)), (.55, (-24,)), (.78, (-28,)), (hit, (-6,), 1), (1.35, (-12,)), (D, (0,))])
    else:
        D = 1.5; hit = .62
        c = dict(move=[(0, (0, 0, 0)), (.38, (-.05, 0, -.05)), (hit, (.11, 0, -.05), 1), (.85, (.1, 0, -.05)), (D, (0, 0, 0))],
                 lean=[(0, (0,)), (.38, (-10,)), (hit, (17,), 1), (.85, (15,)), (D, (0,))],
                 arm=[(0, (0, 0)), (.38, (38, -112)), (hit, (4, -38), 1), (.85, (2, -30)), (D, (0, 0))],
                 fore=[(0, (0,)), (.38, (-58,)), (hit, (-14,), 1), (.85, (-20,)), (D, (0,))],
                 wing=[(0, (0, 0, 0)), (.38, (45, 0, -10)), (hit, (-6, 0, 20), 1), (.85, (4, 0, 10)), (D, (0, 0, 0))],
                 head=[(0, (0,)), (.38, (-18,)), (hit, (4,), 1), (.85, (-4,)), (D, (0,))])
    def attack(t):
        m = ease(c['move'], t); l = ease(c['lean'], t)[0]; a = tuple(reach * v for v in ease(c['arm'], t)); f = reach * ease(c['fore'], t)[0]; w = ease(c['wing'], t); h = ease(c['head'], t)[0]
        shake = S(t, .09, 1.6) * smooth(.5, .6, t) * (1 - smooth(.8, .95, t)) if heavy else 0
        p = {'move': m, 'Waist': (shake, l * .5, 0), 'Spine01': (0, l * .6, 0), 'Spine02': (0, l * .6, 0), 'NeckTwist01': (0, h * .4, 0), 'Head': (shake, h, 0)}
        late = 1 if heavy else .8
        both(p, 'Upperarm', a[0], a[1], 0); both(p, 'Forearm', 0, f, 0); both(p, 'Hand', 0, -f * .35, 0)
        if not heavy: p['R_Upperarm'] = tuple(v * late for v in p['R_Upperarm'])
        for fi in ('Index', 'Mid', 'Ring', 'Pinky'):                     # claws open on the way up, close on impact
            o = ease([(0, (0,)), (hit * .6, (-22,)), (hit, (14,)), (D, (0,))], t)[0]; both(p, fi + '1', 0, o, 0); both(p, fi + '2', 0, o, 0)
        if wings: both(p, 'Wing1', *w); both(p, 'Wing2', w[0] * .45, 0, w[2] * .5)
        return p
    E = 2.6 if heavy else 1.7
    def death(t):
        u = t / E
        lean = ease([(0, (0,)), (.16, (-16,)), (.42, (-20,)), (.7, (-6,)), (1, (2,))], u)[0]
        m = ease([(0, (0, 0, 0)), (.16, (-.04, 0, -.02)), (.42, (-.05, 0, -.09)), (1, (-.03, 0, -.06))], u)
        a = ease([(0, (0, 0)), (.18, (58, -40)), (.42, (66, -20)), (.75, (74, 10)), (1, (62, 14))], u); a = tuple(min(1, reach * 1.3) * v for v in a); h = ease([(0, (0,)), (.2, (-30,)), (.45, (-26,)), (.8, (8,)), (1, (16,))], u)[0]
        k = ease([(0, (0,)), (.4, (0,)), (.8, (1,), 1), (.87, (.965,)), (.95, (1,)), (1, (1,))], u)[0]
        p = {'move': m, 'plant': 1 - smooth(.42, .62, u), 'fall': (0, -84 * k, -.06, .085 * k), 'Waist': (S(u, .5, 5) * (1 - u), lean * .5, 0), 'Spine01': (0, lean * .6, 0), 'Spine02': (0, lean * .5, 0),
             'NeckTwist01': (0, h * .4, 0), 'Head': (0, h, 18 * k)}
        both(p, 'Upperarm', a[0], a[1], 0); both(p, 'Forearm', 0, -26 + 14 * k, 0)
        loose = 1 - p['plant']; p['L_Thigh'] = (5 * loose, -26 * loose, 0); p['L_Calf'] = (0, 40 * loose, 0); p['R_Thigh'] = (-9 * loose, -8 * loose, 0); p['R_Calf'] = (0, 14 * loose, 0)
        if wings:
            w = ease([(0, (0, 0)), (.2, (52, -12)), (.45, (34, -6)), (.85, (22, -20)), (1, (14, -24))], u); both(p, 'Wing1', w[0], 0, w[1]); both(p, 'Wing2', w[0] * .5, 0, w[1] * .4)
        return p
    return {'Idle': (L, idle), 'Attack': (D, attack), 'Death': (E, death)}

def mass(ease, wings=False, tail=False, hover=0, lunge=.16, legs=False):
    """Things without a humanoid body: a slow heave, a rear-back-and-crash, and a death that sinks into the board (or drops out of the air)."""
    L = 4.0
    def flap(t, p, amp, base=0, rate=2):
        both(p, 'Wing1', base + S(t, L / rate, amp), 0, S(t, L / rate, amp * .25, .1)); both(p, 'Wing2', S(t, L / rate, amp * .8, -.12), 0, 0)
    def idle(t):
        p = {'move': (0, S(t, L, .008, .2), hover + S(t, L / 2, .018 if hover else .003)), 'Waist': (S(t, L, 1.6), S(t, L / 2, 1.4), 0), 'Spine01': (S(t, L, 1.8, -.08), S(t, L / 2, 1.8, -.08), S(t, L, 1.5)),
             'Spine02': (S(t, L, 2, -.16), S(t, L / 2, 1.8, -.16), S(t, L, 2)), 'NeckTwist01': (0, S(t, L / 2, 2.5, -.2), S(t, L, 5)), 'Head': (S(t, L, 3, -.24), S(t, L / 2, 2.4, -.24), S(t, L, 6, .1)), 'swell': 1 + S(t, L / 2, .008)}
        if wings: flap(t, p, 16 if hover else 5, rate=4 if hover else 2)
        if tail: p['Tail1'] = (S(t, L, 3), S(t, L / 2, 3), S(t, L, 4)); p['Tail2'] = (0, S(t, L / 2, 5, -.15), S(t, L, 7, -.15))
        if legs: both(p, 'Legs', S(t, L / 2, 4), S(t, L / 4, 3), 0)
        return p
    D = 2.0
    def attack(t):
        l = ease([(0, (0,)), (.5, (-13,)), (.7, (-15,)), (.88, (24,), 1), (1.2, (20,)), (D, (0,))], t)[0]
        m = ease([(0, (0, 0, hover)), (.5, (-.07, 0, hover * 1.8)), (.7, (-.08, 0, hover * 2)), (.88, (lunge, 0, hover * .5), 1), (1.2, (lunge * .9, 0, hover * .6)), (D, (0, 0, hover))], t)
        sw = ease([(0, (1,)), (.7, (1.05,)), (.88, (.97,), 1), (1.1, (1.03,)), (D, (1,))], t)[0]; sh = S(t, .09, 1.8) * smooth(.5, .62, t) * (1 - smooth(.75, .9, t))
        p = {'move': m, 'swell': sw, 'Waist': (sh, l * .4, 0), 'Spine01': (0, l * .45, 0), 'Spine02': (sh, l * .5, 0), 'NeckTwist01': (0, l * .5, 0), 'Head': (0, l * .5, 0)}
        if wings: w = ease([(0, (0,)), (.6, (34,)), (.88, (-34,), 1), (1.3, (10,)), (D, (0,))], t)[0]; both(p, 'Wing1', w, 0, -w * .3); both(p, 'Wing2', w * .5, 0, 0)
        if tail: p['Tail1'] = (0, -l * .5, 0); p['Tail2'] = (0, -l * .8, 0)
        if legs: both(p, 'Legs', max(0, -l) * 1.6, -l * .9, 0)
        return p
    E = 2.4
    def death(t):
        u = t / E; k = ease([(0, (0,)), (.25, (0,)), (1, (1,), 1)], u)[0]; r = ease([(0, (0,)), (.15, (-14,)), (.4, (10,)), (1, (26,))], u)[0]
        p = {'move': (0, 0, hover * (1 - smooth(.1, .5, u))), 'fall': (S(u, .3, 5) * (1 - u) + 10 * k, 12 * k, 0, -1.12 * k), 'swell': ease([(0, (1,)), (.18, (1.07,)), (1, (.8,))], u)[0],
             'Waist': (S(u, .22, 4) * (1 - u), r * .3, 0), 'Spine01': (0, r * .4, 0), 'Spine02': (-8 * k, r * .5, 0), 'NeckTwist01': (0, r * .6, 10 * k), 'Head': (0, r * .8, 14 * k)}
        if wings: w = ease([(0, (0,)), (.2, (40,)), (1, (30,))], u)[0]; both(p, 'Wing1', w + S(u, .16, 14) * (1 - u), 0, 10 * k); both(p, 'Wing2', w * .5, 0, 0)
        if tail: p['Tail1'] = (0, -r, 0); p['Tail2'] = (0, -r * 1.4, 0)
        if legs: both(p, 'Legs', 24 * smooth(.1, .5, u), 0, 0)
        return p
    return {'Idle': (L, idle), 'Attack': (D, attack), 'Death': (E, death)}

# ---------------------------------------------------------------- one-of-a-kind attacks for bodies Tripo's motion does not fit. Each is (seconds, pose at t); 'snap' keys land the hit.
def king_attack(e):
    """Rises, opens his tatters like a curtain, then folds forward and points."""
    D = 2.6
    def f(t):
        up = e([(0, (0,)), (.8, (1,)), (1.15, (1,)), (1.35, (0,), 1), (D, (0,))], t)[0]; pt = e([(0, (0,)), (1.15, (0,)), (1.35, (1,), 1), (1.9, (.9,)), (D, (0,))], t)[0]
        return {'move': (-.03 * up + .05 * pt, 0, .07 * up), 'Waist': (S(t, .5, 3) * up, -6 * up + 9 * pt, 0), 'Spine01': (0, -6 * up + 9 * pt, 12 * pt), 'Spine02': (0, -7 * up + 8 * pt, 14 * pt), 'NeckTwist01': (0, -8 * up, 0), 'Head': (0, -16 * up + 6 * pt, 14 * up * math.sin(t * 9) * .4 - 20 * pt),
                'L_Upperarm': (34 * up - 4 * pt, -14 * up + 14 * pt, 0), 'R_Upperarm': (-34 * up, -14 * up - 56 * pt, 0), 'L_Forearm': (12 * up, -16 * up, 0), 'R_Forearm': (-12 * up, -16 * up + 18 * pt, 0), 'R_Hand': (0, 14 * pt, 0)}
    return D, f
def hastur_attack(e):
    """Winds his whole mantle to one side and lashes it round, then back."""
    D = 2.4
    def f(t):
        z = e([(0, (0,)), (.6, (-34,)), (.75, (-37,)), (.98, (44,), 1), (1.2, (40,)), (1.45, (-26,), 1), (1.7, (-20,)), (D, (0,))], t)[0]; l = e([(0, (0,)), (.6, (-10,)), (.98, (16,), 1), (1.45, (20,)), (D, (0,))], t)[0]; w = abs(z) / 44
        return {'move': (l * .003, z * .0012, .03 * w), 'Hip': (0, 0, z * .3), 'Waist': (0, l * .4, z * .5), 'Spine01': (0, l * .4, z * .5), 'Spine02': (z * .15, l * .5, z * .45), 'NeckTwist01': (0, -l * .4, -z * .3), 'Head': (z * .3, l * .5, -z * .4),
                'L_Upperarm': (30 * w, -20 * w, z * .3), 'R_Upperarm': (-30 * w, -20 * w, z * .3), 'L_Forearm': (0, -18 * w, 0), 'R_Forearm': (0, -18 * w, 0)}
    return D, f
def shub_attack(e):
    """The Black Goat swells as if giving birth, thrashes left and right, and slams the ground."""
    D = 2.8
    def f(t):
        sw = e([(0, (1,)), (.5, (.94,)), (1.0, (1.12,)), (1.55, (1.14,)), (1.75, (.95,), 1), (2.0, (1.04,)), (D, (1,))], t)[0]; k = smooth(.45, .75, t) * (1 - smooth(1.4, 1.6, t)); l = e([(0, (0,)), (.5, (10,)), (1.45, (-16,)), (1.75, (27,), 1), (2.05, (23,)), (D, (0,))], t)[0]; r = math.sin((t - .45) * 13) * k
        return {'move': (l * .004, r * .02, 0), 'swell': sw, 'Waist': (r * 9, l * .4, r * 10), 'Spine01': (r * 11, l * .45, r * 13), 'Spine02': (r * 12, l * .5, r * 16), 'Head': (r * 14, l * .7, -r * 22)}
    return D, f
def shoggoth_attack(e):
    """Sinks, then rears up and topples forward like a breaking wave, and wobbles."""
    D = 2.4
    def f(t):
        l = e([(0, (0,)), (.55, (-24,)), (.85, (-28,)), (1.12, (58,), 1), (1.4, (52,)), (1.65, (30,)), (1.9, (14,)), (D, (0,))], t)[0]; sw = e([(0, (1,)), (.35, (.88,)), (.85, (1.13,)), (1.12, (1.02,), 1), (1.3, (.93,)), (1.6, (1.06,)), (1.9, (.98,)), (D, (1,))], t)[0]; b = math.sin(t * 17) * 4 * (smooth(1.1, 1.2, t) * (1 - smooth(1.6, 2.2, t)))
        return {'move': (l * .0018, 0, 0), 'swell': sw, 'Hip': (b, l * .1, 0), 'Waist': (-b, l * .3, 0), 'Spine01': (b, l * .38, 0), 'Spine02': (-b * 1.4, l * .45, 0), 'Head': (b * 2, l * .5, 0)}
    return D, f
def polyp_attack(e, hover=.09):
    """A whirlwind: spins up, two and a half turns, and bursts forward."""
    D = 2.4
    def f(t):
        z = e([(0, (0,)), (.45, (-40,)), (1.35, (680,), 1), (1.9, (720,)), (D, (720,))], t)[0]; up = e([(0, (0,)), (.45, (-.02,)), (1.15, (.13,)), (1.35, (.02,), 1), (D, (0,))], t)[0]; l = e([(0, (0,)), (.45, (-6,)), (1.15, (-14,)), (1.35, (22,), 1), (1.6, (18,)), (D, (0,))], t)[0]; q = 1 - smooth(1.4, 1.9, t)
        a = math.radians(z); lx, ly = l * math.cos(a), -l * math.sin(a)
        return {'move': (l * .006, 0, hover + up), 'swell': 1 + .07 * math.sin(t * 22) * smooth(.4, 1, t) * q, 'Hip': (ly * 0, l * .4, z), 'Waist': (S(t, .23, 5) * q * smooth(.3, .9, t), 0, 0), 'Spine02': (0, S(t, .19, 6) * q * smooth(.3, .9, t), 0), 'Head': (S(t, .27, 9) * q * smooth(.3, .9, t), 0, 0), 'Tail1': (0, -30 * smooth(.4, 1.2, t) * q, 0)}
    return D, f
def fungi_attack(e, hover=.07):
    """Buzzes up out of reach, curls its tail under and stings, claws shut."""
    D = 2.0
    def f(t):
        up = e([(0, (0,)), (.6, (.16,)), (.8, (.17,)), (1.0, (-.01,), 1), (1.25, (.0,)), (D, (0,))], t)[0]; st = e([(0, (0,)), (.6, (-.45,)), (.8, (-.5,)), (1.0, (1,), 1), (1.25, (.9,)), (D, (0,))], t)[0]; b = smooth(0, .3, t) * (1 - smooth(1.5, 2, t))
        p = {'move': (-.06 * max(0, -st) + .1 * max(0, st), 0, hover + up), 'Hip': (0, -34 * max(0, st) + 16 * min(0, st) * -1, 0), 'Waist': (0, 14 * max(0, st), 0), 'Head': (0, 20 * st, S(t, .17, 6) * b), 'Tail1': (0, -62 * max(0, st) + 30 * max(0, -st), 0), 'Tail2': (0, -48 * max(0, st) + 40 * max(0, -st), 0)}
        both(p, 'Wing1', 14 * b + S(t, .14, 26) * b, 0, 0); both(p, 'Wing2', S(t, .14, 14, -.12) * b, 0, 0); both(p, 'Legs', 26 * max(0, -st) - 14 * max(0, st), -16 * st, 0); return p
    return D, f
def horror_attack(e, hover=.06):
    """Coils back like a snake, strikes, and lashes its tail over."""
    D = 2.0
    def f(t):
        c = e([(0, (0,)), (.55, (-1,)), (.75, (-1.08,)), (.9, (1,), 1), (1.15, (.85,)), (D, (0,))], t)[0]; ta = e([(0, (0,)), (.75, (-24,)), (1.05, (40,), 1), (1.35, (20,)), (D, (0,))], t)[0]; b, a = max(0, -c), max(0, c)
        p = {'move': (-.09 * b + .22 * a, 0, hover + .08 * b - .03 * a), 'Hip': (0, -8 * b + 12 * a, 18 * b - 8 * a), 'Waist': (0, -14 * b + 18 * a, -22 * b + 8 * a), 'Spine02': (0, -20 * b + 20 * a, 20 * b), 'NeckTwist01': (0, 16 * b - 14 * a, 0), 'Head': (0, 26 * b - 22 * a + S(t, .08, 3) * a, 0), 'Tail1': (0, -ta * .5, ta * .5), 'Tail2': (0, -ta * .7, ta)}
        both(p, 'Wing1', 38 * b - 40 * a, 0, -10 * a); both(p, 'Wing2', 18 * b - 18 * a, 0, 0); return p
    return D, f
def byakhee_attack(e):
    """Beats its wings, leaves the ground and comes down talons first."""
    D = 2.1
    def f(t):
        air = e([(0, (0,)), (.3, (-.05,)), (.9, (.3,)), (1.08, (.31,)), (1.28, (0,), 1), (1.42, (-.05,)), (D, (0,))], t)[0]; k = smooth(.28, .5, t) * (1 - smooth(1.2, 1.3, t)); dive = e([(0, (0,)), (.9, (-14,)), (1.08, (-18,)), (1.28, (20,), 1), (1.5, (16,)), (D, (0,))], t)[0]; beat = S(t, .3, 34) * smooth(.15, .35, t) * (1 - smooth(1.0, 1.15, t)); w = e([(0, (0,)), (.3, (18,)), (1.0, (52,)), (1.28, (12,), 1), (D, (0,))], t)[0]
        p = {'move': (-.05 * k + .1 * smooth(1.05, 1.28, t) * (1 - smooth(1.5, D, t)), 0, air), 'plant': 1 - k, 'Waist': (0, dive * .5, 0), 'Spine01': (0, dive * .5, 0), 'Spine02': (0, dive * .6, 0), 'NeckTwist01': (0, -dive * .4, 0), 'Head': (0, -dive * .6, 0)}
        both(p, 'Upperarm', w + beat, 0, 0); both(p, 'Forearm', beat * .5, 0, 0); reach = k * smooth(.7, 1.05, t); both(p, 'Thigh', 0, -48 * reach + 18 * (k - reach), 0); both(p, 'Calf', 0, 26 * reach + 22 * (k - reach), 0); both(p, 'Foot', 0, -24 * reach, 0); return p
    return D, f
def ghoul_attack(e):
    """Left claw, right claw, and a bite."""
    D = 2.0
    def f(t):
        l = e([(0, (0,)), (.3, (-1,)), (.48, (1,), 1), (.85, (.2,)), (D, (0,))], t)[0]; r = e([(0, (0,)), (.45, (-.5,)), (.62, (-1,)), (.8, (1,), 1), (1.15, (.2,)), (D, (0,))], t)[0]; bite = e([(0, (0,)), (.8, (0,)), (1.05, (-1,)), (1.22, (1,), 1), (1.45, (.8,)), (D, (0,))], t)[0]
        yaw = 15 * (max(0, r) - max(0, l)); up = lambda v: (30 * max(0, -v), -88 * max(0, -v) - 26 * max(0, v), 0)
        p = {'move': (.05 * max(0, l) + .05 * max(0, r) + .1 * max(0, bite) - .05 * max(0, -bite), 0, -.03 * abs(bite) - .02), 'Waist': (0, 8 * max(l, r, 0) + 8 * bite, yaw * .5), 'Spine01': (0, 5 * bite, yaw * .6), 'Spine02': (0, 6 * bite, yaw * .6), 'NeckTwist01': (0, 12 * bite, -yaw * .5), 'Head': (0, 20 * bite, 12 * math.sin(t * 40) * smooth(1.2, 1.25, t) * (1 - smooth(1.4, 1.6, t)))}
        a, b = up(l), up(r); p['L_Upperarm'] = (a[0], a[1], -14 * max(0, l)); p['R_Upperarm'] = (-b[0], b[1], 14 * max(0, r)); p['L_Forearm'] = (0, -40 * max(0, -l), 0); p['R_Forearm'] = (0, -40 * max(0, -r), 0); return p
    return D, f
def own(clips, attack): return {**clips, 'Attack': attack}

def column(heights, x=0):
    """A plain spine of stacked bones."""
    names = ['Hip', 'Waist', 'Spine01', 'Spine02', 'Head']; out = {}; prev = 'BoneRoot'
    for n, a, b in zip(names, heights, heights[1:]): out[n] = (prev, .06, [(x, 0, a), (x, 0, b)]); prev = n
    return out
def pair(name, parent, radius, pts):
    side = lambda s: s + '_' + parent if parent[0].isupper() and parent in ('Upperarm', 'Forearm', 'Wing1') else parent
    return {'L_' + name: (side('L'), radius, pts), 'R_' + name: (side('R'), radius, [(x, -y, z) for x, y, z in pts])}
def arms(l, r):
    out = {}
    for s, (a, b, c, d) in (('L', l), ('R', r)):
        out[s + '_Upperarm'] = ('Spine02', .03, [a, b]); out[s + '_Forearm'] = (s + '_Upperarm', .03, [b, c]); out[s + '_Hand'] = (s + '_Forearm', .03, [c, d])
    return out
def ragged(centre, r0, r1, lo=.05, amount=1):
    """Sway grows with distance from the trunk."""
    return lambda p: amount * smooth(r0, r1, math.hypot(p[0] - centre[0], p[1] - centre[1])) * smooth(lo, lo + .12, p[2])
def ball(c, r0, r1): return lambda p: smooth(r0, r1, math.dist(p, c))
def beard_hp(p): return smooth(.07, .12, p[0]) * (1 - smooth(.05, .08, abs(p[1]))) * smooth(.66, .7, p[2]) * (1 - smooth(.78, .83, p[2]))
def tongue(p): return smooth(.84, .97, p[2])
def beard(p): return smooth(.1, .16, p[0]) * (1 - smooth(.09, .13, abs(p[1]))) * smooth(.52, .56, p[2]) * (1 - smooth(.76, .86, p[2]))
def hastur_sway(p):
    x, y, z = p
    face = smooth(.08, .14, x) * (1 - smooth(.1, .14, abs(y))) * smooth(.52, .6, z) * (1 - smooth(.82, .88, z))
    return min(1, face + .7 * smooth(.04, .12, x) * (1 - smooth(.5, .62, z)) * smooth(.03, .14, z) + .6 * smooth(.17, .28, abs(y)) * smooth(.04, .2, z))
def join_tail(mesh, lab, order):
    """The Hunting Horror's tail tip came out loose: slide it back until its thick end meets the coil."""
    import numpy as np
    Q = np.array([v.co for v in mesh.data.vertices]); main, tip = Q[lab == order[0]], Q[lab == order[1]]
    root = tip[tip[:, 1] > np.quantile(tip[:, 1], .9)].mean(0); near = main[np.linalg.norm(main[:, 1:] - root[1:], axis=1) < .05]
    if not len(near): near = main[np.argsort(np.linalg.norm(main[:, 1:] - root[1:], axis=1))[:30]]
    goal = near[np.argmin(np.linalg.norm(near - root, axis=1))]; near = near[np.linalg.norm(near - goal, axis=1) < .07].mean(0)
    move = near - root; print('TAIL root', root.round(3), 'to', near.round(3))
    for i in np.nonzero(lab == order[1])[0]: mesh.data.vertices[int(i)].co += type(mesh.data.vertices[0].co)(move)

def wing_bones(root, mid, tip, reach=(.09, .17), clear=(.045, .075), low=.1, far=(.295, .315)):
    """Two bones a side. weight(p, distance to the nearest arm bone): the sheet beyond the shoulder that is not arm."""
    out = {}
    for s, k in (('L', 1), ('R', -1)):
        fl = lambda v: (v[0], v[1] * k, v[2])
        def share(p, d, k=k):
            y = p[1] * k
            return 0 if y <= 0 or p[2] < low else smooth(*reach, y) * max(smooth(*clear, d), smooth(*far, y))
        fold = lambda p, k=k: smooth(mid[1], tip[1] * .92, p[1] * k)
        out[s + '_Wing1'] = (fl(root), fl(mid), 'Spine02', lambda p, d, share=share, fold=fold: share(p, d) * (1 - fold(p)))
        out[s + '_Wing2'] = (fl(mid), fl(tip), s + '_Wing1', lambda p, d, share=share, fold=fold: share(p, d) * fold(p))
    return out

def cthulhu_tentacles(p):
    x, y, z = p; a = abs(y)
    beard = smooth(.085, .13, x) * (1 - smooth(.08, .13, a)) * (1 - smooth(.72, .86, z)) * smooth(.6, .64, z)
    crown = smooth(.055, .13, a) * smooth(.76, .82, z) * (1 - smooth(.155, .175, a))
    back = smooth(.06, .12, -x) * smooth(.66, .72, z) * (1 - smooth(.1, .16, a)) * (1 - smooth(.86, .9, z))
    horns = smooth(.94, .99, z) * (1 - smooth(.1, .14, a))
    return min(1, beard + crown * .8 + back + horns * .5)

def one_head(mesh):
    """The Byakhee's painting shows a bat skull behind the beaked head: melt its ears, brow and eye sockets into a plain neck and repaint them as hide."""
    import numpy as np
    me = mesh.data; M = mesh.matrix_world; P = np.array([M @ v.co for v in me.vertices]); x, y, z = P.T; s = lambda a, b, v: np.clip((v - a) / (b - a), 0, 1)
    ears = (x > .165) & (x < .24) & (z > .44) & (z < .57) & ((y < -.045) | (y > .034))
    skull = (x > .15) & (x < .285) & (z > .425) & (z < .57) & (y > -.12) & (y < .11)
    bird = s(.262, .272, x + .35 * (.475 - z)) * (z < .462)                # the beaked head starts here
    w = skull * (1 - bird) * s(.15, .175, x) * s(.425, .445, z); w[ears] = 1
    _, u = np.unique(np.round(P, 5), axis=0, return_inverse=True); u = u.ravel(); n = u.max() + 1; Q = np.zeros((n, 3)); Q[u] = P; W = np.zeros(n); np.maximum.at(W, u, w)
    e = u[np.array([k.vertices[:] for k in me.edges])]; e = e[e[:, 0] != e[:, 1]]; near = (W[e] > 0).any(1); e = e[near]
    for _ in range(500):
        a = np.zeros((n, 3)); c = np.zeros(n); np.add.at(a, e[:, 0], Q[e[:, 1]]); np.add.at(a, e[:, 1], Q[e[:, 0]]); np.add.at(c, e.ravel(), 1); k = W > 0
        Q[k] += (a[k] / c[k][:, None] - Q[k]) * W[k][:, None]
    # shaggy hide again, instead of a bald patch
    fuzz = np.sin(Q @ [310, 170, 90]) * np.sin(Q @ [-90, 260, 210]) + .6 * np.sin(Q @ [150, -420, 330]); Q[:, 2] += .0022 * fuzz * W
    inv = M.inverted(); new = Q[u]
    for i in np.nonzero(w > 0)[0]: me.vertices[int(i)].co = inv @ Vector(new[i])
    me.update()
    im = next(l.from_node.image for m in me.materials for l in m.node_tree.links if l.from_node.type == 'TEX_IMAGE' and l.to_socket.name == 'Base Color')
    H, T = im.size[1], im.size[0]; px = np.array(im.pixels[:], np.float32).reshape(H, T, 4); uv = me.uv_layers.active.data; me.calc_loop_triangles(); hide = []; todo = []
    for t in me.loop_triangles:
        v = list(t.vertices); c = P[v].mean(0); U = np.array([uv[l].uv for l in t.loops]) * [T, H]
        if w[v].max() > 0: todo.append((U, new[v], w[v]))
        elif .06 < c[0] < .15 and abs(c[1]) < .07 and c[2] > .55: hide.append(px[int(U[:, 1].mean()) % H, int(U[:, 0].mean()) % T, :3])
    base = np.median(hide, 0); print('HIDE', base.round(3), len(todo))
    for U, V, ww in todo:
        lo = np.floor(U.min(0) - 1.5).astype(int); hi = np.ceil(U.max(0) + 1.5).astype(int); X, Y = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1])); d = (U[1, 0] - U[0, 0]) * (U[2, 1] - U[0, 1]) - (U[2, 0] - U[0, 0]) * (U[1, 1] - U[0, 1])
        if abs(d) < 1e-6: continue
        b1 = ((X + .5 - U[0, 0]) * (U[2, 1] - U[0, 1]) - (U[2, 0] - U[0, 0]) * (Y + .5 - U[0, 1])) / d; b2 = ((U[1, 0] - U[0, 0]) * (Y + .5 - U[0, 1]) - (X + .5 - U[0, 0]) * (U[1, 1] - U[0, 1])) / d
        ok = (b1 > -.15) & (b2 > -.15) & (b1 + b2 < 1.15); b1, b2 = b1[ok], b2[ok]; B = np.stack([1 - b1 - b2, b1, b2], 1); pos = B @ V; k = np.clip(B @ ww * 1.6, 0, 1)[:, None]
        streak = np.sin(pos @ [90, 700, 500]) * np.sin(pos @ [240, -520, 640]) + .5 * np.sin(pos @ [420, 1300, -900]); shade = .86 + .16 * streak; ty, tx = Y[ok] % H, X[ok] % T
        px[ty, tx, :3] = px[ty, tx, :3] * (1 - k) + base * shade[:, None] * k
    im.pixels[:] = px.ravel(); im.update()

KING = {**column([0, .42, .58, .7, .8], .04), 'NeckTwist01': ('Spine02', .03, [(.07, 0, .8), (.1, 0, .86)]), 'Head': ('NeckTwist01', .04, [(.1, 0, .87), (.12, 0, 1)]),
        **arms([(.06, .1, .73), (.07, .125, .57), (.1, .1, .46), (.1, .1, .4)], [(.06, -.1, .73), (.05, -.15, .57), (.05, -.2, .44), (.05, -.23, .36)])}
HASTUR = {**column([0, .34, .5, .65, .78], -.03), 'NeckTwist01': ('Spine02', .04, [(0, 0, .78), (.03, 0, .84)]), 'Head': ('NeckTwist01', .06, [(.04, 0, .86), (.09, 0, .97)]),
          **arms([(0, .14, .68), (.05, .17, .5), (.2, .08, .43), (.22, .06, .36)], [(0, -.14, .68), (0, -.18, .4), (.15, -.2, .26), (.17, -.2, .18)])}
SHUB = {'Hip': ('BoneRoot', .1, [(0, 0, 0), (0, 0, .28)]), 'Waist': ('Hip', .12, [(0, 0, .3), (0, 0, .48)]), 'Spine01': ('Waist', .12, [(0, 0, .5), (0, 0, .64)]), 'Spine02': ('Spine01', .1, [(0, 0, .67), (.03, 0, .77)]), 'Head': ('Spine02', .07, [(.09, 0, .8), (.16, 0, .97)])}
FUNGI = {'Hip': ('BoneRoot', .04, [(.03, 0, .47), (.06, 0, .54)]), 'Waist': ('Hip', .06, [(.07, 0, .54), (.13, 0, .62)]), 'Head': ('Waist', .08, [(.19, 0, .64), (.21, 0, .82)]), 'Tail1': ('Hip', .08, [(-.02, 0, .5), (-.18, 0, .42)]), 'Tail2': ('Tail1', .04, [(-.2, 0, .4), (-.31, 0, .2)]),
         **pair('Legs', 'Waist', .05, [(.08, .12, .5), (.1, .22, .5), (.13, .24, .1)]), **pair('Wing1', 'Waist', .01, [(.07, .1, .6), (.08, .22, .8)]), **pair('Wing2', 'Wing1', .01, [(.08, .24, .82), (.08, .36, .96)])}
HORROR = {'Hip': ('BoneRoot', .05, [(.15, -.1, .4), (.17, -.07, .48)]), 'Waist': ('Hip', .05, [(.18, -.06, .5), (.2, -.02, .6)]), 'Spine02': ('Waist', .05, [(.18, -.01, .63), (.13, -.03, .72)]), 'NeckTwist01': ('Spine02', .04, [(.11, -.04, .74), (.12, -.04, .82)]), 'Head': ('NeckTwist01', .05, [(.14, -.02, .86), (.26, 0, .88)]),
          'Tail1': ('Hip', .05, [(.14, -.1, .36), (.12, 0, .18), (0, .2, .26)]), 'Tail2': ('Tail1', .05, [(-.05, .2, .32), (-.2, .05, .38), (-.3, -.08, .46)]),
          **pair('Wing1', 'Spine02', .01, [(.1, .1, .58), (.06, .18, .8)]), **pair('Wing2', 'Wing1', .02, [(.05, .24, .74), (.05, .35, .8)])}
GOO = dict(faces=48000, texture=2048); MOB = dict(faces=10000, texture=1024); MAN = dict(faces=7500, texture=1024)
CREATURES = {
    'Nyarlathotep': dict(strike=(0, 2.2), **GOO, grade=dict(sat=1.3, gain=1.3), sway=tongue, clips=lambda e: biped(e, heavy=True)),
    'Hastur': dict(**GOO, grade=dict(sat=1.5, gain=1.35, tint=(1.12, 1, .68)), sway=hastur_sway, rig=HASTUR, clips=lambda e: {**biped(e, heavy=True, reach=.32), 'Attack': hastur_attack(e), 'Death': mass(e)['Death']}),
    'KingInYellow': dict(**{**GOO, 'faces': 36000}, grade=dict(sat=1.2, gain=1.3), sway=lambda p: .55 * smooth(.16, .3, math.hypot(*p[:2])) * smooth(.02, .2, p[2]) * (1 - smooth(.4, .6, p[2])), rig=KING, clips=lambda e: {**biped(e, heavy=True, reach=.36), 'Attack': king_attack(e), 'Death': mass(e)['Death']}),
    'ShubNiggurath': dict(**GOO, grade=dict(sat=1.4, gain=1.45), sway=lambda p: ragged((0, 0), .2, .32, .3)(p), rig=SHUB, clips=lambda e: own(mass(e), shub_attack(e))),
    'Starspawn': dict(upright=20, strike=(0, 1.9), **MOB, grade=dict(sat=1.35, gain=1.5), sway=beard, clips=lambda e: biped(e, heavy=True)),
    'Undead': dict(upright=26, strike=(0.8, 2.6), **MAN, grade=dict(sat=1.2, gain=1.25), clips=lambda e: biped(e, reach=.55)),
    'Ghoul': dict(**MOB, yaw=90, grade=dict(sat=1.2, gain=1.25), clips=lambda e: own(biped(e, reach=.8), ghoul_attack(e))),
    'Nightgaunt': dict(strike=(0.3, 1.7), **MOB, yaw=90, grade=dict(sat=1.5, gain=1.8), clips=lambda e: biped(e)),
    'DarkYoung': dict(strike=(0, 2), **MOB, grade=dict(sat=1.45, gain=1.45), sway=lambda p: smooth(.5, .62, p[2]) * smooth(.09, .24, math.hypot(*p[:2])), clips=lambda e: biped(e, reach=.3)),
    'Byakhee': dict(**MOB, fix=one_head, grade=dict(sat=1.3, gain=1.35), clips=lambda e: own(biped(e, reach=.6), byakhee_attack(e))),
    'Fungi': dict(**MOB, grade=dict(sat=1.25, gain=1.2), rig=FUNGI, clips=lambda e: own(mass(e, wings=True, tail=True, hover=.07, legs=True), fungi_attack(e))),
    'HuntingHorror': dict(**MOB, grade=dict(sat=1.5, gain=1.15), rig=HORROR, join=join_tail, clips=lambda e: own(mass(e, wings=True, tail=True, hover=.06), horror_attack(e))),
    'Shoggoth': dict(**{**MOB, 'faces': 14000}, grade=dict(sat=1.6, gain=1.6), sway=lambda p: ragged((0, 0), .17, .3, .06)(p), rig=column([0, .25, .45, .64, .8, 1]), clips=lambda e: own(mass(e), shoggoth_attack(e))),
    'FlyingPolyp': dict(**{**MOB, 'faces': 13000}, grade=dict(sat=1.4, gain=1.1), sway=ball((0, 0, .52), .22, .42), rig={**column([.3, .42, .58, .72, .95]), 'Tail1': ('Hip', .05, [(-.02, 0, .28), (-.04, 0, .02)])}, clips=lambda e: own(mass(e, tail=True, hover=.09), polyp_attack(e))),
    'GC-Acolyte': dict(upright=34, strike=(0.4, 2), **MAN, grade=dict(sat=1.3, gain=1.35), clips=lambda e: biped(e, reach=.45)),
    'CC-Acolyte': dict(upright=44, strike=(0, 1.9), **MAN, grade=dict(sat=1.3, gain=1.5), clips=lambda e: biped(e, reach=.3)),
    'BG-Acolyte': dict(upright=30, strike=(0.6, 2.4), **MAN, grade=dict(sat=1.25, gain=1.35), clips=lambda e: biped(e, reach=.3)),
    'YS-Acolyte': dict(upright=26, strike=(0, 2.5), **MAN, grade=dict(sat=1.2, gain=1.2), clips=lambda e: biped(e, reach=.3)),
    'DeepOne': dict(strike=(0, 1.4), faces=11000, texture=1024, grade=dict(sat=1.35, gain=1.4, tint=(.82, 1.08, .98)), clips=lambda e: biped(e)),
    'Cthulhu': dict(faces=48000, texture=2048, grade=dict(sat=1.45, gain=1.4, tint=(.68, 1.08, .88)), sway=cthulhu_tentacles,
                    bones=wing_bones((-.05, .1, .74), (-.02, .2, .8), (.04, .34, .45)), clips=lambda e: biped(e, heavy=True, wings=True)),
    'GC-HighPriest': dict(upright=40, strike=(.4, 2.7), faces=11000, texture=1024, grade=dict(sat=1.1, gain=1.25), sway=beard_hp, clips=lambda e: biped(e, reach=.3)),
    'CC-HighPriest': dict(upright=50, strike=(0, 2.6), faces=11000, texture=1024, grade=dict(sat=1.35, gain=1.6), clips=lambda e: biped(e, reach=.3)),
    'BG-HighPriest': dict(upright=34, strike=(.2, 2.3), faces=11000, texture=1024, grade=dict(sat=1.25, gain=1.35), clips=lambda e: biped(e, reach=.3)),
    'YS-HighPriest': dict(strike=(.3, 2.5), faces=11000, texture=1024, grade=dict(sat=1.2, gain=1.25), clips=lambda e: biped(e, reach=.3)),
}
