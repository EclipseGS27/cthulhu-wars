"""Per-creature settings and hand-keyed clips for creature.py."""
import math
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

def biped(ease, heavy=False, wings=False, hunch=0):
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
        m = ease(c['move'], t); l = ease(c['lean'], t)[0]; a = ease(c['arm'], t); f = ease(c['fore'], t)[0]; w = ease(c['wing'], t); h = ease(c['head'], t)[0]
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
        a = ease([(0, (0, 0)), (.18, (58, -40)), (.42, (66, -20)), (.75, (74, 10)), (1, (62, 14))], u); h = ease([(0, (0,)), (.2, (-30,)), (.45, (-26,)), (.8, (8,)), (1, (16,))], u)[0]
        k = ease([(0, (0,)), (.4, (0,)), (.8, (1,), 1), (.87, (.965,)), (.95, (1,)), (1, (1,))], u)[0]
        p = {'move': m, 'plant': 1 - smooth(.42, .62, u), 'fall': (0, -84 * k, -.06, .085 * k), 'Waist': (S(u, .5, 5) * (1 - u), lean * .5, 0), 'Spine01': (0, lean * .6, 0), 'Spine02': (0, lean * .5, 0),
             'NeckTwist01': (0, h * .4, 0), 'Head': (0, h, 18 * k)}
        both(p, 'Upperarm', a[0], a[1], 0); both(p, 'Forearm', 0, -26 + 14 * k, 0)
        loose = 1 - p['plant']; p['L_Thigh'] = (5 * loose, -26 * loose, 0); p['L_Calf'] = (0, 40 * loose, 0); p['R_Thigh'] = (-9 * loose, -8 * loose, 0); p['R_Calf'] = (0, 14 * loose, 0)
        if wings:
            w = ease([(0, (0, 0)), (.2, (52, -12)), (.45, (34, -6)), (.85, (22, -20)), (1, (14, -24))], u); both(p, 'Wing1', w[0], 0, w[1]); both(p, 'Wing2', w[0] * .5, 0, w[1] * .4)
        return p
    return {'Idle': (L, idle), 'Attack': (D, attack), 'Death': (E, death)}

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

CREATURES = {
    'DeepOne': dict(faces=11000, texture=1024, grade=dict(sat=1.35, gain=1.4, tint=(.82, 1.08, .98)), clips=lambda e: biped(e)),
    'Cthulhu': dict(faces=48000, texture=2048, grade=dict(sat=1.45, gain=1.4, tint=(.68, 1.08, .88)), sway=cthulhu_tentacles,
                    bones=wing_bones((-.05, .1, .74), (-.02, .2, .8), (.04, .34, .45)), clips=lambda e: biped(e, heavy=True, wings=True)),
}
