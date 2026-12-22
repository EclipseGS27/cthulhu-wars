"""Per-creature settings and skeletons for creature.py. The motion is in moves.py."""
import math
from mathutils import Vector
from moves import smooth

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
    'Nyarlathotep': dict(**GOO, grade=dict(sat=1.3, gain=1.3), sway=tongue),
    'Hastur': dict(**GOO, grade=dict(sat=1.5, gain=1.35, tint=(1.12, 1, .68)), sway=hastur_sway, rig=HASTUR),
    'KingInYellow': dict(**{**GOO, 'faces': 36000}, grade=dict(sat=1.2, gain=1.3), sway=lambda p: .55 * smooth(.16, .3, math.hypot(*p[:2])) * smooth(.02, .2, p[2]) * (1 - smooth(.4, .6, p[2])), rig=KING),
    'ShubNiggurath': dict(**GOO, grade=dict(sat=1.4, gain=1.45), sway=lambda p: ragged((0, 0), .2, .32, .3)(p), rig=SHUB),
    'Starspawn': dict(**MOB, grade=dict(sat=1.35, gain=1.5), sway=beard),
    'Undead': dict(**MAN, grade=dict(sat=1.2, gain=1.25)),
    'Ghoul': dict(**MOB, yaw=90, grade=dict(sat=1.2, gain=1.25)),
    'Nightgaunt': dict(**MOB, yaw=90, grade=dict(sat=1.5, gain=1.8)),
    'DarkYoung': dict(**MOB, grade=dict(sat=1.45, gain=1.45), sway=lambda p: smooth(.5, .62, p[2]) * smooth(.09, .24, math.hypot(*p[:2]))),
    'Byakhee': dict(**MOB, fix=one_head, grade=dict(sat=1.3, gain=1.35)),
    'Fungi': dict(**MOB, grade=dict(sat=1.25, gain=1.2), rig=FUNGI),
    'HuntingHorror': dict(**MOB, grade=dict(sat=1.5, gain=1.15), rig=HORROR, join=join_tail),
    'Shoggoth': dict(**{**MOB, 'faces': 14000}, grade=dict(sat=1.6, gain=1.6), sway=lambda p: ragged((0, 0), .17, .3, .06)(p), rig=column([0, .25, .45, .64, .8, 1])),
    'FlyingPolyp': dict(**{**MOB, 'faces': 13000}, grade=dict(sat=1.4, gain=1.1), sway=ball((0, 0, .52), .22, .42), rig={**column([.3, .42, .58, .72, .95]), 'Tail1': ('Hip', .05, [(-.02, 0, .28), (-.04, 0, .02)])}),
    'GC-Acolyte': dict(**MAN, grade=dict(sat=1.3, gain=1.35)),
    'CC-Acolyte': dict(**MAN, grade=dict(sat=1.3, gain=1.5)),
    'BG-Acolyte': dict(**MAN, grade=dict(sat=1.25, gain=1.35)),
    'YS-Acolyte': dict(**MAN, grade=dict(sat=1.2, gain=1.2)),
    'DeepOne': dict(faces=11000, texture=1024, grade=dict(sat=1.35, gain=1.4, tint=(.82, 1.08, .98))),
    'Cthulhu': dict(faces=48000, texture=2048, grade=dict(sat=1.45, gain=1.4, tint=(.68, 1.08, .88)), sway=cthulhu_tentacles,
                    bones=wing_bones((-.05, .1, .74), (-.02, .2, .8), (.04, .34, .45))),
    'GC-HighPriest': dict(faces=11000, texture=1024, grade=dict(sat=1.1, gain=1.25), sway=beard_hp),
    'CC-HighPriest': dict(faces=11000, texture=1024, grade=dict(sat=1.35, gain=1.6)),
    'BG-HighPriest': dict(faces=11000, texture=1024, grade=dict(sat=1.25, gain=1.35)),
    'YS-HighPriest': dict(faces=11000, texture=1024, grade=dict(sat=1.2, gain=1.25)),
}
