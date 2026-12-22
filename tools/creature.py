"""Turns a rigged Tripo GLB into a game creature: lighter mesh, graded textures, extra wing bones, sway and softness masks, and the Idle/Attack/Hurt/Death clips posed in moves.py.
   python tools/creature.py NAME raw.glb [--preview out.png]        (needs: pip install bpy; raw.glb without meshopt compression)
World axes while animating: X forward, Y the creature's left, Z up. Feet on z = 0, about 1 unit tall. Pose angles are degrees about those axes."""
import bpy, sys, math, os
import numpy as np
from mathutils import Vector, Quaternion, Matrix
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_clips import CREATURES
from creature_more import MORE
CREATURES.update(MORE)
import moves, json

FPS = 60
name, raw = sys.argv[1], sys.argv[2]
cfg = CREATURES[name]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.render.fps = FPS
bpy.ops.import_scene.gltf(filepath=raw)
for o in [o for o in bpy.data.objects if o.name.startswith('Icosphere')]: bpy.data.objects.remove(o)
mesh = next(o for o in bpy.data.objects if o.type == 'MESH')
arm = next((o for o in bpy.data.objects if o.type == 'ARMATURE'), None)
def activate_(o): bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
own_rig = False
def faceX():
    bpy.context.view_layer.update(); r = Matrix.Rotation(math.radians(cfg.get('yaw', 0)), 4, 'Z')
    for o in [o for o in bpy.data.objects if o.parent is None]: o.matrix_world = r @ o.matrix_world
    bpy.context.view_layer.update()
faceX()
if arm and 'rig' in cfg:                                                # Tripo's skeleton misses these hands: keep the skin, build our own bones
    mesh.modifiers.clear(); mesh.vertex_groups.clear(); w = mesh.matrix_world.copy(); mesh.parent = None; mesh.matrix_world = w; bpy.data.objects.remove(arm); arm = None; activate_(mesh); mesh.data.transform(mesh.matrix_world); mesh.matrix_world.identity(); own_rig = True
smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(min(1, max(0, (x - a) / (b - a))) if b > a else 1 - min(1, max(0, (x - b) / (a - b))))

# ---------------------------------------------------------------- mesh
def activate(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
def islands():
    me = mesh.data; Q = np.array([v.co for v in me.vertices]); _, u = np.unique(np.round(Q, 5), axis=0, return_inverse=True); u = u.ravel(); par = np.arange(u.max() + 1)
    e = u[np.array([x.vertices[:] for x in me.edges])]
    while True:                                                          # spread the smallest label along the edges
        m = np.minimum(par[e[:, 0]], par[e[:, 1]]); new = par.copy(); np.minimum.at(new, e[:, 0], m); np.minimum.at(new, e[:, 1], m); new = new[new]
        if (new == par).all(): return par[u]
        par = new
if not arm and not own_rig:                                              # unrigged export: 1 unit tall, feet on the ground, no floating crumbs
    activate(mesh); mesh.data.transform(mesh.matrix_world); mesh.parent = None; mesh.matrix_world.identity()
    lab = islands(); ids, cnt = np.unique(lab, return_counts=True); small = set(ids[cnt < .01 * len(lab)])
    if 'join' in cfg: cfg['join'](mesh, lab, ids[np.argsort(-cnt)])
    import bmesh; bm = bmesh.new(); bm.from_mesh(mesh.data); bm.verts.ensure_lookup_table(); bmesh.ops.delete(bm, geom=[bm.verts[i] for i in range(len(lab)) if lab[i] in small], context='VERTS'); bm.to_mesh(mesh.data); bm.free()
    z = np.array([v.co.z for v in mesh.data.vertices]); mesh.data.transform(Matrix.Scale(1 / (z.max() - z.min()), 4) @ Matrix.Translation((0, 0, -z.min()))); mesh.data.update()
if 'fix' in cfg: cfg['fix'](mesh)
activate(mesh); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')  # weld texture seams, or thinning opens cracks along them
faces = len(mesh.data.polygons)
if faces > cfg['faces']:
    d = mesh.modifiers.new('d', 'DECIMATE'); d.ratio = cfg['faces'] / faces; d.use_collapse_triangulate = True
    activate(mesh); bpy.ops.object.modifier_move_to_index(modifier='d', index=0); bpy.ops.object.modifier_apply(modifier='d')
W = mesh.matrix_world.copy()
P = np.array([W @ v.co for v in mesh.data.vertices])

# ---------------------------------------------------------------- own skeleton: {name: (parent, radius, [points])}, weights by distance to the points' path
if not arm:
    arm = bpy.data.objects.new('Rig', bpy.data.armatures.new('Rig')); bpy.context.scene.collection.objects.link(arm); activate(arm); bpy.ops.object.mode_set(mode='EDIT')
    b = arm.data.edit_bones.new('BoneRoot'); b.head = (0, 0, 0); b.tail = (0, 0, .1)
    for n, (parent, _, pts) in cfg['rig'].items():
        b = arm.data.edit_bones.new(n); b.head = pts[0]; b.tail = pts[-1]; b.parent = arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT'); D = np.full((len(P), len(cfg['rig'])), 9.)
    for j, (_, rad, pts) in enumerate(cfg['rig'].values()):
        for a, b in zip(pts, pts[1:]):
            a = np.array(a); ab = np.array(b) - a; t = np.clip(((P - a) @ ab) / (ab @ ab), 0, 1); D[:, j] = np.minimum(D[:, j], np.linalg.norm(P - (a + t[:, None] * ab), axis=1) - rad)
    w = np.maximum(D, .012) ** -5.; w /= w.sum(1)[:, None]; e = np.array([x.vertices[:] for x in mesh.data.edges])
    for _ in range(12):
        s = w.copy(); c = np.ones(len(w)); np.add.at(s, e[:, 0], w[e[:, 1]]); np.add.at(s, e[:, 1], w[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); w = s / c[:, None]
    # points that share a place but not an index (texture seams) must move together
    _, u = np.unique(np.round(P, 5), axis=0, return_inverse=True); u = u.ravel(); s = np.zeros((u.max() + 1, w.shape[1])); np.add.at(s, u, w); w = s[u]
    w[w < np.sort(w, 1)[:, [-4 if w.shape[1] > 4 else 0]]] = 0; w /= w.sum(1)[:, None]
    for j, n in enumerate(cfg['rig']):
        vg = mesh.vertex_groups.new(name=n)
        for i in np.nonzero(w[:, j] > .01)[0]: vg.add([int(i)], float(w[i, j]), 'REPLACE')
    mesh.parent = arm; mesh.modifiers.new('rig', 'ARMATURE').object = arm; bpy.context.view_layer.update()

# one bone under everything that stands exactly upright: it falls, squashes and stretches the whole body
inv = arm.matrix_world.inverted(); activate(arm); bpy.ops.object.mode_set(mode='EDIT'); b = arm.data.edit_bones.new('Ground'); b.head = inv @ Vector((0, 0, 0)); b.tail = inv @ Vector((0, 0, .1))
for o in [x for x in arm.data.edit_bones if not x.parent and x.name != 'Ground']: o.use_connect = False; o.parent = arm.data.edit_bones['Ground']
bpy.ops.object.mode_set(mode='OBJECT'); bpy.context.view_layer.update()

# ---------------------------------------------------------------- extra bones: {name: (head, tail, parent, weight(p) 0..1)}
extra = cfg.get('bones', {})
if extra:
    inv = arm.matrix_world.inverted(); activate(arm); bpy.ops.object.mode_set(mode='EDIT')
    for n, (h, t, parent, _) in extra.items():
        b = arm.data.edit_bones.new(n); b.head = inv @ Vector(h); b.tail = inv @ Vector(t); b.parent = arm.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode='OBJECT')
    seg = [(np.array(arm.matrix_world @ b.head_local), np.array(arm.matrix_world @ b.tail_local), .05 if 'Thigh' in b.name or 'Calf' in b.name else 0) for b in arm.data.bones if any(k in b.name for k in cfg.get('not_wing', ['arm', 'Thigh', 'Calf', 'Hand', 'Pinky', 'Ring', 'Mid', 'Index', 'Thumb']))]
    dist = np.full(len(P), 9.)
    for a, b, thick in seg:
        ab = b - a; t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1); dist = np.minimum(dist, np.linalg.norm(P - (a + t[:, None] * ab), axis=1) - thick)
    w = np.array([[f(p, dd) for (_, _, _, f) in extra.values()] for p, dd in zip(P, dist)])
    e = np.array([x.vertices[:] for x in mesh.data.edges])
    for _ in range(6):                                                   # soften borders along the surface
        s = w.copy(); c = np.ones(len(w)); np.add.at(s, e[:, 0], w[e[:, 1]]); np.add.at(s, e[:, 1], w[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); w = s / c[:, None]
    tot = np.minimum(1, w.sum(1)); w = w / np.maximum(1, w.sum(1))[:, None]
    for i, v in enumerate(mesh.data.vertices):
        if tot[i] > .01:
            for g in v.groups: g.weight *= 1 - tot[i]
    for j, n in enumerate(extra):
        vg = mesh.vertex_groups.new(name=n)
        for i in np.nonzero(w[:, j] > .01)[0]: vg.add([int(i)], float(w[i, j]), 'REPLACE')

# tentacles and loose cloth: how far the game's shader may make each point writhe
at = mesh.data.attributes.new('_SWAY', 'FLOAT', 'POINT')
at.data.foreach_set('value', np.array([cfg['sway'](p) for p in P], dtype=np.float32) if 'sway' in cfg else np.zeros(len(P), np.float32))

# how loosely each point hangs: cloth, fur and fat lie far from the bone that carries them. The game lets those points trail behind.
seg = [(np.array(AWM @ b.head_local), np.array(AWM @ b.tail_local)) for AWM in [arm.matrix_world] for b in arm.data.bones if not any(k in b.name for k in ('Root', 'Ground', 'Share', 'Twist0', 'Foot', 'Toe')) or b.name.startswith('Neck')]
far = np.full(len(P), 9.)
for a, b in seg:
    ab = b - a; ab = ab if np.linalg.norm(ab) < .3 else ab * .3 / np.linalg.norm(ab); t = np.clip(((P - a) @ ab) / max(ab @ ab, 1e-9), 0, 1); far = np.minimum(far, np.linalg.norm(P - (a + t[:, None] * ab), axis=1))
lo, hi = cfg.get('soft', (.05, .2)); soft = np.clip((far - lo) / (hi - lo), 0, 1); soft = soft * soft * (3 - 2 * soft) * np.clip((P[:, 2] - .02) / .08, 0, 1)
if 'stiff' in cfg: soft *= np.array([1 - cfg['stiff'](p) for p in P])
e = np.array([x.vertices[:] for x in mesh.data.edges])
for _ in range(8):
    q = soft.copy(); c = np.ones(len(soft)); np.add.at(q, e[:, 0], soft[e[:, 1]]); np.add.at(q, e[:, 1], soft[e[:, 0]]); np.add.at(c, e[:, 0], 1); np.add.at(c, e[:, 1], 1); soft = q / c
at = mesh.data.attributes.new('_SOFT', 'FLOAT', 'POINT'); at.data.foreach_set('value', soft.astype(np.float32))

# ---------------------------------------------------------------- textures
g = cfg.get('grade', {})
for m in mesh.data.materials:
    links = {l.from_node.image: l.to_socket.name for l in m.node_tree.links if l.from_node.type == 'TEX_IMAGE'}
    for n in [n for n in m.node_tree.nodes if n.type == 'TEX_IMAGE']:
        im = n.image; size = cfg.get('texture', 1024)
        if im.size[0] > size: im.scale(size, size)
        if links.get(im) == 'Base Color' and g:
            a = np.array(im.pixels[:], dtype=np.float32).reshape(-1, 4); c = a[:, :3]
            y = c @ np.array([.3, .59, .11], np.float32)
            c = y[:, None] + (c - y[:, None]) * g.get('sat', 1)
            c = c * np.array(g.get('tint', (1, 1, 1)), np.float32) * g.get('gain', 1)
            a[:, :3] = np.clip(c, 0, 1) ** g.get('gamma', 1); im.pixels[:] = a.ravel(); im.update()
        im.pack()

# ---------------------------------------------------------------- animation
B = arm.pose.bones; AW = arm.matrix_world
rest = {b.name: (AW @ b.bone.matrix_local).to_quaternion().normalized() for b in B}
head = {b.name: AW @ b.bone.head_local for b in B}
scale = AW.to_scale().x
for b in B: b.rotation_mode = 'QUATERNION'
def rot(x, y, z): return Quaternion((0, 0, 1), math.radians(z)) @ Quaternion((0, 1, 0), math.radians(y)) @ Quaternion((1, 0, 0), math.radians(x))
def side(s):
    """Rest geometry of a leg in the XZ plane, for keeping the foot planted."""
    if f'{s}_Thigh' not in head: return None
    h, k, a = head[f'{s}_Thigh'], head[f'{s}_Calf'], head[f'{s}_Foot']
    return h, k, a
def plant(s, T, step=(0, 0)):
    h, k, a = side(s); hx, hz = h.x + T[0], h.z + T[2]
    l1, l2 = math.hypot(k.x - h.x, k.z - h.z), math.hypot(a.x - k.x, a.z - k.z)
    dx, dz = a.x + step[0] - hx, a.z + step[1] - hz; D = min(math.hypot(dx, dz), (l1 + l2) * .999)
    ang = lambda x, z: math.atan2(x, -z)                                 # 0 = straight down, positive = forward
    k1 = math.acos(max(-1, min(1, (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D)))); base = ang(dx, dz)
    th = base + k1; kx, kz = hx + l1 * math.sin(th), hz - l1 * math.cos(th)
    a1 = th - ang(k.x - h.x, k.z - h.z); a2 = ang(a.x - kx, a.z - kz) - ang(a.x - k.x, a.z - k.z)
    return -math.degrees(a1), -math.degrees(a2)
def tall_axis(b):
    """Which of a bone's own axes points up, so a squash can thin it sideways."""
    m = rest[b].to_matrix(); return max(range(3), key=lambda i: abs(m[2][i]))
legs = {s: side(s) is not None for s in 'LR'}; root = 'Ground'; hip = 'Hip'; up = tall_axis(root)
def bake(clip):
    act = bpy.data.actions.new(clip); arm.animation_data_create(); arm.animation_data.action = act; last = {}; dur, frames = moves.sampled(name, clip, FPS); slow = 4 if clip == 'Idle' and 'buzz' not in moves.M[name] else 1
    keys = list(range(0, len(frames), slow))                             # idles are stored four times faster and played four times slower
    if keys[-1] != len(frames) - 1: keys.append(len(frames) - 1)
    for i, f in enumerate(keys):
        p = frames[f]; T = p['_move']; feet = p['_feet']; on = min(1, max(0, 1 - p['_loose'][0])); sq = max(.05, p['_sq'][0]); thin = 1 - min(.99, max(0, p['_thin'][0])); F = p['_fall']; q = {b: v for b, v in p.items() if b[0] != '_'}
        for s, st in (('L', feet[:2]), ('R', feet[2:])):
            if legs[s]:
                a1, a2 = plant(s, T, st); g = lambda n, y: q.__setitem__(n, tuple(np.add(q.get(n, (0, 0, 0)), (0, y, 0)))); k = 1 if s == 'L' else -1; o = 1 - on
                g(f'{s}_Thigh', a1 * on - (30 if s == 'L' else 8) * o); g(f'{s}_Calf', (a2 - a1) * on + (44 if s == 'L' else 16) * o); g(f'{s}_Foot', -a2 * on)
            for j, k in (('Forearm', 'ElbowShareBone'), ('Calf', 'KneeShareBone')):                          # helper bones at the joints follow at half speed
                if f'{s}_{j}' in q and f'{s}_{k}' in B: q[f'{s}_{k}'] = tuple(-.5 * v for v in q[f'{s}_{j}'])
        loc = {hip: Vector(T)}; piv = Vector((F[2], 0, 0)); h = head[root]; r = rot(F[0], F[1], 0); q[root] = (F[0], F[1], 0); loc[root] = piv + r @ (h - piv) - h + Vector((0, 0, F[3]))
        wide = min(1.9, sq ** -.5) * thin; sc = [wide] * 3; sc[up] = sq * (thin if thin < .5 else 1); B[root].scale = sc; B[root].keyframe_insert('scale', frame=i)
        for bn, a in q.items():
            if bn not in B: continue
            z = rest[bn].inverted() @ rot(*a) @ rest[bn]
            if bn in last and last[bn].dot(z) < 0: z.negate()
            last[bn] = z; B[bn].rotation_quaternion = z; B[bn].keyframe_insert('rotation_quaternion', frame=i)
        for bn, v in loc.items(): B[bn].location = (rest[bn].inverted() @ v) / scale; B[bn].keyframe_insert('location', frame=i)
    tr = arm.animation_data.nla_tracks.new(); tr.name = clip; tr.strips.new(clip, 0, act); arm.animation_data.action = None
    for b in B: b.rotation_quaternion = (1, 0, 0, 0); b.location = (0, 0, 0); b.scale = (1, 1, 1)
    return dur, slow
info = {c: bake(c) for c in ('Idle', 'Attack', 'Hurt', 'Death')}

# ---------------------------------------------------------------- preview and export
if '--preview' in sys.argv:
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = 6; s.cycles.use_denoising = False; s.render.resolution_x = 330; s.render.resolution_y = 330
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.5, .55, .62, 1)
    l = bpy.data.objects.new('l', bpy.data.lights.new('l', 'SUN')); l.data.energy = 4; l.rotation_euler = (.6, .5, 1.2); s.collection.objects.link(l)
    cam = bpy.data.objects.new('c', bpy.data.cameras.new('c')); s.collection.objects.link(cam); s.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = float(os.environ.get('PV', 1.75))
    d = Vector((.8, .42, .38)).normalized(); cam.location = Vector((0, 0, .5)) + d * 6; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
    from PIL import Image
    h = moves.hits(name); D = info['Attack'][0]; E = info['Death'][0]; two = h[1] if len(h) > 1 else None
    want = [('Attack', x) for x in ([h[0] * .5, h[0] - .06, h[0] + .03, two - .07, two + .03, two + .25] if two else [h[0] * .45, h[0] - .06, h[0] - .015, h[0] + .03, h[0] + .25, (h[0] + D) / 2])] + [('Idle', info['Idle'][0] * x) for x in (.05, .35, .6)] + [('Hurt', .07), ('Hurt', .3)] + [('Death', E * .98)]
    if '--death' in sys.argv: want += [('Death', E * x) for x in (.04, .2, .35, .5, .65, .8)]
    sheet = Image.new('RGB', (330 * 6, 330 * ((len(want) + 5) // 6))); out = sys.argv[sys.argv.index('--preview') + 1]; tracks = {t.name: t for t in arm.animation_data.nla_tracks}
    for i, (c, x) in enumerate(want):
        for t in tracks.values(): t.mute = t.name != c
        s.frame_set(round(x * FPS / info[c][1])); s.render.filepath = f'/tmp/_{name}.png'; bpy.ops.render.render(write_still=True); sheet.paste(Image.open(f'/tmp/_{name}.png').convert('RGB'), (330 * (i % 6), 330 * (i // 6)))
    sheet.save(out)
    for x in arm.animation_data.nla_tracks: x.mute = False
    for o in (cam, l): bpy.data.objects.remove(o)
turn = Matrix.Rotation(math.radians(-90), 4, 'Z')                        # the game wants creatures facing +Z in glTF space
for o in [o for o in bpy.data.objects if o.parent is None]: o.matrix_world = turn @ o.matrix_world
out = f'client/public/models/{name}.glb'
bpy.ops.export_scene.gltf(filepath=out, export_animation_mode='NLA_TRACKS', export_attributes=True, export_image_format='WEBP', export_image_quality=86, export_optimize_animation_size=True, export_frame_step=1, export_yup=True)
book = 'client/public/models/moves.json'; import fcntl
with open(book + '.lock', 'w') as lock:                                  # when each attack lands, and how the idle is stored
    fcntl.flock(lock, fcntl.LOCK_EX); j = json.load(open(book)) if os.path.exists(book) else {}; j[name] = {'hits': moves.hits(name), 'idle': info['Idle'][1]}; json.dump(dict(sorted(j.items())), open(book, 'w'), separators=(',', ':'))
print('DONE', name, len(mesh.data.polygons), 'faces', os.path.getsize(out) // 1024, 'KB')
